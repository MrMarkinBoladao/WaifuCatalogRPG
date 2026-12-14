import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe } from './ajuda.mjs';
import { contextoDoJogo, iniciarSituacao, escolher } from '../fonte/situacoes.js';
import { avaliarCondicao } from '../fonte/condicoes.js';
import { explorar, continuar, descansar, migrarPartida, lerPartida } from '../fonte/jogo.js';
import { estadoDaMemoria, fatosLembrados, consequenciasProntas, resumoDaAventura, cronicaDaAventura, pessoasMarcantes, lembrarFato, MAX_FATOS } from '../fonte/memoria.js';
import { estadoDoDiretor, categoriaDaSituacao, pesoDoDiretor, escolherPeloDiretor, fiosDaHistoria, ecoDoMundo } from '../fonte/diretor.js';
import { acharNoBanco } from '../fonte/leitura.js';
import { alvoDoRegistro } from '../fonte/inimigos.js';
import { VERSAO_DO_FORMATO } from '../fonte/regras.js';

// Dados com situações de teste: uma que ajuda o alvo e marca a volta dele, e a volta.
function dadosDeTeste() {
  const ajuda = {
    id: 'teste/ajuda',
    idLocal: 'ajuda',
    arquivo: 'teste.json',
    titulo: 'Ajuda',
    texto: 'Alguém precisa de ajuda.',
    lugar: 'qualquer',
    alvo: { banco: { tipo: 'pessoa', tierMax: 'dr' } },
    escolhas: [
      {
        texto: 'Ajudar',
        resultado: {
          texto: 'Feito.',
          efeitos: [
            { lembrar: { tipo: 'ajuda', texto: 'O grupo ajudou {alvo}.', pessoa: 'alvo', chave: 'ajudou-alguem', eco: 'Em {lugar}, contam que o grupo ajudou alguém.' } },
            { consequencia: { situacao: 'teste/volta', dias: 1, validade: 3, motivo: '{alvo} disse que voltaria para agradecer.' } },
            { promessa: { chave: 'visita', texto: 'Visitar {alvo}', prazo: 2, pessoa: 'alvo' } },
          ],
        },
      },
    ],
  };
  const volta = {
    id: 'teste/volta',
    idLocal: 'volta',
    arquivo: 'teste.json',
    titulo: 'A volta',
    texto: ['Alguém volta.', { quando: { lembra: 'ajudou-alguem' }, texto: 'É quem o grupo ajudou.' }],
    lugar: 'qualquer',
    encadeada: true,
    escolhas: [{ texto: 'Receber', resultado: { texto: 'Obrigado.', efeitos: [{ cumprirPromessa: 'visita' }] } }],
  };
  return { ...dados, jogo: { ...dados.jogo, situacoes: dados.jogo.situacoes.concat([ajuda, volta]) } };
}

test('partida nova começa com a memória da chegada e o diretor', async () => {
  const jogo = await partidaDe('konosuba');
  const m = estadoDaMemoria(jogo);
  assert.equal(m.fatos.length, 1);
  assert.equal(m.fatos[0].tipo, 'chegada');
  assert.equal(estadoDoDiretor(jogo).tensao, 20);
  assert.equal(jogo.versaoDoFormato, VERSAO_DO_FORMATO);
});

test('lembrar, promessa e consequência: o alvo volta, lembrado, e a promessa se cumpre', async () => {
  const d = dadosDeTeste();
  const jogo = await partidaDe('konosuba');
  const ctx = contextoDoJogo(jogo, d);
  const sit = d.jogo.situacoes.find((s) => s.id === 'teste/ajuda');
  const cena = iniciarSituacao(ctx, sit);
  assert.ok(cena && cena.alvo);
  const alvo = cena.alvo;
  escolher(contextoDoJogo(jogo, d), 0);
  continuar(jogo, d);
  const fatos = fatosLembrados(jogo, { chave: 'ajudou-alguem' });
  assert.equal(fatos.length, 1);
  assert.equal(fatos[0].texto, 'O grupo ajudou ' + alvo.nome + '.');
  const ficha = estadoDaMemoria(jogo).pessoas[alvo.chave];
  assert.equal(ficha.ajudas, 1);
  assert.equal(ficha.promessasFeitas, 1);
  assert.equal(avaliarCondicao({ lembra: 'ajudou-alguem' }, contextoDoJogo(jogo, d)), true);
  assert.equal(avaliarCondicao({ promessa: 'visita' }, contextoDoJogo(jogo, d)), true);
  assert.equal(avaliarCondicao({ memoriaDoAlvo: { ajudas: 1 } }, { ...contextoDoJogo(jogo, d), alvo }), true);
  assert.equal(avaliarCondicao({ memoriaDoAlvo: { ofensas: 1 } }, { ...contextoDoJogo(jogo, d), alvo }), false);
  // Ainda não é hora da volta.
  assert.equal(consequenciasProntas(jogo, contextoDoJogo(jogo, d).local).length, 0);
  jogo.dia += 1;
  assert.equal(consequenciasProntas(jogo, contextoDoJogo(jogo, d).local).length, 1);
  // No último dia da validade a volta acontece com certeza, com o mesmo alvo e o texto que lembra.
  jogo.dia += 3;
  const volta = escolherPeloDiretor(contextoDoJogo(jogo, d));
  assert.equal(volta.id, 'teste/volta');
  assert.equal(volta.categoria, 'consequencia');
  assert.equal(volta.alvo.chave, alvo.chave);
  assert.ok(volta.paragrafos.includes('É quem o grupo ajudou.'));
  assert.match(volta.retorno, /voltaria para agradecer/);
  jogo.dia -= 3; // a promessa ainda vale
  escolher(contextoDoJogo(jogo, d), 0);
  assert.equal(avaliarCondicao({ promessa: { chave: 'visita', estado: 'cumprida' } }, contextoDoJogo(jogo, d)), true);
});

