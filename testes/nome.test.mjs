import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe } from './ajuda.mjs';
import { nomeLegivel, corpoDaBuild, nomeDoContractor, definirNomeDeTela, painelDoNome } from '../fonte/nome.js';
import { nomeDaPartida, resumoDaBase, exportarBuild, lerPartida } from '../fonte/jogo.js';
import { membrosDaPartida } from '../fonte/grupo.js';
import { listarPartidas } from '../fonte/gravacao.js';

const contractor = (jogo) => membrosDaPartida(jogo, dados).find((m) => m.ehContractor);

test('nome que não se lê não aparece: ●●●●● vira o corpo do Possess', async () => {
  assert.equal(nomeLegivel('●●●●●'), '');
  assert.equal(nomeLegivel('  Ana  Maria '), 'Ana Maria');
  const jogo = await partidaDe('argento-vampir');
  assert.equal(jogo.build.contractor, '●●●●●');
  assert.equal(corpoDaBuild(jogo.build), 'Argento Vampir');
  assert.equal(nomeDoContractor(jogo), 'Argento Vampir');
  assert.equal(contractor(jogo).nome, 'Argento Vampir');
  assert.equal(resumoDaBase(jogo, dados).contractor, 'Argento Vampir');
  assert.doesNotMatch(nomeDaPartida(jogo), /●/);
  assert.ok(!jogo.diario.some((d) => /●/.test(d.texto)));
});

test('nome escrito nos Ajustes vale no jogo inteiro, e a build fica como está', async () => {
  const jogo = await partidaDe('argento-vampir');
  const r = definirNomeDeTela(jogo, { nome: 'Marcos', modo: 'nome-corpo' });
  assert.ok(r.ok, r.motivo);
  assert.equal(r.nome, 'Marcos (Argento Vampir)');
  assert.equal(contractor(jogo).nome, 'Marcos (Argento Vampir)');
  assert.match(nomeDaPartida(jogo), /^Marcos \(Argento Vampir\) — /);
  assert.equal(jogo.build.contractor, '●●●●●');
  assert.match(exportarBuild(jogo, dados), /Contractor: ●●●●●/);
  definirNomeDeTela(jogo, { nome: 'Marcos', modo: 'corpo' });
  assert.equal(nomeDoContractor(jogo), 'Argento Vampir');
  definirNomeDeTela(jogo, { nome: 'Marcos', modo: 'nome' });
  assert.equal(nomeDoContractor(lerPartida(JSON.stringify(jogo))), 'Marcos');
});

test('origem sem corpo na build: o corpo se escreve à mão; campos vazios voltam à build', async () => {
  const jogo = await partidaDe('argento-vampir');
  delete jogo.build.origem;
  assert.equal(nomeDoContractor(jogo), 'Contractor');
  assert.equal(nomeDoContractor(jogo, 'o contractor'), 'o contractor');
  definirNomeDeTela(jogo, { corpo: 'Natsuki Subaru', modo: 'nome-corpo' });
  assert.equal(nomeDoContractor(jogo), 'Natsuki Subaru'); // sem nome legível, fica o corpo
  definirNomeDeTela(jogo, { nome: 'Kai', corpo: 'Natsuki Subaru', modo: 'nome-corpo' });
  assert.equal(nomeDoContractor(jogo), 'Kai (Natsuki Subaru)');
  assert.equal(definirNomeDeTela(jogo, { nome: '●●●' }).ok, false);
  assert.equal(nomeDoContractor(jogo), 'Kai (Natsuki Subaru)');
  definirNomeDeTela(jogo, {});
  assert.equal(nomeDoContractor(jogo), 'Contractor');
  const alvin = await partidaDe('alvin');
  assert.equal(nomeDoContractor(alvin), 'Alvin');
  assert.equal(painelDoNome(alvin).corpoDaOrigem, 'Kirigaya Kazuto/Kirito');
});

test('a lista de partidas não mostra nome ilegível gravado por versões antigas', () => {
  const armazem = new Map();
  armazem.getItem = (k) => (Map.prototype.has.call(armazem, k) ? Map.prototype.get.call(armazem, k) : null);
  armazem.setItem = (k, v) => Map.prototype.set.call(armazem, k, v);
  armazem.setItem('wcrpg/partidas', JSON.stringify([{ id: 'a', nome: '●●●●● — Fairy Tail, dia 3', atualizadaEm: '2026-12-01' }, { id: 'b', nome: 'Alvin — Fairy Tail, dia 1', atualizadaEm: '2026-11-01' }]));
  assert.deepEqual(listarPartidas(armazem).map((p) => p.nome), ['Contractor — Fairy Tail, dia 3', 'Alvin — Fairy Tail, dia 1']);
});
