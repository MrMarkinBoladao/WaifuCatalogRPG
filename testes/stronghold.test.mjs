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

test('Bastion (5 DP, uma semana): a noite lá cura como em casa; Tunnel (5 DP) vai e volta sem gastar período', async () => {
  const { erguerBastionAqui, abrirTunelDoStronghold, atravessarTunel } = await import('../fonte/jogo.js');
  const { bastioesProntos } = await import('../fonte/stronghold.js');
  const { lugarAtual } = await import('../fonte/mundo.js');
  const jogo = await comStronghold();
  dedicarAoStronghold(jogo, dados, membro(jogo, 'Lucy Heartfilia').chave, true); // 50 DP
  descansar(jogo, dados);
  irPara(jogo, dados, 'magnolia');
  assert.ok(erguerBastionAqui(jogo, dados).ok);
  assert.ok(!erguerBastionAqui(jogo, dados).ok, 'um Bastion por lugar');
  assert.equal(devotionPoints(jogo, dados).usado, 5);
  assert.equal(bastioesProntos(jogo).length, 0);
  for (let i = 0; i < 7; i++) descansar(jogo, dados);
  assert.equal(bastioesProntos(jogo).length, 1);
  assert.ok(resumoDaBase(jogo, dados).bastiaoAqui);
  assert.ok(abrirTunelDoStronghold(jogo, dados, 0).ok);
  assert.equal(devotionPoints(jogo, dados).usado, 10);
  const periodo = jogo.periodo;
  atravessarTunel(jogo, dados, 0);
  assert.ok(lugarAtual(jogo, dados).casa);
  atravessarTunel(jogo, dados, 0);
  assert.equal(lugarAtual(jogo, dados).id, 'magnolia');
  assert.equal(jogo.periodo, periodo, 'o Tunnel não gasta período');
  // Sem Devotion, o Tunnel fecha e o Bastion desaba.
  dedicarAoStronghold(jogo, dados, membro(jogo, 'Lucy Heartfilia').chave, false);
  assert.equal(bastioesProntos(jogo).length, 0);
});

test('Stronghold Themes: o tema pesa nos invasores (imune quem é do elemento, dobro no oposto) e mexe na noite', async () => {
  const { aplicarLeisDaCasa, efeitoDaNoiteEmCasa } = await import('../fonte/casa.js');
  const { atributosDoTier } = await import('../fonte/regras.js');
  const jogo = await comStronghold();
  jogo.build.compras.push({ id: 'sanctuaries-e-strongholds/stronghold-themes', escolha: ['Volcanic (Fire)'] });
  dedicarAoStronghold(jogo, dados, membro(jogo, 'Erza Scarlet').chave, true); // 100 DP: perigo de 20%
  descansar(jogo, dados);
  const t = atributosDoTier(5);
  const ini = [{ nome: 'Fogo', elementos: ['volcanic'], atributos: { ...t } }, { nome: 'Gelo', elementos: ['boreal'], atributos: { ...t } }, { nome: 'Gente', atributos: { ...t } }];
  const linhas = aplicarLeisDaCasa(jogo, dados, ini);
  assert.ok(linhas.some((l) => /tema do Stronghold/.test(l)));
  assert.equal(ini[0].atributos.pvMax, t.pvMax);
  assert.equal(ini[2].atributos.pvMax, Math.round(t.pvMax * 0.8));
  assert.equal(ini[1].atributos.pvMax, Math.round(t.pvMax * 0.6));
  assert.equal(efeitoDaNoiteEmCasa(jogo, dados).cura, 10);
});

test('Dungeon Core dobra o DP; Commerce Room rende toda semana', async () => {
  const jogo = await comStronghold();
  jogo.build.compras.push({ id: 'sanctuaries-e-strongholds/dungeon-core' }, { id: 'sanctuaries-e-strongholds/commerce-room-hotel-california' });
  dedicarAoStronghold(jogo, dados, membro(jogo, 'Lucy Heartfilia').chave, true);
  descansar(jogo, dados);
  assert.equal(devotionPoints(jogo, dados).total, 100);
  const antes = jogo.build.ajustes.length;
  while (jogo.dia % 7 !== 0) descansar(jogo, dados);
  assert.ok(jogo.build.ajustes.slice(antes).some((a) => /Commerce Room/.test(a.descricao)));
});
