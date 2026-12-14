import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe, flags } from './ajuda.mjs';
import { irPara, resumoDaHistoria, seguirHistoria, escolherNaCena, continuar, combateAutomatico, descansar } from '../fonte/jogo.js';
import { contextoDoJogo, escolhasDaCena, iniciarSituacao, escolher } from '../fonte/situacoes.js';
import { chaveDoMundo, mapaDoMundo, mudarDeLugar } from '../fonte/mundo.js';
import { localAtual } from '../fonte/leitura.js';
import { escolherPeloDiretor } from '../fonte/diretor.js';
import { PERIODOS } from '../fonte/regras.js';
import { fatosLembrados, estadoDaMemoria } from '../fonte/memoria.js';

const sit = (id) => dados.jogo.situacoes.find((s) => s.id === 'obras/re-zero/' + id);
const textoDe = (p) => (typeof p === 'string' ? p : p.texto);

// Joga a campanha inteira escolhendo, em cada cena, a primeira escolha cujo texto casa com
// algum padrão da lista (na ordem); sem nenhuma, a primeira escolha.
async function jogar(padroes) {
  const jogo = await partidaDe('re-zero');
  for (let i = 0; i < 300 && !resumoDaHistoria(jogo, dados).concluida; i++) {
    const h = resumoDaHistoria(jogo, dados);
    if (!h.aqui) irPara(jogo, dados, h.lugares[0].id);
    else if (!h.podeSeguir) descansar(jogo, dados);
    else {
      seguirHistoria(jogo, dados);
      for (let g = 0; g < 30 && jogo.cena; g++) {
        if (jogo.cena.tipo === 'combate') combateAutomatico(jogo, dados);
        else if (jogo.cena.fase === 'escolha') {
          const es = escolhasDaCena(contextoDoJogo(jogo, dados));
          const e = padroes.map((p) => es.find((x) => p.test(x.texto))).find(Boolean) || es[0];
          escolherNaCena(jogo, dados, e.indice);
        } else continuar(jogo, dados);
      }
    }
  }
  const est = jogo.campanhas[chaveDoMundo(localAtual(jogo.build))];
  return { jogo, h: resumoDaHistoria(jogo, dados), est };
}

test('a build de Re:Zero carrega o mapa de Lugnica e começa no distrito comercial', async () => {
  const jogo = await partidaDe('re-zero');
  const ctx = contextoDoJogo(jogo, dados);
  assert.equal(ctx.mapa.id, 're-zero');
  assert.equal(ctx.lugar.id, 'distrito-comercial');
  assert.equal(resumoDaHistoria(jogo, dados).titulo, 'Um Reino sem Rainha');
  assert.equal(mapaDoMundo(dados, { mundo: 'Re:Zero', condicao: 'Canon' }).id, 're-zero');
});

test('quem soma forças caça a Baleia com Crusch e fecha a aliança das candidatas', async () => {
  const { jogo, h, est } = await jogar([/Ajudar a procurar/, /Lutar com Elsa/, /Entrar no bosque com Rem/, /Guiar os canhões/, /Enfrentar Petelgeuse/]);
  assert.equal(h.concluida, true);
  assert.ok(flags(jogo).aliancas >= 3, String(flags(jogo).aliancas));
  assert.ok(flags(jogo)['baleia-caida']);
  assert.ok(est.pulados.includes(4), 'o rastro solitário dos Dedos devia ficar para trás');
  assert.equal(est.fim, 'alianca-das-candidatas');
  assert.ok(fatosLembrados(jogo, { chave: 'insignia-de-emilia' }).length >= 1);
});

test('quem age sozinho e por interesse segue os Dedos sem ajuda e termina sem bandeira', async () => {
  const { jogo, h, est } = await jogar([/vender a informação/, /sumir pelos fundos/, /Deixar a mansão resolver/, /Ler as marcas/, /Enfrentar Petelgeuse/]);
  assert.equal(h.concluida, true);
  assert.ok(flags(jogo).aliancas <= -2, String(flags(jogo).aliancas));
  assert.ok(est.pulados.includes(3), 'a caça à Baleia devia ficar para trás');
  assert.equal(est.fim, 'sem-bandeira');
});

test('mesmo sem aliados, quem tira os aldeões a tempo salva a vila de Arlam', async () => {
  const { jogo, h, est } = await jogar([/vender a informação/, /sumir pelos fundos/, /Deixar a mansão resolver/, /Ler as marcas/, /Tirar todos os aldeões/]);
  assert.equal(h.concluida, true);
  assert.ok(flags(jogo)['vila-salva']);
  assert.equal(est.fim, 'a-vila-de-arlam');
});

test('a cadeia da carroça: Otto volta dias depois para pagar o favor', async () => {
  const jogo = await partidaDe('re-zero');
  mudarDeLugar(jogo, dados, 'estrada-de-liphas');
  jogo.periodo = PERIODOS.indexOf('manha');
  const cena = iniciarSituacao(contextoDoJogo(jogo, dados), sit('otto-atolado'));
  assert.equal(cena.alvo.nome, 'Otto Suwen');
  const i = escolhasDaCena(contextoDoJogo(jogo, dados)).findIndex((e) => /Comprar parte do óleo/.test(e.texto));
  escolher(contextoDoJogo(jogo, dados), i);
  continuar(jogo, dados);
  assert.equal(fatosLembrados(jogo, { chave: 'carroca-de-otto' }).length, 1);
  // No último dia da validade, de tarde e na capital, a volta acontece com certeza.
  mudarDeLugar(jogo, dados, 'distrito-comercial');
  jogo.dia = estadoDaMemoria(jogo).pendentes.find((p) => /otto-volta/.test(p.situacao)).ate;
  jogo.periodo = PERIODOS.indexOf('tarde');
  const volta = escolherPeloDiretor(contextoDoJogo(jogo, dados));
  assert.equal(volta.id, 'obras/re-zero/otto-volta');
  assert.equal(volta.alvo.nome, 'Otto Suwen');
  assert.ok(volta.paragrafos.some((p) => /caderno de dívidas/.test(textoDe(p))));
});

test('os bairros pobres lembram da noite do armazém', async () => {
  const jogo = await partidaDe('re-zero');
  mudarDeLugar(jogo, dados, 'bairros-pobres');
  jogo.periodo = PERIODOS.indexOf('noite');
  const cena = iniciarSituacao(contextoDoJogo(jogo, dados), sit('o-armazem-dos-becos'));
  assert.equal(cena.alvo.nome, 'Elsa Granhiert');
  const i = escolhasDaCena(contextoDoJogo(jogo, dados)).findIndex((e) => /Lutar com Elsa/.test(e.texto));
  escolher(contextoDoJogo(jogo, dados), i);
  for (let g = 0; g < 10 && jogo.cena; g++) {
    if (jogo.cena.tipo === 'combate') combateAutomatico(jogo, dados);
    else continuar(jogo, dados);
  }
  assert.equal(fatosLembrados(jogo, { chave: 'noite-do-armazem' }).length, 1);
  const beco = iniciarSituacao(contextoDoJogo(jogo, dados), sit('beco-dos-tres'));
  assert.ok(beco.paragrafos.some((p) => /noite do armazém/.test(textoDe(p))));
  assert.ok(escolhasDaCena(contextoDoJogo(jogo, dados)).some((e) => /Lembrar a eles quem enfrentou Elsa/.test(e.texto)));
});
