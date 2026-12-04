import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe } from './ajuda.mjs';
import { aceitarOferta, renovarMissoes, recusarItemDaMissao, treinar } from '../fonte/jogo.js';
import { atualizarOfertas, receberMissao, registrarEvento, condicoesNoMundo, missoesAtivas } from '../fonte/missoes.js';
import { contextoDoJogo } from '../fonte/situacoes.js';
import { registrarCaptura } from '../fonte/escrita.js';
import { membrosDaPartida } from '../fonte/grupo.js';
import { avaliarCondicao } from '../fonte/condicoes.js';
import { calcular } from '../vendor/builder/fonte/motor.js';

const saldo = (jogo) => calcular(jogo.build, dados).conferencia.saldoFinal;

test('até 3 missões ao mesmo tempo; a lista se renova até 3 vezes por dia', async () => {
  const jogo = await partidaDe('alvin');
  const ctx = contextoDoJogo(jogo, dados);
  atualizarOfertas(ctx, 0, { forcar: true });
  assert.ok(jogo.ofertas.length > 3 && jogo.ofertas.length <= 9);
  for (let i = 0; i < 3; i++) assert.ok(aceitarOferta(jogo, jogo.ofertas[0].id).ok);
  const quarta = aceitarOferta(jogo, jogo.ofertas[0].id);
  assert.ok(!quarta.ok && /três missões/.test(quarta.motivo));
  assert.ok(!renovarMissoes(jogo, dados).ok); // sem vaga livre
  jogo.missoes[0].situacao = 'falhou';
  assert.equal(missoesAtivas(jogo).length, 2);
  for (let i = 0; i < 3; i++) assert.ok(renovarMissoes(jogo, dados).ok);
  assert.ok(!renovarMissoes(jogo, dados).ok);
});

test('Leave no trace: uma captura no mundo da missão derruba a missão', async () => {
  const jogo = await partidaDe('alvin');
  const m = receberMissao(contextoDoJogo(jogo, dados), 'treino-entre-contractors', 0);
  assert.ok(m.condicoes.includes('semRastro'));
  registrarCaptura(jogo, dados, { nome: 'Lucy Heartfilia', obra: 'Fairy Tail', tier: 6 });
  const evs = registrarEvento(jogo, { tipo: 'captura', tier: 6, obra: 'Fairy Tail', local: m.local });
  assert.ok(evs.some((e) => e.tipo === 'falha'));
  assert.equal(m.situacao, 'falhou');
});

test('Nerf: no mundo da missão, todo o séquito fica em tier 4', async () => {
  const jogo = await partidaDe('alvin');
  const m = receberMissao(contextoDoJogo(jogo, dados), 'limpeza-da-area', 0);
  m.condicoes = ['nerf'];
  assert.ok(condicoesNoMundo(jogo, m.local).has('nerf'));
  assert.ok(membrosDaPartida(jogo, dados).every((x) => x.tierNum <= 4));
});

test('Contractor Requests: treinar conta como objetivo', async () => {
  const jogo = await partidaDe('alvin');
  const m = receberMissao(contextoDoJogo(jogo, dados), 'treino-entre-contractors', 0);
  treinar(jogo, dados);
  treinar(jogo, dados);
  assert.equal(m.objetivos.find((o) => o.tipo === 'treinar').progresso, 2);
});

test('Retrievals com pessoa de recompensa: entra no séquito ao concluir; trocar por 80% tira e paga', async () => {
  const jogo = await partidaDe('alvin');
  const m = receberMissao(contextoDoJogo(jogo, dados), 'buscar-uma-pessoa', 0);
  assert.ok(m.item && m.item.tipo === 'companion', JSON.stringify(m.item));
  for (let i = 0; i < 4; i++) registrarEvento(jogo, { tipo: 'exploracao', local: m.local });
  registrarEvento(jogo, { tipo: 'vitoria', tierMax: 5, local: m.local });
  const fim = registrarEvento(jogo, { tipo: 'vitoria', tierMax: 5, local: m.local });
  assert.ok(fim.some((e) => e.tipo === 'missao'));
  assert.ok(membrosDaPartida(jogo, dados).some((x) => x.nome === m.item.nome));
  const antes = saldo(jogo);
  assert.ok(recusarItemDaMissao(jogo, dados, m.id).ok);
  assert.ok(saldo(jogo) > antes);
  assert.ok(!membrosDaPartida(jogo, dados).some((x) => x.nome === m.item.nome));
  assert.ok(!recusarItemDaMissao(jogo, dados, m.id).ok);
});

test('Diversions só aparece com história em aberto, e um capítulo concluído a cumpre', async () => {
  const jogo = await partidaDe('alvin');
  const ctx = contextoDoJogo(jogo, dados);
  assert.equal(avaliarCondicao({ campanhaEmAberto: true }, ctx), true);
  const m = receberMissao(ctx, 'empurrar-a-historia', 0);
  const evs = registrarEvento(jogo, { tipo: 'capitulo', local: m.local });
  assert.ok(evs.some((e) => e.tipo === 'missao'));
});
