import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe, flags } from './ajuda.mjs';
import { irPara, resumoDaHistoria, seguirHistoria, escolherNaCena, continuar, combateAutomatico, descansar } from '../fonte/jogo.js';
import { contextoDoJogo, escolhasDaCena, iniciarSituacao, escolher } from '../fonte/situacoes.js';
import { chaveDoMundo } from '../fonte/mundo.js';
import { localAtual } from '../fonte/leitura.js';
import { escolherPeloDiretor } from '../fonte/diretor.js';
import { fatosLembrados, estadoDaMemoria } from '../fonte/memoria.js';
import { avaliarCondicao } from '../fonte/condicoes.js';

// Joga a campanha inteira escolhendo, em cada cena, a primeira escolha cujo texto casa com
// algum padrão da lista (na ordem); sem nenhuma, a primeira escolha.
async function jogar(padroes) {
  const jogo = await partidaDe('frieren');
  for (let i = 0; i < 300 && !resumoDaHistoria(jogo, dados).concluida; i++) {
    const h = resumoDaHistoria(jogo, dados);
    if (!h.aqui) irPara(jogo, dados, h.lugares[0].id);
    else if (!h.podeSeguir) descansar(jogo, dados);
    else {
      seguirHistoria(jogo, dados);
      for (let g = 0; g < 30 && jogo.cena; g++) {
        if (jogo.cena.tipo === 'combate') combateAutomatico(jogo, dados);
        else if (jogo.cena.fase === 'escolha') {
          const es = escolhasDaCena(contextoDoJogo(jogo, dados));
          const e = padroes.map((p) => es.find((x) => p.test(x.texto))).find(Boolean) || es[0];
          escolherNaCena(jogo, dados, e.indice);
        } else continuar(jogo, dados);
      }
    }
  }
  const est = jogo.campanhas[chaveDoMundo(localAtual(jogo.build))];
  return { jogo, h: resumoDaHistoria(jogo, dados), est };
}

const sit = (id) => dados.jogo.situacoes.find((s) => s.id === 'obras/frieren/' + id);
const texto = (cena) => cena.paragrafos.map((p) => (typeof p === 'string' ? p : p.texto)).join(' ');

// Joga uma cena avulsa até o fim, escolhendo a primeira escolha cujo texto casa com o padrão.
function jogarCena(jogo, id, padrao) {
  const cena = iniciarSituacao(contextoDoJogo(jogo, dados), sit(id));
  assert.ok(cena, 'a cena ' + id + ' devia começar');
  const es = escolhasDaCena(contextoDoJogo(jogo, dados));
  escolher(contextoDoJogo(jogo, dados), (es.find((e) => padrao.test(e.texto)) || es[0]).indice);
  for (let g = 0; g < 10 && jogo.cena; g++) {
    if (jogo.cena.tipo === 'combate') combateAutomatico(jogo, dados);
    else continuar(jogo, dados);
  }
  return cena;
}

test('Frieren (present day) usa o mapa da estrada para o norte nas duas condições de hoje', async () => {
  const jogo = await partidaDe('frieren');
  const ctx = contextoDoJogo(jogo, dados);
  assert.equal(ctx.mapa.id, 'frieren');
  assert.equal(ctx.lugar.id, 'vila-da-estatua');
  assert.equal(resumoDaHistoria(jogo, dados).titulo, 'A estrada para o norte');
  const { mapaDoMundo } = await import('../fonte/mundo.js');
  assert.equal(mapaDoMundo(dados, { mundo: "Frieren: Beyond Journey's End", condicao: 'Northern Kingdoms (present day)' }).id, 'frieren');
  assert.notEqual(mapaDoMundo(dados, { mundo: "Frieren: Beyond Journey's End", condicao: 'Demon King Wars' }).id, 'frieren');
});

test('quem gasta tempo com as pessoas passa pela vila do sacerdote e termina com companheiros', async () => {
  const { jogo, h, est } = await jogar([/^Procurar a flor/, /^Desconfiar da trégua/, /^Subir até a nascente/, /^Trabalhar com a equipe/, /^Lutar contra as próprias cópias/]);
  assert.equal(h.concluida, true);
  assert.ok(flags(jogo).lacos >= 3, String(flags(jogo).lacos));
  assert.ok(est.pulados.includes(3), 'a rota do grimório devia ficar para trás');
  assert.equal(est.fim, 'companheiros');
  assert.equal(h.final, 'Companheiros de viagem');
});

test('quem busca poder desce atrás do grimório e termina mago de primeira classe', async () => {
  const { jogo, h, est } = await jogar([/^Trocar um grimório/, /^Sair da muralha/, /^Abrir o baú/, /^Tomar o pássaro/, /^Desmontar a magia/]);
  assert.equal(h.concluida, true);
  assert.ok(est.pulados.includes(2), 'a rota do sacerdote devia ficar para trás');
  assert.ok(flags(jogo).magia >= 2, String(flags(jogo).magia));
  assert.equal(est.fim, 'primeira-classe');
});

test('quem larga todo mundo para trás termina sozinho no topo', async () => {
  const { est, h } = await jogar([/^Trocar um grimório/, /^Seguir viagem/, /^Vender o mapa/, /^Tomar o pássaro/, /^Deixar as cópias/]);
  assert.equal(est.fim, 'solitario');
  assert.equal(h.final, 'Sozinho no topo');
});

test('o examinando salvo na floresta volta para pagar a dívida', async () => {
  const jogo = await partidaDe('frieren');
  jogo.periodo = 0; // manhã
  const cena = jogarCena(jogo, 'mago-ferido', /^Ficar e enfrentar/);
  const alvo = cena.alvo;
  assert.equal(fatosLembrados(jogo, { chave: 'examinando-salvo' }).length, 1);
  const pendente = estadoDaMemoria(jogo).pendentes.find((p) => p.situacao === 'obras/frieren/mago-ferido-volta');
  assert.ok(pendente, 'a volta devia ficar marcada');
  jogo.dia = pendente.ate;
  const volta = escolherPeloDiretor(contextoDoJogo(jogo, dados));
  assert.equal(volta.id, 'obras/frieren/mago-ferido-volta');
  assert.equal(volta.alvo.nome, alvo.nome);
  assert.match(texto(volta), /tirou da floresta/);
});

test('a promessa do feitiço de vila se cumpre, e a vila lembra das flores', async () => {
  const jogo = await partidaDe('frieren');
  jogo.periodo = 1; // tarde
  jogarCena(jogo, 'estatua-do-heroi', /^Limpar a estátua/);
  assert.equal(avaliarCondicao({ lembra: 'flor-da-estatua' }, contextoDoJogo(jogo, dados)), false);
  jogarCena(jogo, 'troca-de-feiticos', /^Prometer trazer/);
  assert.equal(avaliarCondicao({ promessa: 'feitico-de-vila' }, contextoDoJogo(jogo, dados)), true);
  jogarCena(jogo, 'feitico-da-avo', /^Aprender o feitiço para levar/);
  assert.equal(avaliarCondicao({ promessa: { chave: 'feitico-de-vila', estado: 'cumprida' } }, contextoDoJogo(jogo, dados)), true);
  assert.equal(fatosLembrados(jogo, { chave: 'feitico-do-pao' }).length, 1);
  // Quem plantou a flor é lembrado na festa do herói.
  const outro = await partidaDe('frieren');
  jogarCena(outro, 'estatua-do-heroi', /^Procurar a flor/);
  const festa = iniciarSituacao(contextoDoJogo(outro, dados), sit('dia-do-heroi'));
  assert.match(texto(festa), /flores azuis em volta da estátua/);
});
