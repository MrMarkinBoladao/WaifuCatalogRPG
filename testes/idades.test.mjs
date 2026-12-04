import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe } from './ajuda.mjs';
import { descansar, lerPartida } from '../fonte/jogo.js';
import { relacaoDoMembro, podeTerRomance, ligarRomance, mudarRelacao, perfilDoMembro } from '../fonte/relacoes.js';
import { estadoDaIdade, idadeNaEra, idadesDaObra, eraDaCondicao, anosDesde, conferirIdades, textoDaIdade } from '../fonte/idades.js';
import { registrarCaptura } from '../fonte/escrita.js';
import { membrosDaPartida } from '../fonte/grupo.js';
import { pessoaCombina } from '../fonte/condicoes.js';
import { diaDoAniversario } from '../fonte/reputacao.js';

const TEMARI = diaDoAniversario('08-23').indice; // dia do ano do aniversário de Temari

const membro = (jogo, nome) => membrosDaPartida(jogo, dados).find((m) => m.nome === nome);
const estado = (jogo, nome) => estadoDaIdade(jogo, dados, membro(jogo, nome));

// Leva a partida a um dia sem rodar o resto do jogo (só a conta de idade).
function irAoDia(jogo, dia) {
  jogo.dia = dia;
  return conferirIdades(jogo, dados, membrosDaPartida(jogo, dados));
}

function capturarEm(jogo, mundo, condicao, pessoa) {
  jogo.build.mundosVisitados.push({ mundo, condicao, dr: 5 });
  registrarCaptura(jogo, dados, pessoa);
  return membro(jogo, pessoa.nome);
}

test('idade numa época: a dada pela obra, a contada pelo nascimento ou pela época mais próxima', () => {
  const ft = idadesDaObra(dados, 'Fairy Tail');
  const lucy = ft.pessoas.find((p) => p.nome === 'Lucy Heartfilia');
  assert.equal(idadeNaEra(ft, lucy, 'x791'), 17); // congelada em Tenrou
  assert.equal(idadeNaEra(ft, lucy, 'x792'), 18);
  const db = idadesDaObra(dados, 'Dragonball series');
  const videl = db.pessoas.find((p) => p.nome === 'Videl');
  assert.equal(idadeNaEra(db, videl, 'classico'), null); // ainda não nasceu
  assert.equal(idadeNaEra(db, videl, 'cell'), 10);
  const na = idadesDaObra(dados, 'Naruto');
  assert.equal(idadeNaEra(na, na.pessoas.find((p) => p.nome === 'Yuuhi Kurenai'), 'boruto'), 47);
  assert.equal(eraDaCondicao(na, 'No active crisis').id, 'parte-1');
  assert.equal(eraDaCondicao(na, 'Boruto era (no active crisis)').id, 'boruto'); // igual, não pedaço
  assert.equal(eraDaCondicao(na, 'Active crisis'), null);
});

test('anos: um a cada 120 dias, ou no aniversário quando a obra dá a data', () => {
  assert.equal(anosDesde(1, 120, null), 0);
  assert.equal(anosDesde(1, 121, null), 1);
  // Temari faz aniversário em 23 de agosto: no calendário comprimido, o dia TEMARI do ano.
  assert.equal(anosDesde(1, TEMARI - 1, '08-23'), 0);
  assert.equal(anosDesde(1, TEMARI, '08-23'), 1);
  assert.equal(anosDesde(1, TEMARI + 120 * 2, '08-23'), 3);
});

test('os quatro estados: maior, menor, desconhecida e depende da versão', async () => {
  const jogo = await partidaDe('alvin'); // Fairy Tail, começo do cânone (X784)
  assert.equal(estado(jogo, 'Yui').estado, 'desconhecida'); // Sword Art Online: sem dados
  registrarCaptura(jogo, dados, { nome: 'Erza Scarlet', obra: 'Fairy Tail', tier: 7 });
  registrarCaptura(jogo, dados, { nome: 'Lucy Heartfilia', obra: 'Fairy Tail', tier: 6 });
  registrarCaptura(jogo, dados, { nome: 'Kinana', obra: 'Fairy Tail', tier: 4 });
  assert.deepEqual([estado(jogo, 'Erza Scarlet').estado, estado(jogo, 'Erza Scarlet').idade], ['maior', 19]);
  assert.deepEqual([estado(jogo, 'Lucy Heartfilia').estado, estado(jogo, 'Lucy Heartfilia').idade], ['menor', 17]);
  assert.equal(estado(jogo, 'Kinana').estado, 'desconhecida'); // a obra tem dados, mas não dela
  // Lucy de fora de Fairy Tail: 17 numa versão, 18 em outra. Não dá para saber: não libera.
  const outra = await partidaDe('konosuba');
  registrarCaptura(outra, dados, { nome: 'Lucy Heartfilia', obra: 'Fairy Tail', tier: 6 });
  const e = estado(outra, 'Lucy Heartfilia');
  assert.equal(e.estado, 'depende-da-versao');
  assert.equal(textoDaIdade(e), '17 a 18 anos · depende da versão');
  // Erza é adulta em toda versão: libera mesmo sem saber a época.
  registrarCaptura(outra, dados, { nome: 'Erza Scarlet', obra: 'Fairy Tail', tier: 7 });
  assert.equal(estado(outra, 'Erza Scarlet').estado, 'maior');
  // Época que a obra não fixa ("Dragon King Festival"): versão incerta, mesmo dentro do mundo.
  const s = capturarEm(outra, 'Fairy Tail', 'Dragon King Festival', { nome: 'Levy McGarden', obra: 'Fairy Tail', tier: 5 });
  assert.equal(estadoDaIdade(outra, dados, s).estado, 'depende-da-versao');
});

