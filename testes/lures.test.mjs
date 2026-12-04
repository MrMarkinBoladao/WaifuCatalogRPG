import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe } from './ajuda.mjs';
import { comprarNaLoja, conviverCom } from '../fonte/jogo.js';
import { lancarCreditos } from '../fonte/escrita.js';
import { contextoDoJogo, relacaoCom, iniciarSituacao, quemTenta } from '../fonte/situacoes.js';
import { chaveDaPessoa, acharNoBanco } from '../fonte/leitura.js';
import { alvoDoRegistro } from '../fonte/inimigos.js';
import { efeitosDoGrupo } from '../fonte/grupo.js';

function conhecer(jogo, nome, obra, tier) {
  return relacaoCom(jogo, { chave: chaveDaPessoa(nome, obra), nome, obra, tier });
}

test('Faerie Feast: cozinhar para um conhecido deste mundo dá afinidade, uma vez por dia, e gasta um período', async () => {
  const jogo = await partidaDe('alvin');
  lancarCreditos(jogo, 'teste', 200);
  const k = chaveDaPessoa('Cana Alberona', 'Fairy Tail');
  conhecer(jogo, 'Cana Alberona', 'Fairy Tail', 5);
  assert.ok(!conviverCom(jogo, dados, k, 'comer').ok); // sem a Lure
  assert.ok(comprarNaLoja(jogo, dados, 'lures/faerie-feast').ok);
  const r = conviverCom(jogo, dados, k, 'comer');
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal(jogo.relacoes[k].afinidade, 10);
  assert.equal(jogo.periodo, 1);
  assert.ok(!conviverCom(jogo, dados, k, 'comer').ok);
  // Gente de outro mundo, não.
  conhecer(jogo, 'Yoruichi Shihouin', 'Bleach', 7);
  assert.ok(!conviverCom(jogo, dados, chaveDaPessoa('Yoruichi Shihouin', 'Bleach'), 'comer').ok);
});

test('Bad Medicine e Don’t Stand So Close to Me: cuidar e ensinar; quem ensina ganha experiência', async () => {
  const jogo = await partidaDe('alvin');
  lancarCreditos(jogo, 'teste', 200);
  assert.ok(comprarNaLoja(jogo, dados, 'lures/bad-medicine').ok);
  assert.ok(comprarNaLoja(jogo, dados, 'lures/dont-stand-so-close-to-me').ok);
  const k = chaveDaPessoa('Cana Alberona', 'Fairy Tail');
  conhecer(jogo, 'Cana Alberona', 'Fairy Tail', 5);
  assert.ok(conviverCom(jogo, dados, k, 'cuidar').ok);
  const r = conviverCom(jogo, dados, k, 'ensinar');
  assert.ok(r.ok && r.mensagens.some((m) => /experiência|nível/i.test(m)), JSON.stringify(r.mensagens));
  assert.equal(jogo.relacoes[k].afinidade, 16);
});

test('Love Spot: o primeiro encontro já começa com afinidade; Alluring Whisper soma no social', async () => {
  const jogo = await partidaDe('alvin');
  lancarCreditos(jogo, 'teste', 300);
  const social0 = quemTenta(contextoDoJogo(jogo, dados), 'social').valor;
  assert.ok(comprarNaLoja(jogo, dados, 'lures/love-spot').ok);
  assert.equal(efeitosDoGrupo(jogo, dados).primeiroEncontro, 10);
  // Uma situação que herda o alvo (relacao) recebe a pessoa pronta.
  const sit = { ...dados.jogo.situacoes.find((s) => s.alvo && !s.encadeada && !s.capitulo), alvo: { relacao: 'qualquer' }, lugar: 'qualquer', quando: null };
  const b = acharNoBanco(dados, 'Cana Alberona', 'Fairy Tail');
  iniciarSituacao(contextoDoJogo(jogo, dados), sit, alvoDoRegistro(b));
  jogo.cena = null;
  const rel = jogo.relacoes[chaveDaPessoa('Cana Alberona', 'Fairy Tail')];
  assert.ok(rel && rel.afinidade >= 10, JSON.stringify(rel));
  assert.ok(comprarNaLoja(jogo, dados, 'lures/alluring-whisper').ok);
  assert.equal(quemTenta(contextoDoJogo(jogo, dados), 'social').valor, social0 + 2);
});