test('promessa vencida vira abandono e custa afinidade; consequência vencida vira fato', async () => {
  const d = dadosDeTeste();
  const jogo = await partidaDe('konosuba');
  const sit = d.jogo.situacoes.find((s) => s.id === 'teste/ajuda');
  const cena = iniciarSituacao(contextoDoJogo(jogo, d), sit);
  const alvo = cena.alvo;
  jogo.relacoes[alvo.chave].afinidade = 30;
  escolher(contextoDoJogo(jogo, d), 0);
  continuar(jogo, d);
  for (let i = 0; i < 6; i++) descansar(jogo, d);
  assert.equal(avaliarCondicao({ promessa: { chave: 'visita', estado: 'quebrada' } }, contextoDoJogo(jogo, d)), true);
  assert.equal(jogo.relacoes[alvo.chave].afinidade, 20);
  assert.equal(estadoDaMemoria(jogo).pessoas[alvo.chave].promessasQuebradas, 1);
  assert.ok(fatosLembrados(jogo, { tipo: 'abandono' }).some((f) => /Ficou sem resposta/.test(f.texto)));
  assert.equal(estadoDaMemoria(jogo).pendentes.length, 0);
  assert.equal(pessoasMarcantes(jogo).aliados.length + pessoasMarcantes(jogo).desafetos.length >= 0, true);
});

test('a memória não passa do limite e guarda os fatos de peso', async () => {
  const jogo = await partidaDe('konosuba');
  const ctx = contextoDoJogo(jogo, dados);
  lembrarFato(jogo, { local: ctx.local, tipo: 'final', texto: 'Um final.', chave: 'final-teste' });
  for (let i = 0; i < MAX_FATOS + 50; i++) lembrarFato(jogo, { local: ctx.local, tipo: 'encontro', texto: 'Fato ' + i });
  const m = estadoDaMemoria(jogo);
  assert.equal(m.fatos.length, MAX_FATOS);
  assert.ok(m.fatos.some((f) => f.chave === 'final-teste'));
  assert.ok(m.fatos.some((f) => f.tipo === 'chegada'));
});

test('categorias: campo explícito, luta, séquito e conversa', () => {
  const sits = dados.jogo.situacoes;
  assert.equal(categoriaDaSituacao({ id: 'x', categoria: 'calmaria', escolhas: [] }), 'calmaria');
  assert.equal(categoriaDaSituacao({ id: 'x', escolhas: [{ resultado: { efeitos: [{ combate: { inimigos: [] } }] } }] }), 'conflito');
  assert.equal(categoriaDaSituacao({ id: 'sequito/companions/x', escolhas: [] }), 'companion');
  assert.equal(categoriaDaSituacao({ id: 'x', alvo: {}, escolhas: [{ teste: { tipo: 'social' } }] }), 'conversa');
  // Toda situação dos dados tem uma categoria conhecida.
  for (const s of sits) assert.ok(categoriaDaSituacao(s));
});

test('diretor: repetição pesa menos; com o grupo ferido, calmaria pesa mais que conflito', async () => {
  const jogo = await partidaDe('konosuba');
  const ctx = contextoDoJogo(jogo, dados);
  const luta = { id: 'a', escolhas: [{ resultado: { efeitos: [{ combate: { inimigos: [] } }] } }] };
  const calma = { id: 'b', categoria: 'calmaria', escolhas: [] };
  const d = estadoDoDiretor(jogo);
  const antes = pesoDoDiretor(luta, ctx, d);
  d.recentes.push({ id: 'z', categoria: 'conflito', dia: 1 }, { id: 'y', categoria: 'conflito', dia: 1 });
  assert.ok(pesoDoDiretor(luta, ctx, d) < antes * 0.35);
  d.recentes = [];
  d.tensao = 80;
  assert.ok(pesoDoDiretor(calma, ctx, d) > pesoDoDiretor(luta, ctx, d) * 4);
  d.tensao = 10;
  assert.ok(pesoDoDiretor(luta, ctx, d) > pesoDoDiretor(calma, ctx, d));
});

