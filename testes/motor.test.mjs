import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe, flags } from './ajuda.mjs';
import { atributosDoTier, chanceDoTeste, chanceDeCaptura, tierComoNumero, experienciaParaSubir } from '../fonte/regras.js';
import { calcularExpressao, trocarMarcadores } from '../fonte/textos.js';
import { avaliarCondicao, condicaoEspecifica } from '../fonte/condicoes.js';
import { membrosDaPartida, efeitosDoGrupo, darExperiencia } from '../fonte/grupo.js';
import { contextoDoJogo } from '../fonte/situacoes.js';
import { novaSorte, sortear } from '../fonte/sorte.js';
import { indicesDaObra, personagensDaObra } from '../fonte/leitura.js';

test('atributos crescem 1,5× por tier', () => {
  const t5 = atributosDoTier(5);
  const t6 = atributosDoTier(6);
  assert.equal(t5.pvMax, Math.round(30 * 1.5 ** 4));
  assert.ok(Math.abs(t6.ataque / t5.ataque - 1.5) < 0.05);
  assert.equal(tierComoNumero('X'), 11);
  assert.equal(tierComoNumero('7'), 7);
});

test('chances ficam entre 5% e 95%', () => {
  assert.equal(chanceDoTeste(5, 5), 0.5);
  assert.equal(chanceDoTeste(20, 1), 0.95);
  assert.equal(chanceDoTeste(0, 10), 0.05);
  const cheia = chanceDeCaptura({ bonusDoMeio: 10, pvAtual: 100, pvMax: 100, tierAlvo: 5, tierContractor: 5, vontadeAlvo: 25 });
  const ferida = chanceDeCaptura({ bonusDoMeio: 10, pvAtual: 10, pvMax: 100, tierAlvo: 5, tierContractor: 5, vontadeAlvo: 25 });
  assert.ok(cheia < 0.1 && ferida > 0.5);
  assert.ok(experienciaParaSubir(2) > experienciaParaSubir(1));
});

test('expressões sem eval', () => {
  assert.equal(calcularExpressao('8 + dr*5', { dr: 5 }), 33);
  assert.equal(calcularExpressao('(alvo.tier - 1) / 2', { 'alvo.tier': 7 }), 3);
  assert.equal(calcularExpressao(-3, {}), -3);
  assert.throws(() => calcularExpressao('process.exit()', {}), /Variável desconhecida|inválida/);
  assert.equal(trocarMarcadores('{alvo} em {mundo}, {outro}', { alvo: 'Erza', mundo: 'Fiore' }), 'Erza em Fiore, {outro}');
});

test('sorte com semente é reproduzível', () => {
  const a = novaSorte(42);
  const b = novaSorte(42);
  for (let i = 0; i < 20; i++) assert.equal(sortear(a), sortear(b));
});

test('séquito do Alvin: Possess dá o tier e as tags do Kirito; Talents e Defenses viram mecânica', async () => {
  const jogo = await partidaDe('alvin');
  const membros = membrosDaPartida(jogo, dados);
  const alvin = membros.find((m) => m.ehContractor);
  assert.equal(alvin.tierNum, 6);
  assert.equal(alvin.corpo, 'Kirigaya Kazuto/Kirito');
  assert.deepEqual(alvin.tags.sort(), ['cl', 'sc']);
  assert.equal(alvin.bonusTeste.combate, 2); // Martial Talent
  assert.ok(alvin.acoes.includes('cura-de-campo')); // Body Tune-Up
  const yui = membros.find((m) => m.nome === 'Yui');
  assert.equal(yui.ativo, true);
  assert.equal(yui.bonusTeste.combate || 0, 0); // Talent sem Talent Sharing fica no contractor
  const g = efeitosDoGrupo(jogo, dados);
  assert.equal(g.defesas.cl, 2); // Stress Defense x2: imunidade
  assert.equal(g.captura[0].nome, 'Seal of Approval');
});

test('Shroud of Power põe o contractor em tier 5', async () => {
  const jogo = await partidaDe('alvin');
  jogo.build.origem = { id: 'origens/drop-in' };
  jogo.build.compras = jogo.build.compras.filter((c) => c.id !== 'bindings/seal-of-approval');
  jogo.build.compras.push({ id: 'bindings/shroud-of-power' });
  const c = membrosDaPartida(jogo, dados).find((m) => m.ehContractor);
  assert.equal(c.tierNum, 5);
});

test('condições leem a build, o mundo e a partida', async () => {
  const jogo = await partidaDe('alvin');
  const ctx = contextoDoJogo(jogo, dados);
  assert.ok(avaliarCondicao({ tem: 'talents/martial-talent' }, ctx));
  assert.ok(!avaliarCondicao({ tem: 'talents/communication-talent' }, ctx));
  assert.ok(avaliarCondicao({ quantidade: { id: 'defenses/stress-defense', min: 2 } }, ctx));
  assert.ok(avaliarCondicao({ origem: 'possess' }, ctx));
  assert.ok(avaliarCondicao({ obra: 'Fairy Tail', dr: { min: 5, max: 5 } }, ctx));
  assert.ok(avaliarCondicao({ companion: { nome: 'Yui', tag: 'sc' } }, ctx));
  assert.ok(avaliarCondicao({ tag: 'di' }, ctx));
  assert.ok(avaliarCondicao({ categoria: { id: 'bindings' } }, ctx));
  assert.ok(avaliarCondicao({ todas: [{ dia: 1 }, { nao: { flag: 'x' } }] }, ctx));
  flags(jogo).x = 2;
  assert.ok(avaliarCondicao({ flag: { nome: 'x', min: 2 } }, contextoDoJogo(jogo, dados)));
  assert.ok(condicaoEspecifica({ todas: [{ dia: 1 }, { tem: 'talents/martial-talent' }] }));
  assert.ok(!condicaoEspecifica({ dr: { min: 3 } }));
  assert.throws(() => avaliarCondicao({ inventada: 1 }, ctx), /desconhecida/);
});

test('obras: o mundo acha os personagens do banco', () => {
  assert.ok(indicesDaObra(dados, 'Fairy Tail').length >= 1);
  assert.ok(personagensDaObra(dados, 'Touhou', { tierMin: 7, tierMax: 7 }).some((p) => p.nome === 'Kirisame Marisa'));
});

test('experiência sobe de nível e aumenta os atributos', async () => {
  const jogo = await partidaDe('alvin');
  const antes = membrosDaPartida(jogo, dados).find((m) => m.ehContractor).atributos.ataque;
  const msgs = darExperiencia(jogo, ['contractor'], 200, { contractor: 'Alvin' });
  assert.ok(msgs.length >= 1);
  const depois = membrosDaPartida(jogo, dados).find((m) => m.ehContractor).atributos.ataque;
  assert.ok(depois > antes);
});
