import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { montarPagina, montarScript } from '../ferramentas/montar.mjs';

test('a página monta, sem nome repetido entre módulos, e o script compila', () => {
  const script = montarScript();
  assert.doesNotThrow(() => new vm.Script(script));
  const html = montarPagina();
  assert.ok(html.startsWith('<!DOCTYPE html>'));
  assert.ok(!html.includes('/*DADOS*/') && !html.includes('/*SCRIPT*/') && !html.includes('/*ESTILO*/'));
  assert.ok(html.includes('window.DADOS'));
});

test('todo módulo de fonte/ entra na página (senão a página quebra só no navegador)', async () => {
  const { readdirSync } = await import('node:fs');
  const { MODULOS } = await import('../ferramentas/montar.mjs');
  const faltam = readdirSync(new URL('../fonte/', import.meta.url)).filter((f) => f.endsWith('.js') && !MODULOS.includes('fonte/' + f));
  assert.deepEqual(faltam, []);
});
