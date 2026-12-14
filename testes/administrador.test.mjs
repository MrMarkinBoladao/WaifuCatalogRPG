import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe } from './ajuda.mjs';
import { definirAdministrador, definirNotasDoAdministrador, ajustarComoAdministrador, trocarBuildComoAdministrador, idadeComoAdministrador, painelDoAdministrador, exportarBuild, lerPartida } from '../fonte/jogo.js';
import { resultadoDaBuild } from '../fonte/leitura.js';
import { registrarCaptura } from '../fonte/escrita.js';
import { membrosDaPartida } from '../fonte/grupo.js';
import { estadoDaIdade } from '../fonte/idades.js';
import { podeTerRomance, ligarRomance, relacaoDoMembro } from '../fonte/relacoes.js';

const membro = (jogo, nome) => membrosDaPartida(jogo, dados).find((m) => m.nome === nome);
const saldo = (jogo) => resultadoDaBuild(jogo, dados).conferencia;

test('desligado, nada muda; ligar e desligar não deixa marca nenhuma', async () => {
  const jogo = await partidaDe('alvin');
  assert.equal(ajustarComoAdministrador(jogo, dados, { creditos: 100 }).ok, false);
  const diarioAntes = jogo.diario.length;
  definirAdministrador(jogo, true);
  definirAdministrador(jogo, false);
  const p = painelDoAdministrador(jogo, dados);
  assert.equal(p.ativo, false);
  assert.equal(jogo.diario.length, diarioAntes);
  assert.equal('desde' in jogo.homebrew, false);
  assert.ok(!jogo.diario.some((d) => /homebrew/i.test(d.texto || d)));
});

test('desligar o modo mantém créditos e IMG; e o diário só anota se quiser', async () => {
  const jogo = await partidaDe('alvin');
  definirAdministrador(jogo, true);
  ajustarComoAdministrador(jogo, dados, { creditos: 200, img: 1, motivo: 'reforço' });
  const comAjuste = saldo(jogo);
  assert.ok(jogo.diario.some((d) => /^Ajuste: \+200 créditos e \+1 IMG \(reforço\)\.$/.test(d.texto)));
  definirAdministrador(jogo, false);
  assert.equal(saldo(jogo).saldoFinal, comAjuste.saldoFinal);
  assert.equal(saldo(jogo).img.saldo, comAjuste.img.saldo);
  definirAdministrador(jogo, true);
  assert.equal(definirNotasDoAdministrador(jogo, false), false);
  const n = jogo.diario.length;
  ajustarComoAdministrador(jogo, dados, { creditos: 10, motivo: 'sem nota' });
  assert.equal(jogo.diario.length, n);
  assert.equal(painelDoAdministrador(jogo, dados).notas, false);
  assert.equal(painelDoAdministrador(lerPartida(JSON.stringify(jogo)), dados).notas, false);
});

test('partida antiga: a marca de homebrew sai ao abrir, e os ajustes ficam', async () => {
  const jogo = await partidaDe('alvin');
  definirAdministrador(jogo, true);
  ajustarComoAdministrador(jogo, dados, { creditos: 150, motivo: 'presente' });
  const antes = saldo(jogo).saldoFinal;
  // Como a 0.52 gravava:
  jogo.homebrew.desde = 1;
  jogo.build.ajustes[jogo.build.ajustes.length - 1].descricao = 'RPG: Homebrew: presente';
  jogo.diario.push({ dia: 1, texto: 'Modo administrador ligado: esta partida passa a ser homebrew.' }, { dia: 1, texto: 'Homebrew: +150 créditos (presente).' }, { dia: 1, texto: 'Homebrew: a build da partida foi editada à mão.' });
  const relida = lerPartida(JSON.stringify(jogo));
  assert.equal('desde' in relida.homebrew, false);
  assert.equal(saldo(relida).saldoFinal, antes);
  assert.doesNotMatch(exportarBuild(relida, dados), /Homebrew/);
  assert.match(exportarBuild(relida, dados), /RPG: presente/);
  assert.ok(!relida.diario.some((d) => /homebrew/i.test(d.texto)));
  assert.ok(relida.diario.some((d) => d.texto === 'Ajuste: +150 créditos (presente).'));
  assert.ok(relida.diario.some((d) => d.texto === 'A build da partida foi editada à mão.'));
});

test('créditos e IMG viram linha de ajuste do Builder, com o motivo dado', async () => {
  const jogo = await partidaDe('alvin');
  definirAdministrador(jogo, true);
  const antes = saldo(jogo);
  const r = ajustarComoAdministrador(jogo, dados, { creditos: 150, img: 2, motivo: 'presente do mestre' });
  assert.ok(r.ok, r.motivo);
  const depois = saldo(jogo);
  assert.equal(depois.saldoFinal, antes.saldoFinal + 150);
  assert.equal(depois.img.saldo, antes.img.saldo + 2);
  assert.match(exportarBuild(jogo, dados), /RPG: presente do mestre/);
  assert.doesNotMatch(exportarBuild(jogo, dados), /Homebrew/);
  assert.equal(ajustarComoAdministrador(jogo, dados, {}).ok, false);
});

