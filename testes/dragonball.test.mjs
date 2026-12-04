// A Terra das Esferas mais funda: só o elenco da Classic Adventure cruza o caminho do grupo, o
// Rei Demônio Piccolo como segundo arco, a feira de cápsulas e as escolas de luta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe, flags } from './ajuda.mjs';
import { irPara, resumoDaHistoria, seguirHistoria, escolherNaCena, continuar, combateAutomatico, descansar } from '../fonte/jogo.js';
import { contextoDoJogo, escolhasDaCena, situacaoElegivel } from '../fonte/situacoes.js';
import { candidatosDoBanco, elencoDaEpoca } from '../fonte/inimigos.js';
import { chaveDoMundo, flagsDoMundo } from '../fonte/mundo.js';
import { eventosHoje } from '../fonte/reputacao.js';
import { validar } from '../ferramentas/validar.mjs';

const mapa = dados.jogo.mundos.find((m) => m.id === 'dragonball');

function marcar(jogo, nome, valor) {
  flagsDoMundo(jogo, contextoDoJogo(jogo, dados).local)[nome] = valor;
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

test('Classic Adventure: só o elenco da época aparece nos encontros; em outra época, o elenco não vale', async () => {
  const jogo = await partidaDe('dragonball');
  const ctx = contextoDoJogo(jogo, dados);
  const elenco = elencoDaEpoca(mapa, ctx.local);
  assert.ok(elenco && elenco.has('bulma'));
  const nomes = candidatosDoBanco({ tierMin: 1, tierMax: 10 }, ctx, { dr: 5 }).map((p) => p.nome);
  assert.ok(nomes.length > 5);
  for (const fora of ['Videl', 'Raditz', 'Cheelai', 'Frieza', 'Android 18', 'Pan']) assert.ok(!nomes.includes(fora), fora);
  assert.equal(elencoDaEpoca(mapa, { mundo: 'Dragonball', condicao: 'Super', dr: 10 }), null);
  // Quem a cena pede pelo nome passa (a campanha vai atrás de quem ela quiser).
  assert.equal(candidatosDoBanco({ nome: 'Raditz' }, ctx, { dr: 5 }).length, 1);
});

test('a feira de cápsulas é aos domingos, na Capital do Oeste', async () => {
  const jogo = await partidaDe('dragonball');
  assert.ok(eventosHoje(mapa, 7).some((e) => e.id === 'feira-de-capsulas'));
  assert.ok(!eventosHoje(mapa, 8).some((e) => e.id === 'feira-de-capsulas'));
  jogo.dia = 14;
  irPara(jogo, dados, 'capital-do-oeste');
  const sit = dados.jogo.situacoes.find((s) => s.id === 'obras/dragonball/feira-de-capsulas');
  assert.ok(situacaoElegivel(sit, contextoDoJogo(jogo, dados)));
});

test('O Rei Demônio Piccolo: dez dias depois do torneio, da Ilha Papaya ao trono', async () => {
  const jogo = await partidaDe('dragonball', 5);
  const ctx = contextoDoJogo(jogo, dados);
  Object.assign(flagsDoMundo(jogo, ctx.local), { esferas: 7, 'red-ribbon': 1, desejo: 1, 'campeao-do-torneio': 1 });
  jogo.campanhas = { [chaveDoMundo(ctx.local)]: { id: 'esferas', capitulo: 6, concluida: true, diaConcluida: jogo.dia, concluidas: [] } };
  jogo.dia += 9;
  assert.equal(resumoDaHistoria(jogo, dados).titulo, 'As Esferas do Dragão');
  jogo.dia += 1;
  assert.equal(resumoDaHistoria(jogo, dados).capitulo, 'O demônio que caça lutadores');
  let tentativas = 0;
  for (let i = 0; i < 300 && !resumoDaHistoria(jogo, dados).concluida; i++) {
    const h = resumoDaHistoria(jogo, dados);
    if (!h.aqui) irPara(jogo, dados, h.lugares[0].id);
    else if (!h.podeSeguir) {
      if (h.periodoCerto === 'noite') jogo.periodo = 2;
      else descansar(jogo, dados);
    } else {
      seguirHistoria(jogo, dados);
      // As lutas do arco com o Rei Demônio e seus soldados podem ser letais: a sorte do teste
      // prefere as saídas sem luta.
      resolverCena(jogo, tentativas++ % 2 ? [2, 1, 0] : [1, 2, 0]);
      descansar(jogo, dados);
    }
  }
  const fim = resumoDaHistoria(jogo, dados);
  assert.equal(fim.titulo, 'O Rei Demônio Piccolo');
  assert.equal(fim.concluida, true);
  assert.equal(flags(jogo)['rei-demonio'], 5);
});

test('o validador recusa número fixo em teste de base tier', () => {
  const copia = { ...dados, jogo: { ...dados.jogo, situacoes: dados.jogo.situacoes.concat([{
    id: 'teste/y', idLocal: 'y', arquivo: 'teste.json', titulo: 'Y', texto: ['y'], lugar: 'qualquer',
    escolhas: [{ texto: 'a', teste: { tipo: 'fisico', dificuldade: 4 }, sucesso: { texto: ['s'] }, falha: { texto: ['f'] } }],
  }]) } };
  assert.ok(validar(copia).erros.some((e) => e.includes('escala de tier')));
});
