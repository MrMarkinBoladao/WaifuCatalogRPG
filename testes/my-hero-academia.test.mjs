// Musutafu mais funda: a Liga dos Vilões como segundo arco, o campo de treinamento e Kamino,
// escrito para os três casos do All Might, e o Festival Esportivo nos telões.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe, flags } from './ajuda.mjs';
import { irPara, resumoDaBase, resumoDaHistoria, seguirHistoria, escolherNaCena, continuar, combateAutomatico, descansar } from '../fonte/jogo.js';
import { contextoDoJogo, escolhasDaCena, situacaoElegivel } from '../fonte/situacoes.js';
import { chaveDoMundo, flagsDoMundo } from '../fonte/mundo.js';
import { eventosHoje } from '../fonte/reputacao.js';
import { registrarCaptura } from '../fonte/escrita.js';

const mapa = dados.jogo.mundos.find((m) => m.id === 'my-hero-academia');
const AM = 'Toshinori Yagi/All Might';

function fecharPrimeiroArco(jogo) {
  const ctx = contextoDoJogo(jogo, dados);
  Object.assign(flagsDoMundo(jogo, ctx.local), { vigilante: 1, 'licenca-de-heroi': 1, estagio: 1, stain: 1 });
  jogo.campanhas = { [chaveDoMundo(ctx.local)]: { id: 'licenca', capitulo: 4, concluida: true, diaConcluida: jogo.dia, concluidas: [] } };
}

// Escolhe pela ordem, pulando lutas letais: a sorte do teste não deve matar o contractor.
function letal(escolha) {
  const efs = (escolha.resultado && escolha.resultado.efeitos) || [];
  return efs.some((e) => e.combate && e.combate.letal);
}
function resolverCena(jogo, ordem) {
  for (let g = 0; g < 30 && jogo.cena; g++) {
    if (jogo.cena.tipo === 'combate') combateAutomatico(jogo, dados);
    else if (jogo.cena.fase === 'escolha') {
      const sit = dados.jogo.situacoes.find((s) => s.id === jogo.cena.id);
      const es = escolhasDaCena(contextoDoJogo(jogo, dados)).filter((e) => !letal(sit.escolhas[e.indice]));
      escolherNaCena(jogo, dados, (ordem.map((i) => es.find((x) => x.indice === i)).find(Boolean) || es[0]).indice);
    } else continuar(jogo, dados);
  }
}

test('A Liga dos Vilões: do vídeo de Hosu a Kamino, com o campo e Kamino abrindo no mapa', async () => {
  const jogo = await partidaDe('my-hero-academia', 4);
  fecharPrimeiroArco(jogo);
  const ids = () => resumoDaBase(jogo, dados).lugares.map((l) => l.id);
  assert.ok(!ids().includes('campo-de-treino') && !ids().includes('kamino'));
  jogo.dia += 7;
  assert.equal(resumoDaHistoria(jogo, dados).titulo, 'A Liga dos Vilões');
  let tentativas = 0;
  for (let i = 0; i < 300 && !resumoDaHistoria(jogo, dados).concluida; i++) {
    const h = resumoDaHistoria(jogo, dados);
    if (!h.aqui) irPara(jogo, dados, h.lugares[0].id);
    else if (!h.podeSeguir) {
      if (h.periodoCerto === 'noite') jogo.periodo = 2;
      else descansar(jogo, dados);
    } else {
      seguirHistoria(jogo, dados);
      resolverCena(jogo, tentativas++ % 2 ? [2, 1, 0] : [0, 1, 2]);
      descansar(jogo, dados);
    }
  }
  assert.equal(resumoDaHistoria(jogo, dados).concluida, true);
  assert.equal(flags(jogo).liga, 5);
  assert.ok(ids().includes('campo-de-treino') && ids().includes('kamino'));
});

test('Kamino fala do All Might conforme ele esteja no Japão, no séquito ou fora da história', async () => {
  const textoDeKamino = async (preparar) => {
    const jogo = await partidaDe('my-hero-academia');
    preparar(jogo);
    fecharPrimeiroArco(jogo);
    const ctx = contextoDoJogo(jogo, dados);
    flagsDoMundo(jogo, ctx.local).liga = 4;
    jogo.campanhas[chaveDoMundo(ctx.local)] = { id: 'liga-dos-viloes', capitulo: 4, concluida: false, concluidas: ['licenca'] };
    irPara(jogo, dados, 'kamino');
    jogo.periodo = 2;
    return seguirHistoria(jogo, dados).paragrafos.join(' ');
  };
  assert.match(await textoDeKamino(() => {}), /chega o Símbolo da Paz/);
  assert.match(await textoDeKamino((j) => registrarCaptura(j, dados, { nome: AM, obra: 'My Hero Academia', tier: 7 })), /Esse aí é meu/);
  const fora = await textoDeKamino((j) => {
    registrarCaptura(j, dados, { nome: AM, obra: 'My Hero Academia', tier: 7 });
    j.build.companions.find((c) => c.nome === AM).estado = 'morta';
  });
  assert.match(fora, /Não há Símbolo da Paz/);
  assert.ok(!/chega o Símbolo da Paz|Esse aí é meu/.test(fora));
});

test('o Festival Esportivo passa nos telões de Musutafu uma vez por ano, no fim da primavera', async () => {
  const jogo = await partidaDe('my-hero-academia');
  assert.ok(eventosHoje(mapa, 25).some((e) => e.id === 'festival-esportivo'));
  assert.ok(!eventosHoje(mapa, 26).some((e) => e.id === 'festival-esportivo'));
  jogo.dia = 145;
  irPara(jogo, dados, 'musutafu');
  const sit = dados.jogo.situacoes.find((s) => s.id === 'obras/my-hero-academia/telao-do-festival');
  assert.ok(situacaoElegivel(sit, contextoDoJogo(jogo, dados)));
});
