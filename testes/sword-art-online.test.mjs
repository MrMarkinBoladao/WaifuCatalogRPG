import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe, flags } from './ajuda.mjs';
import { irPara, resumoDaHistoria, seguirHistoria, escolherNaCena, continuar, combateAutomatico, descansar, treinar } from '../fonte/jogo.js';
import { contextoDoJogo, escolhasDaCena, iniciarSituacao, escolher } from '../fonte/situacoes.js';
import { mapaDoMundo, chaveDoMundo, periodoAtual } from '../fonte/mundo.js';
import { localAtual } from '../fonte/leitura.js';
import { estadoDaMemoria, fatosLembrados } from '../fonte/memoria.js';
import { escolherPeloDiretor } from '../fonte/diretor.js';
import { avaliarCondicao } from '../fonte/condicoes.js';

const OBRA = 'obras/sword-art-online/';
const sit = (id) => dados.jogo.situacoes.find((s) => s.id === OBRA + id);

// Joga a cena atual até o fim, escolhendo pela lista de padrões (na ordem); sem nenhum, a primeira.
function terminarCena(jogo, padroes) {
  for (let g = 0; g < 30 && jogo.cena; g++) {
    if (jogo.cena.tipo === 'combate') combateAutomatico(jogo, dados);
    else if (jogo.cena.fase === 'escolha') {
      const es = escolhasDaCena(contextoDoJogo(jogo, dados));
      const e = padroes.map((p) => es.find((x) => p.test(x.texto))).find(Boolean) || es[0];
      escolherNaCena(jogo, dados, e.indice);
    } else continuar(jogo, dados);
  }
}

// Joga a campanha inteira seguindo os padrões.
async function jogar(padroes, semente = 7) {
  const jogo = await partidaDe('sword-art-online', semente);
  for (let i = 0; i < 300 && !resumoDaHistoria(jogo, dados).concluida; i++) {
    const h = resumoDaHistoria(jogo, dados);
    if (!h.aqui) irPara(jogo, dados, h.lugares[0].id);
    else if (!h.podeSeguir) (periodoAtual(jogo) === 'noite' ? descansar : treinar)(jogo, dados);
    else {
      seguirHistoria(jogo, dados);
      terminarCena(jogo, padroes);
    }
  }
  const est = jogo.campanhas[chaveDoMundo(localAtual(jogo.build))];
  return { jogo, h: resumoDaHistoria(jogo, dados), est };
}

test('a build de Sword Art Online abre no mapa de Aincrad, na Cidade dos Começos', async () => {
  const jogo = await partidaDe('sword-art-online');
  const ctx = contextoDoJogo(jogo, dados);
  assert.equal(ctx.local.condicao, 'Aincrad');
  assert.equal(mapaDoMundo(dados, ctx.local).id, 'sword-art-online');
  assert.equal(ctx.lugar.id, 'cidade-dos-comecos');
  assert.match(mapaDoMundo(dados, ctx.local).tema.clima, /castelo/);
});

test('quem organiza e avisa segue a rota dos elfos e sai com todo mundo', async () => {
  const { jogo, h, est } = await jogar([/guia para iniciantes/, /Subir num banco/, /Defender os beta/, /Gritar o aviso/, /ao lado de Kizmel/, /Expor a anomalia/]);
  assert.equal(h.concluida, true);
  assert.ok(flags(jogo).espirito >= 3, String(flags(jogo).espirito));
  assert.ok(est.pulados.includes(4), 'a rota da Titan\'s Hand devia ficar para trás');
  assert.ok(['libertacao', 'os-que-voltaram'].includes(est.fim), est.fim);
  assert.ok(fatosLembrados(jogo, { chave: 'guia-dos-iniciantes' }).length === 1);
});

test('quem corre na frente e esconde o que sabe cai na Titan\'s Hand e termina como beater', async () => {
  const { jogo, h, est } = await jogar([/Correr para a próxima vila/, /Ficar calado/, /roubar o último golpe/, /Lutar contra a emboscada/, /Atacar/]);
  assert.equal(h.concluida, true);
  assert.ok(est.pulados.includes(3), 'a rota dos elfos devia ficar para trás');
  assert.ok(flags(jogo).espirito <= -2, String(flags(jogo).espirito));
  assert.equal(est.fim, 'beater');
  assert.equal(h.final, 'O beater');
});

