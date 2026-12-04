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
