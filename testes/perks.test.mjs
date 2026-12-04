import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe } from './ajuda.mjs';
import { trocarPoder, treinar, fazerMetaShift, abrirParaleloNovo, viajarPeloPortal, resumoDaBase } from '../fonte/jogo.js';
import { lancarCreditos, registrarMundo, registrarCaptura } from '../fonte/escrita.js';
import { membrosDaPartida } from '../fonte/grupo.js';
import { estadoDoPotencial, TREINOS_DO_POTENCIAL, membrosBifurcados } from '../fonte/perks.js';
import { localAtual } from '../fonte/leitura.js';
import { chaveDoMundo } from '../fonte/mundo.js';

const membro = (jogo, nome) => membrosDaPartida(jogo, dados).find((m) => m.nome === nome);

test('Power Swap: o membro passa a lutar no tier novo, e o motor cobra a diferença', async () => {
  const jogo = await partidaDe('alvin');
  lancarCreditos(jogo, 'teste', 500);
  const yui = membro(jogo, 'Yui');
  const r = trocarPoder(jogo, dados, yui.chave, 5);
  assert.ok(r.ok, r.motivo);
  assert.ok(r.custo > 0);
  assert.equal(membro(jogo, 'Yui').tierNum >= 5, true);
  assert.ok(jogo.build.compras.some((c) => c.id === 'outros-perks/power-swap' && c.swap.para === 5));
  assert.equal(trocarPoder(jogo, dados, yui.chave, 5).ok, false, 'mesmo tier');
});

test('Added Potential: 5 treinos despertam a habilidade (+5% de ataque no contractor)', async () => {
  const jogo = await partidaDe('alvin');
  jogo.build.compras.push({ id: 'outros-perks/added-potential', escolha: ['Magia de Fiore'] });
  assert.equal(estadoDoPotencial(jogo, dados).compradas, 1);
  for (let i = 0; i < TREINOS_DO_POTENCIAL; i++) {
    treinar(jogo, dados);
    jogo.cena = null;
  }
  assert.equal(estadoDoPotencial(jogo, dados).despertas, 1);
  const c = membrosDaPartida(jogo, dados).find((m) => m.ehContractor);
  assert.ok((c.fontes || []).some((f) => /Added Potential/.test(f)), JSON.stringify(c.fontes));
});

test('Meta Shift: desfaz a pior diferença do cânone, uma vez por semana', async () => {
  const jogo = await partidaDe('alvin');
  jogo.build.compras.push({ id: 'outros-perks/meta-shift' });
  const k = chaveDoMundo(localAtual(jogo.build));
  jogo.variacoes = { [k]: [{ tipo: 'precos', fator: 1.5, texto: 'Tudo custa mais caro.' }, { tipo: 'inimigos', fator: 0.9, texto: 'Inimigos mais fracos.' }] };
  const r = fazerMetaShift(jogo, dados);
  assert.ok(r.ok);
  assert.deepEqual(jogo.variacoes[k].map((d) => d.tipo), ['inimigos']);
  assert.equal(fazerMetaShift(jogo, dados).ok, false);
  assert.ok(!resumoDaBase(jogo, dados).metaShift.pode);
});

test('Blank Slate: o portal leva a um paralelo intocado de um mundo visitado', async () => {
  const jogo = await partidaDe('alvin');
  jogo.build.compras.push({ id: 'outros-perks/blank-slate' });
  const inicio = localAtual(jogo.build);
  const kIni = chaveDoMundo(inicio);
  jogo.flags[kIni] = { historia: 3 };
  registrarMundo(jogo, { mundo: 'Konosuba', condicao: '', dr: 4 });
  const p = abrirParaleloNovo(jogo, dados);
  const i = p.opcoes.findIndex((o) => chaveDoMundo(o) === kIni);
  assert.ok(i >= 0 && p.opcoes[i].paralelo);
  viajarPeloPortal(jogo, dados, i);
  assert.ok(!jogo.flags[kIni] || !jogo.flags[kIni].historia, 'a história recomeça');
  assert.equal(jogo.paralelos[kIni], 1);
});

test('Target Tracker mostra onde os conhecidos com rotina estão; Bifurcation só para quem tem forma alternativa', async () => {
  const jogo = await partidaDe('alvin');
  jogo.build.compras.push({ id: 'outros-perks/mapper' }, { id: 'outros-perks/target-tracker' });
  jogo.relacoes['erza scarlet|fairy tail'] = { nome: 'Erza Scarlet', obra: 'Fairy Tail', tier: 7, afinidade: 0, encontros: 1, ultimoDia: 1, capturada: false };
  const r = resumoDaBase(jogo, dados).rastreio;
  assert.ok(r && r.some((x) => x.nome === 'Erza Scarlet'));
  jogo.build.compras.push({ id: 'outros-perks/bifurcation' });
  registrarCaptura(jogo, dados, { nome: 'Erza Scarlet', obra: 'Fairy Tail', tier: 7 });
  const ms = membrosDaPartida(jogo, dados);
  const bif = membrosBifurcados(jogo, dados, ms);
  for (const k of bif) assert.ok(ms.find((m) => m.chave === k).tags.some((t) => ['dg', 'pl'].includes(t)));
});

test('Help Desk Hotline: de graça, sugere o próximo passo da história e avisa de lugar escondido', async () => {
  const { ligarParaOSuporte } = await import('../fonte/jogo.js');
  const jogo = await partidaDe('alvin');
  const r = ligarParaOSuporte(jogo, dados);
  assert.ok(r.ok && r.mensagens.length >= 2);
  assert.ok(r.mensagens.some((m) => /história|lugar/.test(m)), r.mensagens.join(' | '));
  assert.equal(jogo.periodo || 0, 0, 'ligar não gasta período');
});

test('clientes da Company: com alguém vendido, às vezes aparece um clone com as tatuagens da Company', async () => {
  const { descansar, venderMembro } = await import('../fonte/jogo.js');
  const jogo = await partidaDe('alvin');
  registrarCaptura(jogo, dados, { nome: 'Lucy Heartfilia', obra: 'Fairy Tail', tier: 6 });
  venderMembro(jogo, dados, membro(jogo, 'Lucy Heartfilia').chave);
  let viu = false;
  for (let i = 0; i < 400 && !viu; i++) viu = descansar(jogo, dados).some((m) => /clone de Lucy/.test(m));
  assert.ok(viu);
});

test('IMG: a troca vai para os ajustes da build; o motor do Builder converte a 1000 créditos', async () => {
  const { trocarImgPorCreditos } = await import('../fonte/jogo.js');
  const { resultadoDaBuild } = await import('../fonte/leitura.js');
  const jogo = await partidaDe('alvin');
  assert.equal(trocarImgPorCreditos(jogo, dados, 1).ok, false, 'sem IMG');
  jogo.build.ajustes.push({ descricao: 'IMG de teste', valor: 0, img: 2 });
  const antes = resultadoDaBuild(jogo, dados).conferencia;
  assert.equal(antes.img.saldo, 2);
  assert.ok(trocarImgPorCreditos(jogo, dados, 2).ok);
  const depois = resultadoDaBuild(jogo, dados);
  assert.equal(depois.conferencia.img.saldo, 0);
  assert.equal(depois.conferencia.saldoFinal, antes.saldoFinal + 2000);
  assert.ok(!depois.avisos.some((a) => a.etiqueta === 'ERRO' && /IMG/.test(a.texto)));
  assert.equal(resumoDaBase(jogo, dados).img, 0);
});
