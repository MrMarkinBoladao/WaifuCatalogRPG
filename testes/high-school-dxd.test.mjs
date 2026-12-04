// Kuoh mais funda: o noivado de Rias como segundo arco (o Rating Game e a festa no Submundo),
// escrito para Rias em Kuoh ou no séquito, e o festival da Academia Kuoh.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe, flags } from './ajuda.mjs';
import { irPara, resumoDaBase, resumoDaHistoria, seguirHistoria, escolherNaCena, continuar, combateAutomatico, descansar } from '../fonte/jogo.js';
import { contextoDoJogo, escolhasDaCena, situacaoElegivel } from '../fonte/situacoes.js';
import { chaveDoMundo, flagsDoMundo } from '../fonte/mundo.js';
import { registrarCaptura } from '../fonte/escrita.js';

const RIAS = 'Rias Gremory';

function fecharPrimeiroArco(jogo) {
  const ctx = contextoDoJogo(jogo, dados);
  Object.assign(flagsDoMundo(jogo, ctx.local), { 'conhece-os-demonios': 1, 'favor-gremory': 1, 'igreja-abandonada': 2 });
  jogo.campanhas = { [chaveDoMundo(ctx.local)]: { id: 'kuoh', capitulo: 4, concluida: true, diaConcluida: jogo.dia, concluidas: [] } };
}

function resolverCena(jogo, ordem) {
  for (let g = 0; g < 30 && jogo.cena; g++) {
    if (jogo.cena.tipo === 'combate') combateAutomatico(jogo, dados);
    else if (jogo.cena.fase === 'escolha') {
      const es = escolhasDaCena(contextoDoJogo(jogo, dados));
      escolherNaCena(jogo, dados, (ordem.map((i) => es.find((x) => x.indice === i)).find(Boolean) || es[0]).indice);
    } else continuar(jogo, dados);
  }
}

test('O noivado de Rias: do clube ao fim do noivado, com a casa de campo e o campo do jogo no mapa', async () => {
  const jogo = await partidaDe('high-school-dxd', 2);
  fecharPrimeiroArco(jogo);
  const ids = () => resumoDaBase(jogo, dados).lugares.map((l) => l.id);
  assert.ok(!ids().includes('casa-de-campo') && !ids().includes('salao-phenex'));
  jogo.dia += 8;
  assert.equal(resumoDaHistoria(jogo, dados).titulo, 'O noivado de Rias');
  let tentativas = 0;
  for (let i = 0; i < 300 && !resumoDaHistoria(jogo, dados).concluida; i++) {
    const h = resumoDaHistoria(jogo, dados);
    if (!h.aqui) irPara(jogo, dados, h.lugares[0].id);
    else if (!h.podeSeguir) descansar(jogo, dados);
    else {
      seguirHistoria(jogo, dados);
      resolverCena(jogo, tentativas++ % 2 ? [1, 0, 2] : [0, 1, 2]);
      descansar(jogo, dados);
    }
  }
  assert.equal(resumoDaHistoria(jogo, dados).concluida, true);
  assert.equal(flags(jogo).noivado, 5);
  assert.ok(ids().includes('campo-do-jogo'));
});

test('perder o Rating Game leva à festa de noivado; vencer encerra o arco ali mesmo', async () => {
  const jogo = await partidaDe('high-school-dxd');
  fecharPrimeiroArco(jogo);
  const ctx = contextoDoJogo(jogo, dados);
  flagsDoMundo(jogo, ctx.local).noivado = 3;
  jogo.campanhas[chaveDoMundo(ctx.local)] = { id: 'noivado', capitulo: 3, concluida: false, concluidas: ['kuoh'] };
  irPara(jogo, dados, 'campo-do-jogo');
  seguirHistoria(jogo, dados);
  resolverCena(jogo, [2]); // render-se
  assert.equal(resumoDaHistoria(jogo, dados).capitulo, 'A festa de noivado');
  assert.ok(resumoDaBase(jogo, dados).lugares.some((l) => l.id === 'salao-phenex'));
});

test('com Rias no séquito, Riser vem buscá-la no grupo; com Rias vendida, o arco não começa', async () => {
  const jogo = await partidaDe('high-school-dxd');
  registrarCaptura(jogo, dados, { nome: RIAS, obra: 'High School DxD', tier: 7 });
  fecharPrimeiroArco(jogo);
  jogo.dia += 8;
  irPara(jogo, dados, 'academia-kuoh');
  const texto = seguirHistoria(jogo, dados).paragrafos.join(' ');
  assert.match(texto, /a noiva está no séquito/);
  assert.ok(escolhasDaCena(contextoDoJogo(jogo, dados)).some((e) => /Deixar Rias responder/.test(e.texto)));

  const outro = await partidaDe('high-school-dxd');
  registrarCaptura(outro, dados, { nome: RIAS, obra: 'High School DxD', tier: 7 });
  outro.build.companions.find((c) => c.nome === RIAS).estado = 'vendida';
  fecharPrimeiroArco(outro);
  outro.dia += 30;
  assert.notEqual(resumoDaHistoria(outro, dados).titulo, 'O noivado de Rias');
});

test('o festival da Academia Kuoh põe na barraca quem estuda lá', async () => {
  const jogo = await partidaDe('high-school-dxd');
  jogo.dia = 75;
  irPara(jogo, dados, 'academia-kuoh');
  jogo.periodo = 1;
  const sit = dados.jogo.situacoes.find((s) => s.id === 'obras/high-school-dxd/festival-escolar');
  assert.ok(situacaoElegivel(sit, contextoDoJogo(jogo, dados)));
  jogo.periodo = 2; // à noite, ninguém do clube está lá
  assert.ok(!situacaoElegivel(sit, contextoDoJogo(jogo, dados)));
});
