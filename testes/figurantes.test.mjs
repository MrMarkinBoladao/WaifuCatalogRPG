import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe } from './ajuda.mjs';
import { resolverInimigos } from '../fonte/inimigos.js';
import { registrarCaptura } from '../fonte/escrita.js';
import { contextoDoJogo, variaveisDeExpressao } from '../fonte/situacoes.js';
import { resultadoDaBuild, localAtual } from '../fonte/leitura.js';

test('figurantes: gente comum é capturável; bicho e monstro, não', async () => {
  const jogo = await partidaDe('alvin');
  const ctx = contextoDoJogo(jogo, dados);
  const [bandido] = resolverInimigos([{ inimigo: 'bandido' }], ctx, variaveisDeExpressao(ctx));
  const [fera] = resolverInimigos([{ inimigo: 'fera' }], ctx, variaveisDeExpressao(ctx));
  assert.equal(bandido.capturavel, true);
  assert.equal(bandido.figurante, true);
  assert.equal(fera.capturavel, false);
  assert.ok(Object.values(dados.jogo.inimigos.inimigos).filter((x) => x.figurante).length >= 5);
  // O mapa pode tirar: o capanga de Axel é um goblin.
  const kono = await partidaDe('konosuba');
  const kctx = contextoDoJogo(kono, dados);
  const [goblin] = resolverInimigos([{ inimigo: 'capanga' }], kctx, variaveisDeExpressao(kctx));
  assert.equal(goblin.nome, 'Goblin');
  assert.equal(goblin.capturavel, false);
});

test('figurante capturado: 5% do preço do tier, papel figurante, sem valor de venda', async () => {
  const jogo = await partidaDe('alvin');
  const antes = resultadoDaBuild(jogo, dados).conferencia.saldoFinal;
  const r = registrarCaptura(jogo, dados, { nome: 'Bandido nº 1', obra: 'Teste', tier: 5, papel: 'figurante' });
  assert.ok(r.ok);
  const linha = jogo.build.companions.find((c) => c.nome === 'Bandido nº 1');
  assert.equal(linha.papel, 'figurante');
  const res = resultadoDaBuild(jogo, dados);
  const ganho = res.conferencia.saldoFinal - antes;
  assert.ok(ganho >= 0 && ganho <= 5, 'captura de figurante paga pouco: ' + ganho);
});

test('figurante capturado numa luta entra no séquito com nome próprio e a obra do mundo', async () => {
  const { irPara, comecarSituacao, escolherNaCena, acaoNoCombate, continuar } = await import('../fonte/jogo.js');
  const jogo = await partidaDe('alvin');
  irPara(jogo, dados, 'floresta-leste');
  comecarSituacao(jogo, dados, 'geral/estrada/emboscada');
  escolherNaCena(jogo, dados, 0);
  if (!jogo.cena.combate) continuar(jogo, dados);
  const c = jogo.cena.combate;
  assert.ok(c, 'a emboscada vira luta');
  const ini = c.combatentes.filter((x) => x.lado === 'inimigos');
  assert.ok(ini.every((x) => x.capturavel && x.figurante));
  ini[0].capturado = true;
  c.capturados.push({ nome: ini[0].nome, obra: '', tier: ini[0].tier, ref: null, figurante: true });
  for (const x of ini) x.fora = true;
  c.meiosDeCaptura = [{ nome: 'teste', metodo: 'imediato', bonus: 0 }]; // sem selo: entra na hora
  c.fim = 'vitoria';
  const ator = c.combatentes.find((x) => x.lado === 'grupo');
  acaoNoCombate(jogo, dados, { acao: 'defender', ator: ator.id });
  const linha = jogo.build.companions.find((x) => x.papel === 'figurante');
  assert.ok(linha, 'figurante na build');
  assert.match(linha.nome, / nº 1$/); // o nome local do capanga (em Fiore, mago de guilda das trevas)
  assert.equal(linha.obra, localAtual(jogo.build).mundo);
  assert.equal(jogo.estatisticas.figurantes, 1);
});
