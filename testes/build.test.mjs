import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, textoDaBuild } from './ajuda.mjs';
import { lerBuild } from '../fonte/jogo.js';
import { lerBuildCurta, pareceBuildCurta } from '../fonte/build-curta.js';
import { calcular } from '../vendor/builder/fonte/motor.js';
import { importarEConferir, exportarTexto } from '../vendor/builder/fonte/texto.js';
import { codigoDaBuild } from '../vendor/builder/fonte/saves.js';
import { gerarBuildColar } from '../vendor/builder/fonte/build-colar.js';

test('texto curto: a build do Alvin fecha com o saldo do texto', () => {
  const t = textoDaBuild('alvin');
  assert.ok(pareceBuildCurta(t));
  const { estado, avisos } = lerBuildCurta(t, dados);
  assert.deepEqual(avisos.filter((a) => a.etiqueta !== 'INFO'), []);
  assert.equal(estado.contractor, 'Alvin');
  assert.equal(estado.mundo, 'Fairy Tail');
  assert.equal(estado.condicao, 'Canon Start (X777 to Tenrou Arc)');
  assert.equal(estado.dr, 5);
  assert.deepEqual(estado.origem, { id: 'origens/possess', escolha: 'Kirigaya Kazuto/Kirito, tier 6' });
  const stress = estado.compras.find((c) => c.id === 'defenses/stress-defense');
  assert.equal(stress.quantidade, 2);
  assert.deepEqual(stress.rebates, ['contractor']);
  assert.deepEqual(estado.companions[0], { nome: 'Yui', obra: 'Sword Art Online', tier: 2, entrada: 'compra', papel: 'follower', estado: 'no séquito' });
  const r = calcular(estado, dados);
  assert.equal(r.conferencia.budgetInicial, 85);
  assert.equal(r.conferencia.saldoFinal, 0);
  assert.equal(r.resumo.intensity, 5);
});

test('texto curto: a build da Argento fecha com o saldo do texto', () => {
  const { estado, avisos } = lerBuildCurta(textoDaBuild('argento-vampir'), dados);
  assert.deepEqual(avisos.filter((a) => a.etiqueta !== 'INFO'), []);
  const r = calcular(estado, dados);
  assert.equal(r.conferencia.budgetInicial, 225);
  assert.equal(r.conferencia.saldoFinal, 0);
  assert.equal(estado.companions[0].nome, 'Kuzuha');
});

test('texto curto: ida e volta pelo gerador do Builder', () => {
  const { estado } = importarEConferir(textoDaBuild('exemplo-media'), dados);
  const curta = gerarBuildColar(calcular(estado, dados));
  const volta = lerBuildCurta(curta, dados);
  assert.deepEqual(volta.avisos.filter((a) => a.etiqueta === 'AVISO'), []);
  assert.equal(calcular(volta.estado, dados).conferencia.saldoFinal, calcular(estado, dados).conferencia.saldoFinal);
  assert.equal(exportarTexto(volta.estado, dados).split('## Conferência')[1], exportarTexto(estado, dados).split('## Conferência')[1]);
});

test('lerBuild aceita wcb/1, texto curto e código WCB1', async () => {
  const wcb = await lerBuild(textoDaBuild('exemplo-media'), dados);
  assert.equal(wcb.origem, 'texto do Builder');
  const curta = await lerBuild(textoDaBuild('alvin'), dados);
  assert.equal(curta.origem, 'texto curto do Builder');
  const codigo = await codigoDaBuild(wcb.estado);
  const doCodigo = await lerBuild(codigo, dados);
  assert.equal(doCodigo.origem, 'código da build');
  assert.equal(calcular(doCodigo.estado, dados).conferencia.saldoFinal, calcular(wcb.estado, dados).conferencia.saldoFinal);
  await assert.rejects(() => lerBuild('qualquer coisa', dados), /Não reconheci/);
});