test('quem aceita a oferta do criador tem o final do guardião, seja qual for a rota', async () => {
  const { est, h } = await jogar([/guia para iniciantes/, /Defender os beta/, /Gritar o aviso/, /ao lado de Kizmel/, /Aceitar a oferta/]);
  assert.equal(est.fim, 'guardiao');
  assert.equal(h.final, 'O guardião do topo');
});

test('a cadeia dos Gatos Negros: treinar Sachi faz a guilda voltar dias depois, com Sachi e a lembrança', async () => {
  const jogo = await partidaDe('sword-art-online');
  irPara(jogo, dados, 'tolbana');
  const cena = iniciarSituacao(contextoDoJogo(jogo, dados), sit('medo-de-sachi'));
  assert.ok(cena && cena.alvo && cena.alvo.nome === 'Sachi');
  const i = sit('medo-de-sachi').escolhas.findIndex((e) => /Treinar Sachi/.test(e.texto));
  escolher(contextoDoJogo(jogo, dados), i);
  continuar(jogo, dados);
  const pend = estadoDaMemoria(jogo).pendentes;
  assert.equal(pend.length, 1);
  assert.equal(pend[0].situacao, OBRA + 'sala-do-tesouro');
  jogo.dia = pend[0].ate; // último dia da validade: a volta acontece com certeza
  const volta = escolherPeloDiretor(contextoDoJogo(jogo, dados));
  assert.equal(volta.id, OBRA + 'sala-do-tesouro');
  assert.equal(volta.categoria, 'consequencia');
  assert.equal(volta.alvo.nome, 'Sachi');
  assert.match(volta.retorno, /Gatos Negros/);
  const treinou = fatosLembrados(jogo, { chave: 'treinou-sachi' }).length > 0;
  assert.equal(volta.paragrafos.some((p) => /Foi o grupo que ensinou/.test(p)), treinou);
  assert.equal(volta.paragrafos.some((p) => /nunca treinaram/.test(p)), !treinou);
});

test('o guia do primeiro dia volta: a reunião de Tolbana e a estalagem lembram dele', async () => {
  const jogo = await partidaDe('sword-art-online');
  seguirHistoria(jogo, dados);
  terminarCena(jogo, [/guia para iniciantes/]);
  assert.equal(flags(jogo).aincrad, 1);
  assert.equal(fatosLembrados(jogo, { chave: 'guia-dos-iniciantes' }).length, 1);
  irPara(jogo, dados, 'tolbana');
  const reuniao = iniciarSituacao(contextoDoJogo(jogo, dados), sit('reuniao-de-tolbana'));
  assert.ok(reuniao.paragrafos.some((p) => /cópia amassada do guia/.test(p)));
  jogo.cena = null;
  const noite = iniciarSituacao(contextoDoJogo(jogo, dados), sit('noite-em-tolbana'));
  assert.ok(noite.paragrafos.some((p) => /sem saber quem escreveu/.test(p)));
});

test('a promessa da ferreira abre o veio de cristal, que só aparece enquanto ela vale', async () => {
  const jogo = await partidaDe('sword-art-online');
  irPara(jogo, dados, 'algade');
  const minerio = sit('minerio-cristalino');
  assert.equal(avaliarCondicao(minerio.quando, contextoDoJogo(jogo, dados)), false);
  const cena = iniciarSituacao(contextoDoJogo(jogo, dados), sit('a-ferreira'));
  assert.equal(cena.alvo.nome, 'Shinozaki Rika/Lisbeth');
  const i = sit('a-ferreira').escolhas.findIndex((e) => /Prometer/.test(e.texto));
  escolher(contextoDoJogo(jogo, dados), i);
  continuar(jogo, dados);
  assert.equal(avaliarCondicao({ promessa: 'minerio-da-lisbeth' }, contextoDoJogo(jogo, dados)), true);
  assert.equal(avaliarCondicao(minerio.quando, contextoDoJogo(jogo, dados)), true);
  irPara(jogo, dados, 'labirinto');
  iniciarSituacao(contextoDoJogo(jogo, dados), minerio);
  escolher(contextoDoJogo(jogo, dados), 0);
  terminarCena(jogo, []);
  const venceu = Object.values(jogo.relacoes).find((r) => r.nome === 'Shinozaki Rika/Lisbeth').afinidade >= 30;
  assert.equal(avaliarCondicao({ promessa: { chave: 'minerio-da-lisbeth', estado: 'cumprida' } }, contextoDoJogo(jogo, dados)), venceu);
});
