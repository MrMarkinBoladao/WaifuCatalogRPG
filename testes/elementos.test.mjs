import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe } from './ajuda.mjs';
import { elementoDoTexto, multiplicadorElemental, elementosDoContractor, temasDoStronghold } from '../fonte/elementos.js';
import { novoCombate, agir, avancar } from '../fonte/combate.js';
import { atributosDoTier } from '../fonte/regras.js';
import { novaSorte } from '../fonte/sorte.js';

test('elementos: doze, cada um com o seu oposto; o texto da build vira id', () => {
  const els = dados.jogo.elementos.elementos;
  assert.equal(Object.keys(els).length, 12);
  assert.equal(els.volcanic.oposto, 'boreal');
  assert.equal(els.bestial.oposto, 'burial');
  assert.equal(elementoDoTexto(dados, 'Volcanic (Fire)'), 'volcanic');
  assert.equal(elementoDoTexto(dados, 'Fogo'), null);
  assert.equal(multiplicadorElemental(dados, ['volcanic'], ['boreal']), 1.5);
  assert.equal(multiplicadorElemental(dados, ['volcanic'], ['volcanic']), 0.5);
  assert.equal(multiplicadorElemental(dados, ['volcanic', 'boreal'], ['volcanic']), 1.5, 'o Prismatic escolhe o melhor');
  assert.equal(multiplicadorElemental(dados, [], ['volcanic']), 1);
});

test('Elemental Shroud dá o elemento ao contractor; o tema vem de Stronghold Themes', async () => {
  const jogo = await partidaDe('alvin');
  assert.deepEqual(elementosDoContractor(jogo, dados), []);
  jogo.build.compras.push({ id: 'bindings/shroud-of-power' }, { id: 'bindings/elemental-shroud', escolha: ['Boreal'] });
  assert.deepEqual(elementosDoContractor(jogo, dados), ['boreal']);
  assert.deepEqual(temasDoStronghold(jogo, dados), []);
});

test('Fúria elemental contra o elemento oposto bate mais forte', () => {
  const base = (nome, elementos, lado) => ({ nome, elementos, atributos: { ...atributosDoTier(5), pvMax: 10000 }, acoes: lado === 'grupo' ? ['furia-elemental'] : [], ehContractor: lado === 'grupo', chave: lado === 'grupo' ? 'contractor' : null });
  const dano = (elInimigo) => {
    const c = novoCombate({ grupo: [base('Eu', ['volcanic'], 'grupo')], inimigos: [base('Alvo', elInimigo, 'inimigos')], defesas: {}, meiosDeCaptura: [] });
    const eu = c.combatentes.find((x) => x.lado === 'grupo');
    const alvo = c.combatentes.find((x) => x.lado === 'inimigos');
    eu.velocidade = 99;
    const sorte = novaSorte(7);
    avancar(c, dados, sorte);
    agir(c, { acao: 'furia-elemental' }, dados, sorte);
    return alvo.pvMax - alvo.pv;
  };
  const neutro = dano([]);
  assert.ok(dano(['boreal']) > neutro * 1.3, 'oposto: ' + dano(['boreal']) + ' x ' + neutro);
  assert.ok(dano(['volcanic']) < neutro * 0.7);
});
