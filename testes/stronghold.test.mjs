import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe } from './ajuda.mjs';
import {
  dedicarAoStronghold, comandanteDoStronghold, construirNoStronghold, atravessarGateway, descansar, irPara, treinar, venderMembro,
  lerPartida, resumoDaBase,
} from '../fonte/jogo.js';
import { devotionPoints } from '../fonte/stronghold.js';
import { registrarCaptura } from '../fonte/escrita.js';
import { membrosDaPartida, estadoDoMembro } from '../fonte/grupo.js';
import { curaDaNoiteEmCasa } from '../fonte/casa.js';
import { contextoDoJogo, quemTenta } from '../fonte/situacoes.js';
import { VERSAO_DO_FORMATO } from '../fonte/regras.js';

const membro = (jogo, nome) => membrosDaPartida(jogo, dados).find((m) => m.nome === nome);

async function comStronghold() {
  const jogo = await partidaDe('alvin');
  for (const id of ['pocket-space', 'pocket-apartment', 'pocket-apartment', 'sweet-home', 'stronghold']) jogo.build.compras.push({ id: 'sanctuaries-e-strongholds/' + id });
  registrarCaptura(jogo, dados, { nome: 'Erza Scarlet', obra: 'Fairy Tail', tier: 7 });
  registrarCaptura(jogo, dados, { nome: 'Lucy Heartfilia', obra: 'Fairy Tail', tier: 6 });
  return jogo;
}

test('Devotion: quem se dedica fica na Citadel, fora das lutas, e dá o preço do tier em DP no dia seguinte', async () => {
  const jogo = await comStronghold();
  const erza = membro(jogo, 'Erza Scarlet');
  assert.ok(dedicarAoStronghold(jogo, dados, erza.chave, true).ok);
  assert.ok(!membro(jogo, 'Erza Scarlet').ativo && membro(jogo, 'Erza Scarlet').dedicado);
  assert.equal(devotionPoints(jogo, dados).total, 0); // ainda não vale
  descansar(jogo, dados);
  assert.equal(devotionPoints(jogo, dados).total, 100); // tier 7
});

test('Layers viram cômodos (10 DP); Gateway (5 DP) fica pronto em uma semana e abre três mundos', async () => {
  const jogo = await comStronghold();
  dedicarAoStronghold(jogo, dados, membro(jogo, 'Lucy Heartfilia').chave, true); // tier 6: 50 DP
  descansar(jogo, dados);
  assert.ok(construirNoStronghold(jogo, dados, 'enfermaria').ok);
  assert.ok(construirNoStronghold(jogo, dados, 'treino').ok);
  assert.ok(construirNoStronghold(jogo, dados, 'biblioteca').ok);
  assert.ok(construirNoStronghold(jogo, dados, 'oficina').ok);
  assert.ok(construirNoStronghold(jogo, dados, 'gateway').ok);
  assert.ok(!construirNoStronghold(jogo, dados, 'treino').ok); // 45 de 50 usados
  assert.equal(curaDaNoiteEmCasa(jogo, dados, 30), 60);
  irPara(jogo, dados, 'casa');
  const x0 = estadoDoMembro(jogo, 'contractor').xp || 0;
  treinar(jogo, dados);
  const ganho = (estadoDoMembro(jogo, 'contractor').xp || 0) - x0;
  assert.equal(ganho, 3 * (5 + 5)); // DR 5, salão de treino
  assert.throws(() => atravessarGateway(jogo, dados), /Gateway pronto/);
  jogo.dia += 7;
  jogo.periodo = 0;
  assert.ok(resumoDaBase(jogo, dados).gatewayPronto);
  const p = atravessarGateway(jogo, dados);
  assert.equal(p.opcoes.filter((o) => !o.visitado).length, 3);
});

test('sem quem sustente, o que passou do fundo desaba; o Commander multiplica o DP', async () => {
  const jogo = await comStronghold();
  jogo.build.compras.push({ id: 'sanctuaries-e-strongholds/stronghold-commander' });
  const lucy = membro(jogo, 'Lucy Heartfilia');
  dedicarAoStronghold(jogo, dados, lucy.chave, true);
  descansar(jogo, dados);
  assert.ok(comandanteDoStronghold(jogo, dados, lucy.chave).ok);
  assert.equal(devotionPoints(jogo, dados).total, 50 * 3 * 2); // triplica, e x2 pelo tier 6
  for (let i = 0; i < 3; i++) construirNoStronghold(jogo, dados, 'treino');
  const r = venderMembro(jogo, dados, lucy.chave);
  assert.ok(r.ok);
  const msgs = descansar(jogo, dados);
  assert.ok(msgs.some((m) => /desaba/.test(m)), msgs.join(' | '));
  assert.equal(resumoDaBase(jogo, dados).stronghold.camadas.length, 0);
});

test('biblioteca e oficina somam nos testes', async () => {
  const jogo = await comStronghold();
  dedicarAoStronghold(jogo, dados, membro(jogo, 'Erza Scarlet').chave, true);
  descansar(jogo, dados);
  const antes = quemTenta(contextoDoJogo(jogo, dados), 'tecnico').valor;
  construirNoStronghold(jogo, dados, 'oficina');
  assert.equal(quemTenta(contextoDoJogo(jogo, dados), 'tecnico').valor, antes + 1);
});

test('partida do formato 7 abre no 8 com o Stronghold', async () => {
  const jogo = await partidaDe('alvin');
  const antiga = JSON.parse(JSON.stringify(jogo));
  antiga.versaoDoFormato = 7;
  delete antiga.stronghold;
  const nova = lerPartida(JSON.stringify(antiga));
  assert.equal(nova.versaoDoFormato, VERSAO_DO_FORMATO);
  assert.deepEqual(nova.stronghold.camadas, []);
});
