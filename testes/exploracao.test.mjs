import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe } from './ajuda.mjs';
import { irPara, resumoDaBase, comecarSituacao, escolherNaCena, enciclopedia } from '../fonte/jogo.js';
import { contextoDoJogo, efeitoDaAbordagem } from '../fonte/situacoes.js';
import { avaliarCondicao } from '../fonte/condicoes.js';

test('lugar escondido: fora do mapa até ser descoberto; descobrir abre o caminho', async () => {
  const jogo = await partidaDe('alvin'); // Fairy Tail: a Ilha Galuna está escondida
  assert.ok(!resumoDaBase(jogo, dados).lugares.some((l) => l.id === 'ilha-galuna'));
  assert.throws(() => irPara(jogo, dados, 'ilha-galuna'), /Ninguém do grupo sabe chegar/);
  assert.ok(!enciclopedia(jogo, dados)[0].lugares.some((l) => l.nome === 'Ilha Galuna'));
  assert.equal(avaliarCondicao({ lugarEscondido: true }, contextoDoJogo(jogo, dados)), true);
  irPara(jogo, dados, 'magnolia');
  comecarSituacao(jogo, dados, 'geral/exploracao/rumor-de-taverna');
  jogo.build.ajustes.push({ descricao: 'teste', valor: 50 });
  escolherNaCena(jogo, dados, 1); // pagar a rodada
  assert.ok(jogo.cena.mudancas.some((m) => /Lugar descoberto: Ilha Galuna/.test(m)));
  jogo.cena = null;
  assert.ok(resumoDaBase(jogo, dados).lugares.some((l) => l.id === 'ilha-galuna'));
  assert.equal(avaliarCondicao({ lugarEscondido: true }, contextoDoJogo(jogo, dados)), false);
  irPara(jogo, dados, 'ilha-galuna');
});

test('persuasão: a abordagem pesa conforme o jeito do alvo', () => {
  const erza = { nome: 'Erza Scarlet', obra: 'Fairy Tail' }; // séria, leal, competitiva
  assert.equal(efeitoDaAbordagem(dados, erza, 'logica').bonus, 2);
  assert.equal(efeitoDaAbordagem(dados, erza, 'pressao').bonus, 1); // competitiva +2, leal -1
  assert.equal(efeitoDaAbordagem(dados, erza, 'charme').bonus, -1);
  const wendy = { nome: 'Wendy Marvell', obra: 'Fairy Tail' }; // gentil, tímida
  assert.equal(efeitoDaAbordagem(dados, wendy, 'pressao').bonus, -4);
  assert.equal(efeitoDaAbordagem(dados, { nome: 'Ninguém', obra: 'X' }, 'charme').bonus, 0);
  assert.equal(efeitoDaAbordagem(dados, wendy, 'grito'), null);
});
