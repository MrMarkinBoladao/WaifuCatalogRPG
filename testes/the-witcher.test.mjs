import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe, flags } from './ajuda.mjs';
import { irPara, resumoDaHistoria, seguirHistoria, escolherNaCena, continuar, combateAutomatico, descansar } from '../fonte/jogo.js';
import { contextoDoJogo, escolhasDaCena, iniciarSituacao } from '../fonte/situacoes.js';
import { chaveDoMundo, mapaDoMundo, mudarDeLugar } from '../fonte/mundo.js';
import { localAtual } from '../fonte/leitura.js';
import { avaliarCondicao } from '../fonte/condicoes.js';
import { estadoDaMemoria, fatosLembrados } from '../fonte/memoria.js';
import { escolherPeloDiretor } from '../fonte/diretor.js';

const OBRA = 'obras/the-witcher/';

// Termina a cena atual escolhendo, em cada escolha, a primeira cujo texto casa com algum padrão.
function terminarCena(jogo, padroes = []) {
  for (let g = 0; g < 30 && jogo.cena; g++) {
    if (jogo.cena.tipo === 'combate') combateAutomatico(jogo, dados);
    else if (jogo.cena.fase === 'escolha') {
      const es = escolhasDaCena(contextoDoJogo(jogo, dados));
      const e = padroes.map((p) => es.find((x) => p.test(x.texto))).find(Boolean) || es[0];
      escolherNaCena(jogo, dados, e.indice);
    } else continuar(jogo, dados);
  }
}

// Joga a campanha inteira escolhendo pelos padrões (na ordem); sem nenhum, a primeira escolha.
async function jogar(padroes, semente = 7) {
  const jogo = await partidaDe('the-witcher', semente);
  for (let i = 0; i < 300 && !resumoDaHistoria(jogo, dados).concluida; i++) {
    const h = resumoDaHistoria(jogo, dados);
    if (!h.aqui) irPara(jogo, dados, h.lugares[0].id);
    else if (!h.podeSeguir) descansar(jogo, dados);
    else {
      seguirHistoria(jogo, dados);
      terminarCena(jogo, padroes);
    }
  }
  const est = jogo.campanhas[chaveDoMundo(localAtual(jogo.build))];
  return { jogo, h: resumoDaHistoria(jogo, dados), est };
}

test('The Witcher, Games continuity: a build carrega o mapa próprio, e as outras condições usam o genérico', async () => {
  const jogo = await partidaDe('the-witcher');
  const ctx = contextoDoJogo(jogo, dados);
  assert.equal(ctx.mapa.id, 'the-witcher');
  assert.equal(ctx.lugar.id, 'pomar-branco');
  assert.equal(ctx.mapa.lugares.filter((l) => l.escondido).length, 1);
  assert.ok(mapaDoMundo(dados, { mundo: 'The Witcher', condicao: 'Toussaint' }).generico);
});

test('quem ajuda sem cobrar segue por Novigrad e termina como lobo entre amigos', async () => {
  const { jogo, h, est } = await jogar([/Caçar o grifo de graça/, /Desafiar as Damas/, /tirar os magos da cidade/, /investigar o ataque/, /Segurar o portão/]);
  assert.equal(h.concluida, true);
  assert.ok(flags(jogo).compaixao >= 3, String(flags(jogo).compaixao));
  assert.ok(est.pulados.includes(3), 'a rota da dívida das Damas devia ficar para trás');
  assert.equal(est.fim, 'lobos-e-amigos');
  assert.ok(fatosLembrados(jogo, { chave: 'magos-do-porto' }).length >= 1);
});

test('quem faz trato com as Damas paga a dívida em Velen e termina com o contrato cumprido', async () => {
  const { jogo, h, est } = await jogar([/Cobrar do comandante/, /Aceitar o trato/, /Pagar o dízimo/, /Provar o valor/, /Segurar o portão/]);
  assert.equal(h.concluida, true);
  assert.ok(est.pulados.includes(2), 'a rota de Novigrad devia ficar para trás');
  assert.equal(est.fim, 'contrato-cumprido');
  assert.equal(avaliarCondicao({ promessa: { chave: 'favor-das-damas', estado: 'cumprida' } }, contextoDoJogo(jogo, dados)), true);
});

test('quem vai embora antes da névoa tem o final longe da batalha', async () => {
  const { est, h } = await jogar([/Caçar o grifo de graça/, /Desafiar as Damas/, /tirar os magos da cidade/, /investigar o ataque/, /Ir embora antes/]);
  assert.equal(est.fim, 'longe-da-nevoa');
  assert.equal(h.final, 'Longe da névoa');
});

test('a dívida de gwent volta dias depois, com a mesma pessoa, que lembra quem pagou', async () => {
  const jogo = await partidaDe('the-witcher');
  mudarDeLugar(jogo, dados, 'novigrad');
  const sit = dados.jogo.situacoes.find((s) => s.id === OBRA + 'aposta-de-gwent');
  const cena = iniciarSituacao(contextoDoJogo(jogo, dados), sit);
  assert.ok(cena && cena.alvo, 'alguém de Novigrad devia estar devendo');
  const alvo = cena.alvo;
  terminarCena(jogo, [/Pagar a dívida/]);
  assert.equal(fatosLembrados(jogo, { chave: 'divida-de-gwent' }).length, 1);
  const [p] = estadoDaMemoria(jogo).pendentes;
  assert.equal(p.situacao, OBRA + 'cobradores-voltam');
  jogo.dia = p.ate; // no último dia da validade, a volta acontece com certeza
  const volta = escolherPeloDiretor(contextoDoJogo(jogo, dados));
  assert.equal(volta.id, OBRA + 'cobradores-voltam');
  assert.equal(volta.alvo.chave, alvo.chave);
  assert.ok(volta.paragrafos.some((x) => /não pede nada/.test(typeof x === 'string' ? x : x.texto)));
});

test('o bruxo na estrada lembra do grifo de Pomar Branco', async () => {
  const jogo = await partidaDe('the-witcher');
  seguirHistoria(jogo, dados);
  terminarCena(jogo, [/Caçar o grifo de graça/]);
  assert.ok(fatosLembrados(jogo, { chave: 'grifo-de-pomar-branco' }).length >= 1);
  const sit = dados.jogo.situacoes.find((s) => s.id === OBRA + 'bruxo-na-estrada');
  const cena = iniciarSituacao(contextoDoJogo(jogo, dados), sit);
  assert.ok(cena && cena.alvo);
  assert.ok(cena.paragrafos.some((x) => /grifo de Pomar Branco/.test(typeof x === 'string' ? x : x.texto)));
});
