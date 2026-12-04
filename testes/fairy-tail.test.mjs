// Fiore mais fundo: a Torre do Paraíso, Akane, o Fantasia e quem não cruza o caminho do grupo
// no começo do cânone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe, flags } from './ajuda.mjs';
import { irPara, resumoDaBase, resumoDaHistoria, seguirHistoria, escolherNaCena, continuar, combateAutomatico, descansar } from '../fonte/jogo.js';
import { contextoDoJogo, escolhasDaCena, situacaoElegivel } from '../fonte/situacoes.js';
import { candidatosDoBanco } from '../fonte/inimigos.js';
import { chaveDoMundo, flagsDoMundo } from '../fonte/mundo.js';
import { eventosHoje } from '../fonte/reputacao.js';
import { registrarCaptura } from '../fonte/escrita.js';

const mapa = dados.jogo.mundos.find((m) => m.id === 'fairy-tail');

function marcar(jogo, nome, valor) {
  flagsDoMundo(jogo, contextoDoJogo(jogo, dados).local)[nome] = valor;
}

// Dá por concluído o primeiro arco no dia de hoje.
function fecharPrimeiroArco(jogo) {
  const ctx = contextoDoJogo(jogo, dados);
  marcar(jogo, 'fairy-tail', 4);
  jogo.campanhas = jogo.campanhas || {};
  jogo.campanhas[chaveDoMundo(ctx.local)] = { id: 'fairy-tail', capitulo: 4, concluida: true, diaConcluida: jogo.dia, concluidas: [] };
}

// Escolhe pela ordem de preferência; a luta (a primeira saída) fica por último, porque a do
// Jellal é letal e a sorte não deve matar o contractor no meio de um teste.
function resolverCena(jogo, ordem = [1, 2, 0]) {
  for (let g = 0; g < 30 && jogo.cena; g++) {
    if (jogo.cena.tipo === 'combate') combateAutomatico(jogo, dados);
    else if (jogo.cena.fase === 'escolha') {
      const es = escolhasDaCena(contextoDoJogo(jogo, dados));
      const e = ordem.map((i) => es.find((x) => x.indice === i)).find(Boolean) || es[0];
      escolherNaCena(jogo, dados, e.indice);
    } else continuar(jogo, dados);
  }
}

// Joga a campanha como uma pessoa: vai ao lugar, espera a hora e alterna entre as saídas.
function jogarAteOFim(jogo, limite = 250) {
  let tentativas = 0;
  for (let i = 0; i < limite && !resumoDaHistoria(jogo, dados).concluida; i++) {
    const h = resumoDaHistoria(jogo, dados);
    if (!h.aqui) irPara(jogo, dados, h.lugares[0].id);
    else if (!h.podeSeguir) {
      if (h.periodoCerto === 'noite') jogo.periodo = 2;
      else descansar(jogo, dados);
    } else {
      seguirHistoria(jogo, dados);
      resolverCena(jogo, tentativas++ % 2 ? [2, 1, 0] : [1, 2, 0]);
      descansar(jogo, dados);
    }
  }
}

test('Fiore no começo do cânone: Lisanna e as versões de Edolas não cruzam o caminho do grupo', async () => {
  const jogo = await partidaDe('alvin');
  const ctx = contextoDoJogo(jogo, dados);
  for (const periodo of [0, 1, 2]) {
    jogo.periodo = periodo;
    const nomes = candidatosDoBanco({ tierMin: 1, tierMax: 10 }, contextoDoJogo(jogo, dados), { dr: 5 }).map((p) => p.nome);
    assert.ok(!nomes.includes('Lisanna Strauss'));
    assert.ok(!nomes.some((n) => /Edolas|Knightwalker|Lucy Ashley/.test(n)));
    assert.ok(!nomes.includes('Virgo') && !nomes.includes('Aquarius')); // espíritos celestiais só vêm pela chave
  }
  // A Mirajane mora no bar da guilda: na rua, não aparece.
  assert.ok(ctx.lugar.id === 'magnolia');
  assert.ok(!candidatosDoBanco({}, ctx, { dr: 5 }).some((p) => p.nome === 'Mirajane Strauss'));
});

