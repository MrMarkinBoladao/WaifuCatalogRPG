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

const sit = (id) => dados.jogo.situacoes.find((s) => s.id === 'obras/honkai-star-rail/' + id);

// Joga a campanha inteira escolhendo, em cada cena, a primeira escolha cujo texto casa com
// algum padrão da lista (na ordem); sem nenhuma, a primeira escolha.
async function jogar(padroes) {
  const jogo = await partidaDe('honkai-star-rail');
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

test('a build de Belobog carrega o mapa de Jarilo-VI e começa nas Planícies Nevadas', async () => {
  const jogo = await partidaDe('honkai-star-rail');
  const ctx = contextoDoJogo(jogo, dados);
  assert.equal(ctx.mapa.id, 'honkai-star-rail');
  assert.equal(ctx.lugar.id, 'planicie-nevada');
  assert.equal(resumoDaHistoria(jogo, dados).titulo, 'A Cidade sob a Neve Eterna');
  // As outras condições do mundo usam o mapa genérico.
  assert.equal(mapaDoMundo(dados, { mundo: 'Honkai: Star Rail', condicao: 'Luofu' }).generico, true);
});

test('quem fica com o Subsolo desce à Grande Mina e vê o céu do Subsolo', async () => {
  const { jogo, h, est } = await jogar([/Sumir na nevasca/, /Procurar Serval/, /Ajudar Natasha/, /Segurar o túnel/, /Enfrentar Cocolia/]);
  assert.equal(h.concluida, true);
  assert.ok(flags(jogo).lado >= 2, String(flags(jogo).lado));
  assert.ok(est.pulados.includes(4), 'a rota dos arquivos da Guarda devia ficar para trás');
  assert.equal(est.fim, 'o-ceu-do-subsolo');
  assert.ok(fatosLembrados(jogo, { chave: 'noite-na-clinica' }).length >= 1);
});

test('quem serve à Guarda e entrega o Fogo Selvagem lê os arquivos e termina com a Juba de Prata', async () => {
  const { jogo, h, est } = await jogar([/Lutar ao lado da patrulha/, /Responder às perguntas/, /Avisar a Guarda/, /Convencer Pela/, /Enfrentar Cocolia/]);
  assert.equal(h.concluida, true);
  assert.ok(est.pulados.includes(3), 'a rota da Grande Mina devia ficar para trás');
  assert.equal(est.fim, 'a-juba-de-prata');
  assert.equal(h.final, 'A Juba de Prata');
  assert.ok(flags(jogo).delatou);
});

test('a cadeia das Toupeiras: Hook volta dias depois lembrando da caixa de música', async () => {
  const jogo = await partidaDe('honkai-star-rail');
  mudarDeLugar(jogo, dados, 'cidade-de-boulder');
  const cena = iniciarSituacao(contextoDoJogo(jogo, dados), sit('toupeiras-de-hook'));
  assert.equal(cena.alvo.nome, 'Hook');
  escolher(contextoDoJogo(jogo, dados), 0);
  continuar(jogo, dados);
  assert.equal(fatosLembrados(jogo, { chave: 'caixa-de-musica' }).length, 1);
  // No último dia da validade, de manhã e em Boulder, a volta acontece com certeza.
  jogo.dia = estadoDaMemoria(jogo).pendentes.find((p) => /hook-volta/.test(p.situacao)).ate;
  jogo.periodo = PERIODOS.indexOf('manha');
  const volta = escolherPeloDiretor(contextoDoJogo(jogo, dados));
  assert.equal(volta.id, 'obras/honkai-star-rail/hook-volta');
  assert.equal(volta.alvo.nome, 'Hook');
  assert.ok(volta.paragrafos.some((p) => /pagar a dívida/.test(typeof p === 'string' ? p : p.texto)));
  assert.ok(escolhasDaCena(contextoDoJogo(jogo, dados)).some((e) => /presente das Toupeiras/.test(e.texto)));
});

test('a Guarda lembra de quem lutou com Gepard na neve', async () => {
  const jogo = await partidaDe('honkai-star-rail');
  const cena = iniciarSituacao(contextoDoJogo(jogo, dados), sit('gelo-e-fragmentum'));
  assert.equal(cena.alvo.nome, 'Gepard Landau');
  const i = escolhasDaCena(contextoDoJogo(jogo, dados)).findIndex((e) => /Lutar ao lado da patrulha/.test(e.texto));
  escolher(contextoDoJogo(jogo, dados), i);
  for (let g = 0; g < 10 && jogo.cena; g++) {
    if (jogo.cena.tipo === 'combate') combateAutomatico(jogo, dados);
    else continuar(jogo, dados);
  }
  assert.equal(fatosLembrados(jogo, { chave: 'gepard-na-neve' }).length, 1);
  mudarDeLugar(jogo, dados, 'distrito-administrativo');
  const fila = iniciarSituacao(contextoDoJogo(jogo, dados), sit('fila-da-racao'));
  assert.ok(fila.paragrafos.some((p) => /capitão Gepard/.test(typeof p === 'string' ? p : p.texto)));
  assert.ok(escolhasDaCena(contextoDoJogo(jogo, dados)).some((e) => /com base no que o grupo fez pela Guarda/.test(e.texto)));
});
