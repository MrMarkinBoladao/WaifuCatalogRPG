import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, textoDaBuild } from './ajuda.mjs';
import { validar } from '../ferramentas/validar.mjs';
import { simularPartida } from '../ferramentas/simular.mjs';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { raiz } from '../ferramentas/dados.mjs';

test('o conteúdo passa no validador', () => {
  const { erros } = validar(dados);
  assert.deepEqual(erros, []);
});

test('o validador pega erros comuns', () => {
  const copia = { ...dados, jogo: { ...dados.jogo, situacoes: dados.jogo.situacoes.concat([{
    id: 'teste/x', idLocal: 'x', arquivo: 'teste.json', titulo: 'X {inventado}', texto: ['{alvo}'],
    quando: { tem: 'talents/nao-existe', alvo: true },
    escolhas: [{ texto: 'a', quando: { dia: 1 }, teste: { tipo: 'magia', dificuldade: 'dr*' }, resultado: {} }],
  }]) } };
  const { erros } = validar(copia);
  const t = erros.join('\n');
  for (const trecho of ['marcador desconhecido', 'opção desconhecida', 'não serve no `quando`', 'tipo de teste desconhecido', 'Expressão inválida', 'toda escolha tem condição', 'não `resultado`']) {
    assert.ok(t.includes(trecho), 'faltou: ' + trecho);
  }
});

// Toda build de testes/builds/ joga sem erro (uma por mundo com situações próprias).
const BUILDS = readdirSync(join(raiz, 'testes', 'builds')).filter((f) => f.endsWith('.txt')).map((f) => f.replace(/\.txt$/, ''));
for (const nome of BUILDS) {
  test('simulador: 150 ações com ' + nome + ' sem erro', async () => {
    for (const semente of [1, 2]) {
      const { erros, jogo } = await simularPartida(textoDaBuild(nome), dados, { semente, acoes: 150 });
      assert.deepEqual(erros.map((e) => e.erro.split('\n')[0]), []);
      assert.ok(jogo.dia > 3);
    }
  });
}
