import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe } from './ajuda.mjs';
import { irPara, conversarCom, perfilDaCompanion, enciclopedia, conquistasDaPartida, descansar } from '../fonte/jogo.js';
import { membrosDaPartida } from '../fonte/grupo.js';
import { conferirConquistas, placarDaPartida } from '../fonte/registro.js';

test('perfil: traços, interesses, laços e o histórico do que viveram juntos', async () => {
  const jogo = await partidaDe('naruto');
  const tenten = membrosDaPartida(jogo, dados).find((m) => m.nome === 'Tenten');
  conversarCom(jogo, dados, tenten.chave);
  const p = perfilDaCompanion(jogo, dados, tenten.chave);
  assert.deepEqual(p.tracos, ['competitiva', 'alegre']);
  assert.deepEqual(p.interesses, ['treino', 'compras']);
  assert.equal(p.lacos.length, 2);
  assert.match(p.ficha[0].texto, /Conversaram/);
  assert.equal(perfilDaCompanion(jogo, dados, 'ninguem'), null);
});

test('enciclopédia: lugares visitados com descrição, os outros só pelo nome', async () => {
  const jogo = await partidaDe('alvin');
  let [w] = enciclopedia(jogo, dados);
  assert.equal(w.atual, true);
  assert.equal(w.lugares.filter((l) => l.visto).length, 1);
  irPara(jogo, dados, 'guilda');
  [w] = enciclopedia(jogo, dados);
  const guilda = w.lugares.find((l) => l.visto && l.nome && l.descricao && !/Magnolia/.test(l.nome));
  assert.ok(guilda);
  assert.ok(w.lugares.some((l) => !l.visto && l.descricao === ''));
  assert.ok(w.faccoes.length >= 3);
  assert.ok(w.historias.some((h) => h.emAndamento || !h.concluida));
});

test('conquistas: vêm uma vez, com o dia, e entram no diário', async () => {
  const jogo = await partidaDe('alvin');
  assert.equal(conquistasDaPartida(jogo, dados).filter((c) => c.dia != null).length, 0);
  jogo.estatisticas.vitorias = 1;
  assert.deepEqual(conferirConquistas(jogo, dados), ['Conquista: Primeira vitória.']);
  assert.deepEqual(conferirConquistas(jogo, dados), []);
  jogo.estatisticas.vitorias = 25;
  descansar(jogo, dados);
  assert.ok(jogo.diario.some((e) => /Conquista: Veterano/.test(e.texto)));
  assert.equal(placarDaPartida(jogo, dados).mundos, 1);
});