test('diretor: explorar varia as categorias ao longo de vários dias', async () => {
  const jogo = await partidaDe('konosuba', 11);
  const cats = new Set();
  for (let i = 0; i < 30; i++) {
    const cena = explorar(jogo, dados);
    if (cena.categoria) cats.add(cena.categoria);
    for (let k = 0; k < 10 && jogo.cena; k++) {
      const c = jogo.cena;
      if (c.tipo === 'combate') {
        const { combateAutomatico } = await import('../fonte/jogo.js');
        combateAutomatico(jogo, dados);
      } else if (c.fase === 'escolha') {
        const { escolherNaCena } = await import('../fonte/jogo.js');
        const { escolhasDaCena } = await import('../fonte/situacoes.js');
        const es = escolhasDaCena(contextoDoJogo(jogo, dados));
        escolherNaCena(jogo, dados, es[0].indice);
      } else continuar(jogo, dados);
    }
    if (jogo.encerrada) break;
  }
  assert.ok(cats.size >= 4, 'categorias vistas: ' + [...cats].join(', '));
  assert.ok(estadoDoDiretor(jogo).recentes.length > 0);
});

test('eco: o mundo lembra o que o grupo fez numa cidade', async () => {
  const jogo = await partidaDe('konosuba');
  const ctx = contextoDoJogo(jogo, dados);
  lembrarFato(jogo, { local: ctx.local, lugar: ctx.lugar, tipo: 'resgate', texto: 'O grupo salvou o ferreiro.', chave: 'ferreiro' });
  jogo.dia += 1;
  let eco = null;
  for (let i = 0; i < 20 && !eco; i++) eco = ecoDoMundo(contextoDoJogo(jogo, dados));
  assert.match(eco, /salvou o ferreiro/);
  assert.equal(ecoDoMundo(contextoDoJogo(jogo, dados)), null); // uma vez por dia
});

test('fios da história e resumo mostram promessas e pendências', async () => {
  const d = dadosDeTeste();
  const jogo = await partidaDe('konosuba');
  iniciarSituacao(contextoDoJogo(jogo, d), d.jogo.situacoes.find((s) => s.id === 'teste/ajuda'));
  escolher(contextoDoJogo(jogo, d), 0);
  continuar(jogo, d);
  const fios = fiosDaHistoria(jogo, contextoDoJogo(jogo, d));
  assert.ok(fios.some((f) => f.tipo === 'promessa'));
  assert.ok(fios.some((f) => f.tipo === 'pendente'));
  const resumo = resumoDaAventura(jogo, { contractor: 'Kazuma', mundoAtual: 'Konosuba' }).join(' ');
  assert.match(resumo, /Promessas em aberto/);
  assert.ok(cronicaDaAventura(jogo).length >= 1);
});

test('save antigo (formato 8) abre no 9 com a memória tirada do diário', async () => {
  const jogo = await partidaDe('konosuba');
  delete jogo.memoria;
  delete jogo.diretor;
  delete jogo.conversa;
  jogo.versaoDoFormato = 8;
  jogo.diario.push({ dia: 3, texto: 'Aqua entrou no séquito (aceita o vínculo).' });
  const volta = lerPartida(JSON.stringify(jogo));
  assert.equal(volta.versaoDoFormato, VERSAO_DO_FORMATO);
  const m = estadoDaMemoria(volta);
  assert.ok(m.fatos.some((f) => f.tipo === 'captura' && /Aqua/.test(f.texto)));
  assert.ok(Array.isArray(volta.conversa));
  assert.equal(typeof volta.diretor.tensao, 'number');
});

test('reputação que passa de 50 vira aliança na memória', async () => {
  const jogo = await partidaDe('rwby');
  const ctx = contextoDoJogo(jogo, dados);
  const cena = { titulo: 't', mudancas: [] };
  const { aplicarEfeito } = await import('../fonte/situacoes.js');
  aplicarEfeito(ctx, { reputacao: { faccao: 'huntsmen', valor: 60 } }, cena);
  assert.ok(fatosLembrados(jogo, { tipo: 'alianca' }).length === 1);
  const vilao = alvoDoRegistro(acharNoBanco(dados, ctx.mapa.personagens.grupos.viloes[0], 'RWBY'));
  assert.ok(vilao);
});
