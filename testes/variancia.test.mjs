import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe } from './ajuda.mjs';
import { explorar, descansar, resumoDaBase } from '../fonte/jogo.js';
import { variacoesDoMundo, fatorDePrecoDoMundo, residentesDoMundo, sortearRessonancia, NIVEL_DA_VARIANCIA } from '../fonte/variancia.js';
import { efeitosDoGrupo } from '../fonte/grupo.js';
import { localAtual, mundoEhDaObra } from '../fonte/leitura.js';
import { mapaDoMundo } from '../fonte/mundo.js';
import { candidatosDoBanco } from '../fonte/inimigos.js';
import { contextoDoJogo } from '../fonte/situacoes.js';

test('World Variance: Close Enough é o padrão e dá uma diferença pequena ao mundo de partida', async () => {
  const jogo = await partidaDe('alvin');
  assert.equal(efeitosDoGrupo(jogo, dados).contrato.variancia, 'perto');
  const k = Object.keys(jogo.variacoes || {});
  assert.equal(k.length, 1);
  const lista = jogo.variacoes[k[0]];
  assert.equal(lista.length, 1);
  assert.ok(['reputacao', 'precos', 'inimigos'].includes(lista[0].tipo));
  assert.ok(lista[0].texto.length > 10);
});

test('World Variance: mesma partida, mesmas diferenças; Pinpoint Lock não muda nada', async () => {
  const a = await partidaDe('alvin');
  const local = localAtual(a.build);
  const mapa = mapaDoMundo(dados, local);
  const l1 = variacoesDoMundo({ semente: 7, reputacao: {} }, dados, local, mapa, 3).lista;
  const l2 = variacoesDoMundo({ semente: 7, reputacao: {} }, dados, local, mapa, 3).lista;
  assert.deepEqual(l1, l2);
  assert.equal(l1.length, 3);
  assert.deepEqual(variacoesDoMundo({ semente: 7, reputacao: {} }, dados, local, mapa, NIVEL_DA_VARIANCIA.fiel).lista, []);
});

test('World Variance: versões locais de outras obras entram nos encontros com qualquer pessoa', async () => {
  const jogo = await partidaDe('alvin');
  const local = localAtual(jogo.build);
  jogo.variacoes = { [Object.keys(jogo.variacoes)[0]]: [] };
  const mapa = mapaDoMundo(dados, local);
  let lista = null;
  for (let s = 1; s < 60 && !lista; s++) {
    const j = { semente: s, reputacao: {} };
    const l = variacoesDoMundo(j, dados, local, mapa, 3).lista.find((d) => d.tipo === 'residentes');
    if (l) lista = l;
  }
  assert.ok(lista, 'algum sorteio com residentes');
  jogo.variacoes[Object.keys(jogo.variacoes)[0]] = [lista];
  const res = residentesDoMundo(jogo, dados, local);
  assert.ok(res.length);
  assert.ok(res.every((p) => !mundoEhDaObra(dados, local.mundo, p.obra)));
  const ctx = contextoDoJogo(jogo, dados);
  const c = candidatosDoBanco({}, ctx, { dr: local.dr });
  assert.ok(c.some((p) => res.some((r) => r.nome === p.nome)));
  // Cena que pede um grupo do mundo não recebe ninguém de fora.
  assert.ok(!candidatosDoBanco({ obra: local.mundo }, ctx, { dr: local.dr }).some((p) => res.some((r) => r.nome === p.nome)));
});

test('World Variance: preço dos serviços muda com a diferença de preços', async () => {
  const jogo = await partidaDe('alvin');
  const local = localAtual(jogo.build);
  jogo.variacoes = { [Object.keys(jogo.variacoes)[0]]: [{ tipo: 'precos', fator: 1.25, texto: 'x' }] };
  assert.equal(fatorDePrecoDoMundo(jogo, local), 1.25);
});

test('Dimensional Resonance: So Far Away não abre nada; Closer deixa voltar; Brave New Worlds abre portais em lugar remoto', async () => {
  const jogo = await partidaDe('alvin');
  assert.equal(sortearRessonancia(jogo, 'distante', { tags: ['floresta'] }), null);
  assert.equal(sortearRessonancia(jogo, 'portais', { tags: ['seguro'] }), null);
  let abriu = 0;
  for (let i = 0; i < 400; i++) if (sortearRessonancia(jogo, 'portais', { tags: ['floresta'] })) abriu++;
  assert.ok(abriu > 3 && abriu < 40, String(abriu));
  jogo.build.intensity.push('intensity/closer-than-they-appear');
  assert.ok(efeitosDoGrupo(jogo, dados).viagem.includes('voltar'));
});
