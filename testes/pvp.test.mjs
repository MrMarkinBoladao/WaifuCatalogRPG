import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe } from './ajuda.mjs';
import { irAoClube, desafiarContractor, invadirMundo, atenderChamado, recusarChamado, resumoDoPvp, combateAutomatico, continuar, descansar } from '../fonte/jogo.js';
import { lancarCreditos } from '../fonte/escrita.js';
import { gerarContractor, dentroDaMargem, estadoDoPvp, CHAMADOS_PARA_GOLD } from '../fonte/pvp.js';

async function comOrbes(orbes) {
  const jogo = await partidaDe('alvin');
  lancarCreditos(jogo, 'teste', 1000);
  for (const o of orbes) jogo.build.compras.push({ id: 'servicos-e-missoes/' + o + '-eye-orb' });
  return jogo;
}

test('contractor gerado: séquito do banco com valor perto do alvo', async () => {
  const jogo = await partidaDe('alvin');
  let dentro = 0;
  for (let i = 0; i < 20; i++) {
    const r = gerarContractor(jogo, dados, 100);
    assert.ok(r.sequito.length >= 1 && r.nome);
    if (dentroDaMargem(r.valor, 100)) dentro++;
  }
  assert.ok(dentro >= 10, String(dentro));
});

test('Green Eye Orb: o clube apresenta alguém (uma vez por dia); Blue Eye Orb duela com ele', async () => {
  const sem = await partidaDe('alvin');
  assert.equal(resumoDoPvp(sem, dados).algum, false);
  assert.throws(() => irAoClube(sem, dados));
  const jogo = await comOrbes(['green', 'blue']);
  const cena = irAoClube(jogo, dados);
  assert.equal(cena.titulo, 'O clube da Company');
  continuar(jogo, dados);
  jogo.cena = null;
  assert.throws(() => irAoClube(jogo, dados), /já foi ao clube/);
  const [rival] = resumoDoPvp(jogo, dados).conhecidos;
  assert.ok(rival);
  const luta = desafiarContractor(jogo, dados, rival.id);
  assert.ok(luta.tipo === 'combate' || luta.fimDoCombate);
  if (luta.tipo === 'combate') assert.equal(luta.combate.letal, false);
});

test('Red Eye Orb: invasão de verdade, uma por semana, e abre a janela de contra-invasão', async () => {
  const jogo = await comOrbes(['red']);
  const luta = invadirMundo(jogo, dados);
  if (luta.tipo === 'combate') {
    assert.equal(luta.combate.letal, true);
    combateAutomatico(jogo, dados);
  }
  jogo.cena = null;
  assert.throws(() => invadirMundo(jogo, dados), /7 dias/);
  assert.equal(estadoDoPvp(jogo).contraAte, jogo.dia + 7);
});

test('White Eye Orb: chamados aparecem; Gold não pode recusar', async () => {
  const jogo = await comOrbes(['white']);
  for (let i = 0; i < 40 && !estadoDoPvp(jogo).chamado; i++) descansar(jogo, dados);
  assert.ok(estadoDoPvp(jogo).chamado, 'algum chamado em 40 dias');
  assert.ok(recusarChamado(jogo));
  const pvp = estadoDoPvp(jogo);
  pvp.chamados = CHAMADOS_PARA_GOLD;
  pvp.vitoriasEmChamados = CHAMADOS_PARA_GOLD;
  pvp.chamado = { dia: jogo.dia, quem: 'X', invasor: gerarContractor(jogo, dados, 50) };
  assert.throws(() => recusarChamado(jogo), /Gold/);
  const luta = atenderChamado(jogo, dados);
  assert.ok(luta);
  assert.equal(estadoDoPvp(jogo).chamados, CHAMADOS_PARA_GOLD + 1);
});
