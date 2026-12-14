import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe, flags } from './ajuda.mjs';
import { irPara, resumoDaHistoria, seguirHistoria, escolherNaCena, continuar, combateAutomatico, descansar, comecarSituacao } from '../fonte/jogo.js';
import { contextoDoJogo, escolhasDaCena } from '../fonte/situacoes.js';
import { chaveDoMundo, mapaDoMundo, lugarAtual } from '../fonte/mundo.js';
import { localAtual } from '../fonte/leitura.js';
import { consequenciasProntas, fatosLembrados } from '../fonte/memoria.js';
import { escolherPeloDiretor } from '../fonte/diretor.js';

// Resolve a cena atual (lutas no automático), escolhendo pela lista de padrões.
function resolverCena(jogo, padroes = []) {
  for (let g = 0; g < 30 && jogo.cena; g++) {
    if (jogo.cena.tipo === 'combate') combateAutomatico(jogo, dados);
    else if (jogo.cena.fase === 'escolha') {
      const es = escolhasDaCena(contextoDoJogo(jogo, dados));
      const e = padroes.map((p) => es.find((x) => p.test(x.texto))).find(Boolean) || es[0];
      escolherNaCena(jogo, dados, e.indice);
    } else continuar(jogo, dados);
  }
}

// Joga a campanha inteira escolhendo, em cada cena, a primeira escolha que casa com um padrão.
async function jogar(padroes) {
  const jogo = await partidaDe('one-piece');
  for (let i = 0; i < 300 && !resumoDaHistoria(jogo, dados).concluida; i++) {
    const h = resumoDaHistoria(jogo, dados);
    if (!h.aqui) irPara(jogo, dados, h.lugares[0].id);
    else if (!h.podeSeguir) descansar(jogo, dados);
    else {
      seguirHistoria(jogo, dados);
      resolverCena(jogo, padroes);
    }
  }
  const est = jogo.campanhas[chaveDoMundo(localAtual(jogo.build))];
  return { jogo, h: resumoDaHistoria(jogo, dados), est };
}

test('a build de One Piece cai no mapa do East Blue (Four Seas)', async () => {
  const jogo = await partidaDe('one-piece');
  const mapa = mapaDoMundo(dados, localAtual(jogo.build));
  assert.equal(mapa.id, 'one-piece');
  assert.equal(lugarAtual(jogo, dados).id, 'shells-town');
});

test('quem fica do lado das vilas liberta Cocoyasi e termina com bandeira própria ou lenda', async () => {
  const { jogo, h, est } = await jogar([/Pular o muro/, /Segurar a ladeira/, /Convencer os homens da frota/, /derrubar o dono/, /furar o bloqueio/]);
  assert.equal(h.concluida, true);
  assert.ok(flags(jogo).bandeira >= 1, String(flags(jogo).bandeira));
  assert.ok(est.pulados.includes(4), 'a rota da recompensa devia ficar para trás');
  assert.ok(['bandeira-propria', 'lenda-de-bar'].includes(est.fim), est.fim);
});

test('quem resolve pela Marinha cobra a recompensa e termina com ordem no mar', async () => {
  const { jogo, h, est } = await jogar([/Levar provas/, /Mandar um aviso/, /Acender o sinal/, /Provar que o capitão/, /Ajudar .* a limpar/]);
  assert.equal(h.concluida, true);
  assert.ok(flags(jogo).bandeira <= -1, String(flags(jogo).bandeira));
  assert.ok(est.pulados.includes(3), 'a rota de Arlong Park devia ficar para trás');
  assert.equal(est.fim, 'aliado-da-marinha');
  assert.equal(h.final, 'Ordem no mar');
});

test('o pirata humilhado no cais volta dias depois, lembrando a surra', async () => {
  const jogo = await partidaDe('one-piece');
  const cena = comecarSituacao(jogo, dados, 'obras/one-piece/bandeira-no-cais');
  assert.ok(cena && cena.alvo);
  const alvo = cena.alvo;
  resolverCena(jogo, [/Se meter/]);
  assert.equal(fatosLembrados(jogo, { chave: 'surra-no-cais' }).length, 1, 'a luta no cais devia ter sido vencida');
  const local = contextoDoJogo(jogo, dados).local;
  jogo.dia += 10; // último dia da validade: a volta é certa
  assert.equal(consequenciasProntas(jogo, local).length, 1);
  const volta = escolherPeloDiretor(contextoDoJogo(jogo, dados));
  assert.equal(volta.id, 'obras/one-piece/acerto-de-contas');
  assert.equal(volta.alvo.nome, alvo.nome);
  assert.match(JSON.stringify(volta.paragrafos), /não esqueceu o cais/);
  assert.match(volta.retorno, /acertar as contas/);
});

test('Cocoyasi lembra quem a libertou', async () => {
  const { jogo } = await jogar([/Pular o muro/, /Segurar a ladeira/, /Convencer os homens da frota/, /derrubar o dono/, /furar o bloqueio/]);
  irPara(jogo, dados, 'cocoyasi'); // Nojiko fica no pomar (rotina)
  const cena = comecarSituacao(jogo, dados, 'obras/one-piece/pomar-de-nojiko');
  assert.ok(cena);
  assert.match(JSON.stringify(cena.paragrafos), /ninguém mais fecha a porta/);
  const es = escolhasDaCena(contextoDoJogo(jogo, dados));
  assert.ok(es.some((e) => /O que Cocoyasi ainda precisa/i.test(e.texto)));
});