test('build editada: o Builder recalcula, e o estado do jogo (relações, dia) fica', async () => {
  const jogo = await partidaDe('alvin');
  definirAdministrador(jogo, true);
  registrarCaptura(jogo, dados, { nome: 'Erza Scarlet', obra: 'Fairy Tail', tier: 7 });
  const erza = membro(jogo, 'Erza Scarlet');
  relacaoDoMembro(jogo, dados, erza).amizade = 66;
  jogo.dia = 12;
  const texto = exportarBuild(jogo, dados).replace('Contractor: Alvin', 'Contractor: Alvin Homebrew');
  const r = trocarBuildComoAdministrador(jogo, dados, texto);
  assert.ok(r.ok, r.motivo);
  assert.equal(jogo.build.contractor, 'Alvin Homebrew');
  assert.equal(jogo.build.chargenEncerrado, true);
  assert.equal(jogo.dia, 12);
  assert.equal(relacaoDoMembro(jogo, dados, membro(jogo, 'Erza Scarlet')).amizade, 66);
  assert.equal(trocarBuildComoAdministrador(jogo, dados, 'qualquer coisa').ok, false);
});

test('idade manual: só para quem a obra não registra, com fonte; versão escolhida para quem depende', async () => {
  const jogo = await partidaDe('konosuba'); // Wiz e Yunyun
  definirAdministrador(jogo, true);
  ligarRomance(jogo, true);
  // Yunyun: 13 com fonte. Não muda à mão.
  const y = membro(jogo, 'Yunyun');
  const ry = idadeComoAdministrador(jogo, dados, y.chave, { idade: 20, fonte: 'eu acho' });
  assert.equal(ry.ok, false);
  assert.equal(estadoDaIdade(jogo, dados, y).estado, 'menor');
  assert.equal(podeTerRomance(jogo, dados, y), false);
  // Lucy, comprada fora de Fairy Tail: depende da versão. A idade sai do dado da época escolhida.
  registrarCaptura(jogo, dados, { nome: 'Lucy Heartfilia', obra: 'Fairy Tail', tier: 6 });
  const lucy = membro(jogo, 'Lucy Heartfilia');
  assert.equal(estadoDaIdade(jogo, dados, lucy).estado, 'depende-da-versao');
  assert.equal(idadeComoAdministrador(jogo, dados, lucy.chave, { idade: 25, fonte: 'x' }).ok, false); // número não: só a época
  assert.ok(idadeComoAdministrador(jogo, dados, lucy.chave, { era: 'x784' }).ok);
  assert.deepEqual([estadoDaIdade(jogo, dados, lucy).estado, estadoDaIdade(jogo, dados, lucy).idade], ['menor', 17]);
  assert.ok(idadeComoAdministrador(jogo, dados, lucy.chave, { era: 'x792' }).ok);
  assert.deepEqual([estadoDaIdade(jogo, dados, lucy).estado, estadoDaIdade(jogo, dados, lucy).idade], ['maior', 18]);
  // Mavis (corpo de criança) e Rias (colegial) continuam bloqueadas.
  registrarCaptura(jogo, dados, { nome: 'Mavis Vermillion', obra: 'Fairy Tail', tier: 8 });
  const mavis = membro(jogo, 'Mavis Vermillion');
  assert.equal(idadeComoAdministrador(jogo, dados, mavis.chave, { idade: 100, fonte: 'x' }).ok, false);
  assert.equal(idadeComoAdministrador(jogo, dados, mavis.chave, { era: 'x792' }).ok, false);
  // Sem registro (Kinana): idade com fonte, e ela avança com os dias.
  registrarCaptura(jogo, dados, { nome: 'Kinana', obra: 'Fairy Tail', tier: 4 });
  const k = membro(jogo, 'Kinana');
  assert.equal(idadeComoAdministrador(jogo, dados, k.chave, { idade: 19 }).ok, false); // sem fonte
  assert.ok(idadeComoAdministrador(jogo, dados, k.chave, { idade: 17, fonte: 'Fairy Tail Guide' }).ok);
  assert.deepEqual([estadoDaIdade(jogo, dados, k).estado, estadoDaIdade(jogo, dados, k).manual], ['menor', true]);
  jogo.dia = 121;
  assert.deepEqual([estadoDaIdade(jogo, dados, k).estado, estadoDaIdade(jogo, dados, k).idade], ['maior', 18]);
  // Voltar ao dado da obra.
  assert.ok(idadeComoAdministrador(jogo, dados, k.chave, null).ok);
  assert.equal(estadoDaIdade(jogo, dados, k).estado, 'desconhecida');
});

test('idade manual gravada à mão para quem a obra registra é ignorada (o dado com fonte manda)', async () => {
  const jogo = await partidaDe('konosuba');
  const y = membro(jogo, 'Yunyun');
  jogo.homebrew = { ativo: true, desde: 1, usos: 1, idades: { [y.chave]: { idade: 30, fonte: 'editado no save', dia: 1 } } };
  assert.equal(estadoDaIdade(jogo, dados, y).estado, 'menor');
  assert.equal(estadoDaIdade(jogo, dados, y).idade, 13);
});

test('fica na partida: outra partida e a partida regravada não misturam', async () => {
  const a = await partidaDe('alvin');
  const b = await partidaDe('alvin');
  definirAdministrador(a, true);
  ajustarComoAdministrador(a, dados, { creditos: 500, motivo: 'só nesta' });
  assert.equal(painelDoAdministrador(b, dados).usos, 0);
  assert.ok(saldo(a).saldoFinal > saldo(b).saldoFinal);
  const relida = lerPartida(JSON.stringify(a));
  assert.equal(painelDoAdministrador(relida, dados).usos, 1);
  assert.equal(saldo(relida).saldoFinal, saldo(a).saldoFinal);
});