test('formas da obra: adulta sem número, corpo de criança, colegial e época em que ainda não nasceu', async () => {
  const jogo = await partidaDe('konosuba');
  assert.equal(estado(jogo, 'Wiz').estado, 'maior');
  assert.deepEqual([estado(jogo, 'Yunyun').estado, estado(jogo, 'Yunyun').idade], ['menor', 13]);
  const mavis = capturarEm(jogo, 'Fairy Tail', 'Canon Start (X777 to Tenrou Arc)', { nome: 'Mavis Vermillion', obra: 'Fairy Tail', tier: 8 });
  assert.equal(estadoDaIdade(jogo, dados, mavis).estado, 'menor');
  const rias = capturarEm(jogo, 'High School DxD', 'pre-canon up to LN 2', { nome: 'Rias Gremory', obra: 'High School DxD', tier: 7 });
  const er = estadoDaIdade(jogo, dados, rias);
  assert.deepEqual([er.estado, er.idade, er.colegial], ['menor', 18, true]); // 18, mas no colegial
  assert.equal(textoDaIdade(er), '18 anos · no colegial');
  const sarada = capturarEm(jogo, 'Naruto', 'No active crisis', { nome: 'Uchiha Sarada', obra: 'Naruto', tier: 5 });
  assert.equal(estadoDaIdade(jogo, dados, sarada).estado, 'desconhecida'); // na Parte I ela não existe
  // Formada: um ano depois, Rias tem 19 e libera.
  irAoDia(jogo, 121);
  assert.equal(estado(jogo, 'Rias Gremory').estado, 'maior');
});

test('a idade avança: 16 e 17 seguem bloqueados, 18 libera, 20 continua liberado; a relação fica', async () => {
  const jogo = await partidaDe('naruto'); // Parte I: Tenten, Sakura e Temari
  ligarRomance(jogo, true);
  const temari = membro(jogo, 'Temari');
  assert.deepEqual([estado(jogo, 'Temari').estado, estado(jogo, 'Temari').idade], ['menor', 15]);
  assert.equal(podeTerRomance(jogo, dados, temari), false);
  mudarRelacao(jogo, dados, temari, { romance: 10 });
  assert.equal(relacaoDoMembro(jogo, dados, temari).romance, 0); // bloqueado: não cresce
  const r = relacaoDoMembro(jogo, dados, temari);
  Object.assign(r, { amizade: 70, confianca: 65, respeito: 55, lealdade: 90 });
  jogo.membros[temari.chave].ficha = [{ dia: 1, texto: 'Treinaram juntas.' }];
  irAoDia(jogo, TEMARI);
  assert.equal(estado(jogo, 'Temari').idade, 16);
  irAoDia(jogo, TEMARI + 120);
  assert.deepEqual([estado(jogo, 'Temari').estado, estado(jogo, 'Temari').idade], ['menor', 17]);
  assert.equal(podeTerRomance(jogo, dados, membro(jogo, 'Temari')), false);
  const msgs = irAoDia(jogo, TEMARI + 240);
  assert.ok(msgs.includes('Temari completou 18 anos.'), msgs.join(' | '));
  assert.deepEqual([estado(jogo, 'Temari').estado, estado(jogo, 'Temari').idade], ['maior', 18]);
  assert.equal(podeTerRomance(jogo, dados, membro(jogo, 'Temari')), true);
  assert.equal(irAoDia(jogo, TEMARI + 241).length, 0); // o aviso sai uma vez só
  irAoDia(jogo, TEMARI + 480);
  assert.equal(estado(jogo, 'Temari').idade, 20);
  const depois = relacaoDoMembro(jogo, dados, membro(jogo, 'Temari'));
  assert.deepEqual([depois.amizade, depois.confianca, depois.respeito, depois.lealdade], [70, 65, 55, 90]);
  assert.equal(perfilDoMembro(jogo, dados, temari.chave).ficha[0].texto, 'Treinaram juntas.');
  assert.equal(perfilDoMembro(jogo, dados, temari.chave).idade.texto, '20 anos · adulta');
  // Sakura (12 na Parte I) continua menor no mesmo dia: cada uma no seu tempo.
  assert.equal(estado(jogo, 'Haruno Sakura').estado, 'menor');
});

