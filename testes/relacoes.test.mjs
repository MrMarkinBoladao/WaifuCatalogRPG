import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe } from './ajuda.mjs';
import { venderMembro, conversarCom, definirRomance, alternarAtivo, descansar, lerPartida } from '../fonte/jogo.js';
import { relacaoDoMembro, depoisDaVitoria, lacoEntre, recusaLutar, podeTerRomance, resumoDasRelacoes } from '../fonte/relacoes.js';
import { registrarCaptura } from '../fonte/escrita.js';
import { membrosDaPartida, estadoDoMembro, marcarAtivo } from '../fonte/grupo.js';
import { relacaoCom } from '../fonte/situacoes.js';
import { chaveDaPessoa } from '../fonte/leitura.js';
import { VERSAO_DO_FORMATO } from '../fonte/regras.js';

const membro = (jogo, nome) => membrosDaPartida(jogo, dados).find((m) => m.nome === nome);

test('a binding dá lealdade e amizade; vitória dá respeito e aproxima quem lutou junto', async () => {
  const jogo = await partidaDe('alvin');
  const yui = membro(jogo, 'Yui');
  const r = relacaoDoMembro(jogo, dados, yui);
  assert.equal(r.lealdade, 100);
  assert.equal(r.amizade, 30);
  depoisDaVitoria(jogo, dados, [yui.chave, 'contractor']);
  assert.equal(relacaoDoMembro(jogo, dados, yui).respeito, 32);
});

test('venda: quem fica perde confiança, mais se era amiga da vendida', async () => {
  const jogo = await partidaDe('alvin');
  registrarCaptura(jogo, dados, { nome: 'Lucy Heartfilia', obra: 'Fairy Tail', tier: 6 });
  const yui = membro(jogo, 'Yui');
  const lucy = membro(jogo, 'Lucy Heartfilia');
  lacoEntre(jogo, yui, lucy).amizade = 50;
  const antes = relacaoDoMembro(jogo, dados, yui).confianca;
  const r = venderMembro(jogo, dados, lucy.chave);
  assert.ok(r.ok);
  assert.ok(r.reacoes.some((m) => /Yui não fala/.test(m)), r.reacoes.join(' | '));
  assert.equal(relacaoDoMembro(jogo, dados, membro(jogo, 'Yui')).confianca, antes - 10);
});

test('ausência: uma semana na reserva e a pessoa sente falta', async () => {
  const jogo = await partidaDe('alvin');
  const yui = membro(jogo, 'Yui');
  marcarAtivo(jogo, dados, yui.chave, false);
  let msgs = [];
  for (let i = 0; i < 8; i++) msgs = msgs.concat(descansar(jogo, dados));
  assert.ok(msgs.some((m) => /Yui está há uma semana na reserva/.test(m)), msgs.join(' | '));
  assert.ok(relacaoDoMembro(jogo, dados, membro(jogo, 'Yui')).amizade < 30);
});

test('No Loyalty: quem entra começa com a afinidade, recusa lutar até confiar, e conversar ajuda', async () => {
  const jogo = await partidaDe('alvin');
  jogo.build.intensity.push('intensity/no-loyalty');
  const k = chaveDaPessoa('Erza Scarlet', 'Fairy Tail');
  relacaoCom(jogo, { chave: k, nome: 'Erza Scarlet', obra: 'Fairy Tail', tier: 7 }).afinidade = 30;
  registrarCaptura(jogo, dados, { nome: 'Erza Scarlet', obra: 'Fairy Tail', tier: 7 });
  const erza = membro(jogo, 'Erza Scarlet');
  assert.equal(relacaoDoMembro(jogo, dados, erza).lealdade, 30);
  assert.ok(recusaLutar(jogo, dados, erza));
  marcarAtivo(jogo, dados, erza.chave, false);
  assert.equal(alternarAtivo(jogo, dados, erza.chave), false);
  for (let i = 0; i < 4; i++) {
    assert.ok(conversarCom(jogo, dados, erza.chave).ok);
    assert.ok(!conversarCom(jogo, dados, erza.chave).ok); // uma vez por dia
    descansar(jogo, dados);
  }
  assert.ok(!recusaLutar(jogo, dados, membro(jogo, 'Erza Scarlet')));
});

test('romance: desligado por padrão, e mesmo ligado só com quem está na lista de elegíveis', async () => {
  const jogo = await partidaDe('alvin');
  registrarCaptura(jogo, dados, { nome: 'Erza Scarlet', obra: 'Fairy Tail', tier: 7 });
  const erza = membro(jogo, 'Erza Scarlet');
  assert.equal(podeTerRomance(jogo, dados, erza), false);
  definirRomance(jogo, true);
  const semLista = { ...dados, jogo: { ...dados.jogo, elegibilidade: { pessoas: [] } } };
  assert.equal(podeTerRomance(jogo, semLista, erza), false); // fora da lista, nada
  const comLista = { ...dados, jogo: { ...dados.jogo, elegibilidade: { pessoas: [{ nome: 'Erza Scarlet', obra: 'Fairy Tail' }] } } };
  assert.equal(podeTerRomance(jogo, comLista, erza), true);
  relacaoDoMembro(jogo, comLista, erza).amizade = 60;
  conversarCom(jogo, comLista, erza.chave);
  assert.equal(relacaoDoMembro(jogo, comLista, erza).romance, 2);
  assert.equal(resumoDasRelacoes(jogo, comLista).romance, true);
});

test('partida do formato 6 abre no 7 com relações', async () => {
  const jogo = await partidaDe('alvin');
  const antiga = JSON.parse(JSON.stringify(jogo));
  antiga.versaoDoFormato = 6;
  delete antiga.lacos;
  delete antiga.opcoes;
  const nova = lerPartida(JSON.stringify(antiga));
  assert.equal(nova.versaoDoFormato, VERSAO_DO_FORMATO);
  assert.equal(nova.opcoes.romance, false);
});
