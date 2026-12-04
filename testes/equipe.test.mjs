import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe } from './ajuda.mjs';
import { definirFormacao, resumoDaEquipe } from '../fonte/jogo.js';
import { membrosDaPartida } from '../fonte/grupo.js';
import { lacoEntre } from '../fonte/relacoes.js';
import { aplicarEquipe, FORMACOES } from '../fonte/equipe.js';
import { novoCombate, acoesDoAtor, agir, atorAtual, avancar } from '../fonte/combate.js';
import { novaSorte } from '../fonte/sorte.js';

const companionsDe = (jogo) => membrosDaPartida(jogo, dados).filter((m) => !m.ehContractor);
const inimigo = { nome: 'Saco de pancada', tier: 3, atributos: { pvMax: 5000, ataque: 1, defesa: 1, velocidade: 1, vontade: 1 } };

test('formação muda ataque e defesa do grupo; escolta protege o contractor', async () => {
  const jogo = await partidaDe('naruto');
  const ms = membrosDaPartida(jogo, dados);
  const base = novoCombate({ grupo: ms, inimigos: [inimigo] });
  const ref = Object.fromEntries(base.combatentes.map((x) => [x.id, { a: x.ataque, d: x.defesa }]));
  definirFormacao(jogo, dados, 'ofensiva');
  const c = novoCombate({ grupo: ms, inimigos: [inimigo] });
  aplicarEquipe(jogo, c.combatentes);
  const g0 = c.combatentes.find((x) => x.id === 'g1');
  assert.equal(g0.ataque, Math.round(ref.g1.a * 1.15));
  assert.equal(g0.defesa, Math.round(ref.g1.d * 0.85));
  definirFormacao(jogo, dados, 'escolta');
  const e = novoCombate({ grupo: ms, inimigos: [inimigo] });
  aplicarEquipe(jogo, e.combatentes);
  const contractor = e.combatentes.find((x) => x.ehContractor);
  assert.equal(contractor.defesa, Math.round(ref[contractor.id].d * 1.4));
  assert.throws(() => definirFormacao(jogo, dados, 'tartaruga'));
  assert.equal(Object.keys(FORMACOES).length, 4);
});

test('sinergia: amizade 60 dá +10% de ataque às duas; amizade 40 libera o ataque conjunto, uma vez', async () => {
  const jogo = await partidaDe('naruto');
  const [a, b] = companionsDe(jogo);
  const ms = membrosDaPartida(jogo, dados);
  assert.equal(resumoDaEquipe(jogo, dados).pares.length, 0); // laço de mesma obra começa em 30
  lacoEntre(jogo, a, b).amizade = 45;
  let c = novoCombate({ grupo: ms, inimigos: [inimigo] });
  let eq = aplicarEquipe(jogo, c.combatentes);
  assert.equal(eq.sinergias.length, 0);
  const ida = c.combatentes.find((x) => x.chave === a.chave).id;
  assert.ok(eq.parceiros[ida].length === 1);
  lacoEntre(jogo, a, b).amizade = 70;
  const ref = novoCombate({ grupo: ms, inimigos: [inimigo] }).combatentes.find((x) => x.chave === a.chave).ataque;
  c = novoCombate({ grupo: ms, inimigos: [inimigo] });
  eq = aplicarEquipe(jogo, c.combatentes);
  c.parceiros = eq.parceiros;
  assert.equal(c.combatentes.find((x) => x.chave === a.chave).ataque, Math.round(ref * 1.1));
  assert.match(eq.sinergias[0], /dupla afinada/);
  // Na vez de A, o ataque conjunto aparece; depois de usado, some.
  const sorte = novaSorte(5);
  let guarda = 0;
  avancar(c, dados, sorte);
  while (atorAtual(c) && atorAtual(c).id !== ida && guarda++ < 20) agir(c, { acao: 'defender' }, dados, sorte);
  assert.equal(atorAtual(c).id, ida);
  assert.ok(acoesDoAtor(c, atorAtual(c), dados).some((x) => x.id === 'conjunto'));
  const pvAntes = c.combatentes.find((x) => x.lado === 'inimigos').pv;
  agir(c, { acao: 'conjunto', alvo: 'i0' }, dados, sorte);
  assert.ok(c.log.some((l) => /atacam em dupla/.test(l)));
  assert.ok(c.combatentes.find((x) => x.lado === 'inimigos').pv < pvAntes);
  guarda = 0;
  while (atorAtual(c) && atorAtual(c).id !== ida && guarda++ < 20) agir(c, { acao: 'defender' }, dados, sorte);
  assert.equal(atorAtual(c).id, ida);
  assert.ok(!acoesDoAtor(c, atorAtual(c), dados).some((x) => x.id === 'conjunto'));
});
