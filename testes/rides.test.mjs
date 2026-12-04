import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe } from './ajuda.mjs';
import { irPara, resumoDaBase, pedirRideNoApp, descansar } from '../fonte/jogo.js';
import { lancarCreditos } from '../fonte/escrita.js';
import { resumoDasRides, bonusDeFugaDaRide, estadoDasRides } from '../fonte/rides.js';
import { lugarAtual, mapaDoMundo } from '../fonte/mundo.js';
import { localAtual } from '../fonte/leitura.js';

async function comShipwright(extra = []) {
  const jogo = await partidaDe('alvin');
  lancarCreditos(jogo, 'teste', 2000);
  jogo.build.compras.push({ id: 'sanctuaries-e-strongholds/shipwright-access' }, ...extra);
  return jogo;
}

test('Shipwright: sem acesso, nada; com acesso, só até Grade 3, e chega em 12 horas', async () => {
  const sem = await partidaDe('alvin');
  assert.equal(resumoDasRides(sem, dados).acesso, false);
  assert.equal(pedirRideNoApp(sem, dados, 'moto').ok, false);
  const jogo = await comShipwright();
  jogo.rides.inicial = false; // a partida de teste já começou sem Shipwright
  const s = resumoDasRides(jogo, dados);
  assert.ok(s.modelos.every((m) => m.grade <= 3));
  assert.ok(pedirRideNoApp(jogo, dados, 'picape').ok);
  assert.equal(estadoDasRides(jogo).atual, null);
  assert.equal(pedirRideNoApp(jogo, dados, 'moto').ok, false); // um pedido por vez
  descansar(jogo, dados);
  assert.equal(estadoDasRides(jogo).atual.id, 'picape');
});

test('High-Level Access libera Grade 5 com espera longa; Personal Shipwright constrói na hora o seu tipo', async () => {
  const jogo = await comShipwright([{ id: 'sanctuaries-e-strongholds/high-level-access' }]);
  const g5 = resumoDasRides(jogo, dados).modelos.find((m) => m.grade === 5);
  assert.ok(g5 && g5.prazo >= 180 * 3);
  const j2 = await comShipwright([{ id: 'sanctuaries-e-strongholds/lifes-a-beach' }, { id: 'sanctuaries-e-strongholds/personal-shipwright', escolha: ['Garage'] }]);
  const r = pedirRideNoApp(j2, dados, 'blindado');
  assert.ok(r.ok, r.motivo);
  assert.equal(estadoDasRides(j2).atual.id, 'blindado');
});

test('Ride: ir a outro lugar não gasta período; fugir fica mais fácil', async () => {
  const jogo = await comShipwright([{ id: 'sanctuaries-e-strongholds/ring-forge' }]);
  assert.ok(pedirRideNoApp(jogo, dados, 'picape').ok);
  const mapa = mapaDoMundo(dados, localAtual(jogo.build));
  const atual = lugarAtual(jogo, dados);
  const outro = mapa.lugares.find((l) => l.id !== atual.id && !l.quando && !(l.tags || []).includes('subterraneo'));
  const antes = jogo.periodo;
  const msgs = irPara(jogo, dados, outro.id);
  assert.equal(jogo.periodo, antes);
  assert.ok(msgs[0].includes('Picape'), msgs[0]);
  assert.equal(bonusDeFugaDaRide(jogo, dados, outro), 8);
  assert.ok(resumoDaBase(jogo, dados).rides.atual);
});

test('Partida nova com Shipwright Access: a primeira Ride chega na hora', async () => {
  const jogo = await comShipwright();
  jogo.rides.inicial = true;
  pedirRideNoApp(jogo, dados, 'vtol');
  assert.equal(estadoDasRides(jogo).atual.id, 'vtol');
});
