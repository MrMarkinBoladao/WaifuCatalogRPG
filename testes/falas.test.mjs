import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe } from './ajuda.mjs';
import { paragrafos, separarFala, textoLegivel, MARCA_DE_FALA } from '../fonte/textos.js';
import { tracosDe, relacaoDoMembro, depoisDaVitoria, conversar, mudarRelacao } from '../fonte/relacoes.js';
import { registrarCaptura } from '../fonte/escrita.js';
import { membrosDaPartida } from '../fonte/grupo.js';
import { contextoDoJogo } from '../fonte/situacoes.js';

const membro = (jogo, nome) => membrosDaPartida(jogo, dados).find((m) => m.nome === nome);

test('fala de personagem: na cena vira balão com o nome; fora dela, "Nome: “texto”"', async () => {
  const jogo = await partidaDe('alvin');
  const ctx = contextoDoJogo(jogo, dados);
  const texto = ['A névoa cobre o lago.', { fala: 'alvo', texto: 'Ninguém passa!' }, { fala: 'contractor', texto: 'Vamos ver.' }];
  const vars = { alvo: 'Cirno', contractor: 'Alvin' };
  const cena = paragrafos(texto, vars, ctx, { falas: true });
  assert.equal(cena.length, 3);
  assert.ok(cena[1].startsWith(MARCA_DE_FALA));
  assert.deepEqual(separarFala(cena[1]), { quem: 'Cirno', texto: 'Ninguém passa!' });
  assert.equal(textoLegivel(cena[2]), 'Alvin: “Vamos ver.”');
  assert.equal(paragrafos(texto, vars, ctx)[1], 'Cirno: “Ninguém passa!”');
  // Sem alvo, a fala do alvo some em vez de sair sem nome.
  assert.equal(paragrafos(texto, { contractor: 'Alvin' }, ctx, { falas: true }).length, 2);
});

test('as cenas da campanha de Touhou têm falas', () => {
  const lago = dados.jogo.situacoes.find((s) => /lago$/.test(s.id) && s.capitulo);
  assert.ok(lago && lago.texto.some((p) => p && p.fala === 'alvo'));
});

test('personalidade: traços só de quem a obra define, e mudam a relação', async () => {
  const jogo = await partidaDe('alvin');
  registrarCaptura(jogo, dados, { nome: 'Erza Scarlet', obra: 'Fairy Tail', tier: 7 });
  registrarCaptura(jogo, dados, { nome: 'Lucy Heartfilia', obra: 'Fairy Tail', tier: 6 });
  const erza = membro(jogo, 'Erza Scarlet');
  const lucy = membro(jogo, 'Lucy Heartfilia');
  assert.deepEqual(tracosDe(dados, membro(jogo, 'Yui')), []);
  assert.ok(tracosDe(dados, erza).includes('competitiva'));
  depoisDaVitoria(jogo, dados, [erza.chave, lucy.chave]);
  assert.equal(relacaoDoMembro(jogo, dados, erza).respeito, 34);
  assert.equal(relacaoDoMembro(jogo, dados, lucy).respeito, 32);
  const r = conversar(jogo, dados, lucy.chave);
  assert.equal(r.relacao.amizade, 35); // gentil: +5
  mudarRelacao(jogo, dados, erza, { lealdade: -80 });
  assert.equal(relacaoDoMembro(jogo, dados, erza).lealdade, 60); // leal
});