test('Akane é aberta; a torre só aparece quando o grupo acha o caminho', async () => {
  const jogo = await partidaDe('alvin');
  const ids = () => resumoDaBase(jogo, dados).lugares.map((l) => l.id);
  assert.ok(ids().includes('akane'));
  assert.ok(!ids().includes('torre-do-paraiso'));
  marcar(jogo, 'torre-do-paraiso', 2);
  assert.ok(ids().includes('torre-do-paraiso'));
});

test('o Fantasia acontece uma vez por ano, no outono, e tem cena à noite em Magnolia', async () => {
  const jogo = await partidaDe('alvin');
  assert.ok(eventosHoje(mapa, 80).some((e) => e.id === 'fantasia'));
  assert.ok(eventosHoje(mapa, 200).some((e) => e.id === 'fantasia'));
  assert.ok(!eventosHoje(mapa, 81).some((e) => e.id === 'fantasia'));
  jogo.dia = 80;
  jogo.periodo = 2;
  const sit = dados.jogo.situacoes.find((s) => s.id === 'obras/fairy-tail/fantasia');
  assert.ok(situacaoElegivel(sit, contextoDoJogo(jogo, dados)));
  jogo.periodo = 1;
  assert.ok(!situacaoElegivel(sit, contextoDoJogo(jogo, dados)));
});

test('A Torre do Paraíso: começa seis dias depois da Phantom Lord e vai até o Jellal', async () => {
  const jogo = await partidaDe('alvin', 9);
  fecharPrimeiroArco(jogo);
  jogo.dia += 5;
  assert.equal(resumoDaHistoria(jogo, dados).titulo, 'A guilda mais barulhenta de Fiore');
  jogo.dia += 1;
  const h = resumoDaHistoria(jogo, dados);
  assert.equal(h.titulo, 'A Torre do Paraíso');
  assert.equal(h.capitulo, 'Férias em Akane');
  jogarAteOFim(jogo);
  const fim = resumoDaHistoria(jogo, dados);
  assert.equal(fim.titulo, 'A Torre do Paraíso');
  assert.equal(fim.concluida, true);
  assert.equal(flags(jogo)['torre-do-paraiso'], 5);
});

test('com a Erza no séquito, a Torre do Paraíso fala com ela, e ela tem saída própria', async () => {
  const jogo = await partidaDe('alvin');
  assert.equal(registrarCaptura(jogo, dados, { nome: 'Erza Scarlet', obra: 'Fairy Tail', tier: 7 }).ok, true);
  fecharPrimeiroArco(jogo);
  jogo.dia += 6;
  irPara(jogo, dados, 'akane');
  jogo.periodo = 2;
  const cena = seguirHistoria(jogo, dados);
  const texto = cena.paragrafos.join(' ');
  assert.match(texto, /ao lado de/);
  assert.match(texto, /Achamos você, Erza/);
  assert.ok(!/Numa mesa perto/.test(texto));
  const es = escolhasDaCena(contextoDoJogo(jogo, dados));
  assert.ok(es.some((e) => /Deixar Erza falar/.test(e.texto)));
});

test('com a Erza fora da história (vendida), a Torre do Paraíso não finge que ela está em Akane', async () => {
  const jogo = await partidaDe('alvin');
  registrarCaptura(jogo, dados, { nome: 'Erza Scarlet', obra: 'Fairy Tail', tier: 7 });
  jogo.build.companions.find((c) => c.nome === 'Erza Scarlet').estado = 'vendida';
  fecharPrimeiroArco(jogo);
  jogo.dia += 6;
  irPara(jogo, dados, 'akane');
  jogo.periodo = 2;
  const texto = seguirHistoria(jogo, dados).paragrafos.join(' ');
  assert.match(texto, /Cadê a Erza/);
  assert.ok(!/Achamos você, Erza/.test(texto) && !/Numa mesa perto/.test(texto));
  assert.ok(!escolhasDaCena(contextoDoJogo(jogo, dados)).some((e) => /Deixar Erza falar/.test(e.texto)));
});