test('a virada vem com o passar dos dias de verdade (descansar), com aviso no diário', async () => {
  const jogo = await partidaDe('naruto');
  jogo.dia = TEMARI + 239;
  const msgs = descansar(jogo, dados);
  assert.ok(msgs.includes('Temari completou 18 anos.'), msgs.join(' | '));
  assert.ok(jogo.diario.some((d) => /Temari completou 18 anos/.test(d.texto || d)));
});

test('a versão fica marcada: viajar depois não muda de que época ela veio', async () => {
  const jogo = await partidaDe('alvin');
  registrarCaptura(jogo, dados, { nome: 'Lucy Heartfilia', obra: 'Fairy Tail', tier: 6 });
  assert.equal(estado(jogo, 'Lucy Heartfilia').estado, 'menor');
  jogo.build.mundosVisitados.push({ mundo: 'Fairy Tail', condicao: 'Alvarez Arc', dr: 6 });
  assert.equal(estado(jogo, 'Lucy Heartfilia').idade, 17); // continua a Lucy de X784
});

test('dado que chega depois: quem era desconhecida é reavaliada pela versão marcada', async () => {
  const jogo = await partidaDe('alvin');
  registrarCaptura(jogo, dados, { nome: 'Kinana', obra: 'Fairy Tail', tier: 4 });
  assert.ok(membro(jogo, 'Kinana')); // entra no séquito no dia 1 (a versão fica marcada aí)
  irAoDia(jogo, 130);
  assert.equal(estado(jogo, 'Kinana').estado, 'desconhecida');
  const ft = idadesDaObra(dados, 'Fairy Tail');
  const comKinana = { ...dados, jogo: { ...dados.jogo, idades: dados.jogo.idades.map((a) => (a === ft ? { ...ft, pessoas: ft.pessoas.concat([{ nome: 'Kinana', idade: 17, era: 'x784', fonte: 'teste' }]) } : a)) } };
  const e = estadoDaIdade(jogo, comKinana, membro(jogo, 'Kinana'));
  assert.deepEqual([e.estado, e.idade], ['maior', 18]); // 17 em X784, mais um ano de jogo
});

test('romance: desligado por padrão; ligado, só para quem é adulta pela idade; cena de romance também', async () => {
  const jogo = await partidaDe('alvin');
  registrarCaptura(jogo, dados, { nome: 'Erza Scarlet', obra: 'Fairy Tail', tier: 7 });
  registrarCaptura(jogo, dados, { nome: 'Lucy Heartfilia', obra: 'Fairy Tail', tier: 6 });
  const erza = membro(jogo, 'Erza Scarlet');
  const lucy = membro(jogo, 'Lucy Heartfilia');
  assert.equal(podeTerRomance(jogo, dados, erza), false);
  ligarRomance(jogo, true);
  assert.equal(podeTerRomance(jogo, dados, erza), true);
  assert.equal(podeTerRomance(jogo, dados, lucy), false);
  // Romance guardado (de uma partida antiga, por exemplo) não abre cena para quem não pode.
  relacaoDoMembro(jogo, dados, erza).romance = 30;
  relacaoDoMembro(jogo, dados, lucy).romance = 30;
  const ctx = { jogo, dados };
  const pede = { relacao: { romance: { min: 15 } } };
  assert.equal(pessoaCombina(erza, pede, ctx), true);
  assert.equal(pessoaCombina(lucy, pede, ctx), false);
  assert.equal(relacaoDoMembro(jogo, dados, lucy).romance, 30); // guardado, sem efeito
  ligarRomance(jogo, false);
  assert.equal(pessoaCombina(erza, pede, ctx), false); // desligado: nenhuma cena
});

test('partida antiga (sem versão marcada) abre e marca a versão sem perder a relação', async () => {
  const jogo = await partidaDe('naruto');
  const t = membro(jogo, 'Temari');
  relacaoDoMembro(jogo, dados, t).amizade = 77;
  const antiga = JSON.parse(JSON.stringify(jogo));
  for (const est of Object.values(antiga.membros)) delete est.versao;
  const nova = lerPartida(JSON.stringify(antiga));
  assert.equal(estadoDaIdade(nova, dados, membrosDaPartida(nova, dados).find((m) => m.nome === 'Temari')).idade, 15);
  assert.equal(nova.membros[t.chave].relacao.amizade, 77);
  assert.ok(nova.membros[t.chave].versao);
});
