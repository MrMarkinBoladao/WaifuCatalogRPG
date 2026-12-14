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

const OBRA = 'obras/fullmetal-alchemist/';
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
  const jogo = await partidaDe('fullmetal-alchemist', semente);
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

// Faz uma cena com teste até dar certo, trocando a semente (o teste da cena é sorte, a cadeia não).
async function ateDarCerto(preparar, deuCerto) {
  for (let semente = 1; semente <= 40; semente++) {
    const jogo = await partidaDe('fullmetal-alchemist', semente);
    if (preparar(jogo) && deuCerto(jogo)) return jogo;
  }
  assert.fail('nenhuma semente deu certo');
}


test('a build de Fullmetal Alchemist abre no mapa de Amestris, em Resembool', async () => {
  const jogo = await partidaDe('fullmetal-alchemist');
  const ctx = contextoDoJogo(jogo, dados);
  assert.equal(ctx.local.condicao, '');
  assert.equal(mapaDoMundo(dados, ctx.local).id, 'fullmetal-alchemist');
  assert.equal(ctx.lugar.id, 'resembool');
  assert.match(mapaDoMundo(dados, ctx.local).tema.clima, /igual valor/);
});

test('quem protege e conta a verdade decifra Marcoh, esvazia o Laboratório 5 e recusa a pedra', async () => {
  const { jogo, h, est } = await jogar([/Desmascarar o padre/, /Revistar o laboratório/, /pelos telhados sem ser visto/, /Quebrar a cifra/, /Libertar os prisioneiros/]);
  assert.equal(h.concluida, true);
  assert.ok(flags(jogo).principio >= 1, String(flags(jogo).principio));
  assert.ok(est.pulados.includes(4), 'a oferta de Lust devia ficar para trás');
  assert.ok(['troca-equivalente', 'caminho-proprio'].includes(est.fim), est.fim);
  assert.equal(fatosLembrados(jogo, { chave: 'segredo-da-pedra' }).length, 1);
});

test('quem vende silêncio e compra pesquisa recebe a oferta de Lust e vira aliado das sombras', async () => {
  const { jogo, h, est } = await jogar([/silêncio em troca de dinheiro/, /Comprar as anotações/, /Não se meter/, /Aceitar a oferta/, /Libertar os prisioneiros/]);
  assert.equal(h.concluida, true);
  assert.ok(est.pulados.includes(3), 'as anotações de Marcoh deviam ficar para trás');
  assert.ok(flags(jogo).principio <= -2, String(flags(jogo).principio));
  assert.equal(est.fim, 'aliado-das-sombras');
  assert.equal(h.final, 'Aliado das sombras');
});

test('quem guarda a pedra do Laboratório 5 tem o final do preço', async () => {
  const { est } = await jogar([/Desmascarar o padre/, /Revistar o laboratório/, /pelos telhados sem ser visto/, /Quebrar a cifra/, /Pegar a pedra/]);
  assert.equal(est.fim, 'o-preco');
});

test('no Promised Day a campanha não começa e Maes Hughes não aparece', async () => {
  const jogo = await partidaDe('fullmetal-alchemist');
  jogo.build.condicao = 'Brotherhood (Promised Day)';
  for (const v of jogo.build.mundosVisitados || []) v.condicao = 'Brotherhood (Promised Day)';
  const ctx = contextoDoJogo(jogo, dados);
  assert.equal(mapaDoMundo(dados, ctx.local).id, 'fullmetal-alchemist');
  assert.equal(avaliarCondicao(sit('o-amigo-de-farda').quando, ctx), false);
  assert.equal(resumoDaHistoria(jogo, dados), null);
});

test('Paninya, perdoada em Rush Valley, volta dias depois lembrando do perdão', async () => {
  const jogo = await ateDarCerto((j) => {
    irPara(j, dados, 'rush-valley');
    const cena = iniciarSituacao(contextoDoJogo(j, dados), sit('o-ladrao-de-relogios'));
    if (!cena) return false;
    assert.equal(cena.alvo.nome, 'Paninya');
    const i = sit('o-ladrao-de-relogios').escolhas.findIndex((e) => /Gritar que não precisa/.test(e.texto));
    escolher(contextoDoJogo(j, dados), i);
    continuar(j, dados);
    return true;
  }, (j) => estadoDaMemoria(j).pendentes.length === 1);
  const pend = estadoDaMemoria(jogo).pendentes;
  assert.equal(pend[0].situacao, OBRA + 'paninya-volta');
  jogo.dia = pend[0].ate;
  const volta = escolherPeloDiretor(contextoDoJogo(jogo, dados));
  assert.equal(volta.id, OBRA + 'paninya-volta');
  assert.equal(volta.categoria, 'consequencia');
  assert.equal(volta.alvo.nome, 'Paninya');
  assert.match(volta.retorno, /Paninya prometeu/);
  assert.ok(volta.paragrafos.some((p) => /Nenhum bolso desde aquele dia/.test(p)));
});

test('o trem salvo volta na conversa com Maes Hughes', async () => {
  const jogo = await ateDarCerto((j) => {
    irPara(j, dados, 'ferrovia');
    iniciarSituacao(contextoDoJogo(j, dados), sit('sequestro-no-trem'));
    const i = sit('sequestro-no-trem').escolhas.findIndex((e) => /Passar por cima/.test(e.texto));
    escolher(contextoDoJogo(j, dados), i);
    terminarCena(j, []);
    return true;
  }, (j) => fatosLembrados(j, { chave: 'trem-salvo' }).length === 1);
  irPara(jogo, dados, 'central');
  if (periodoAtual(jogo) === 'noite') descansar(jogo, dados);
  const cena = iniciarSituacao(contextoDoJogo(jogo, dados), sit('o-amigo-de-farda'));
  assert.equal(cena.alvo.nome, 'Maes Hughes');
  assert.ok(cena.paragrafos.some((p) => /relatório do trem sequestrado/.test(p)));
});

test('a promessa a Winry abre a busca da mola em Rush Valley, que a cumpre', async () => {
  const jogo = await ateDarCerto((j) => {
    const mola = sit('a-mola-de-aco-cromo');
    assert.equal(avaliarCondicao(mola.quando, contextoDoJogo(j, dados)), false);
    const cena = iniciarSituacao(contextoDoJogo(j, dados), sit('automail-quebrado'));
    assert.equal(cena.alvo.nome, 'Winry Rockbell');
    const i = sit('automail-quebrado').escolhas.findIndex((e) => /Prometer/.test(e.texto));
    escolher(contextoDoJogo(j, dados), i);
    continuar(j, dados);
    assert.equal(avaliarCondicao(mola.quando, contextoDoJogo(j, dados)), true);
    irPara(j, dados, 'rush-valley');
    iniciarSituacao(contextoDoJogo(j, dados), mola);
    const k = mola.escolhas.findIndex((e) => /Pedir indicação/.test(e.texto));
    escolher(contextoDoJogo(j, dados), k);
    terminarCena(j, []);
    return true;
  }, (j) => avaliarCondicao({ promessa: { chave: 'molas-da-winry', estado: 'cumprida' } }, contextoDoJogo(j, dados)));
  assert.equal(avaliarCondicao(sit('a-mola-de-aco-cromo').quando, contextoDoJogo(jogo, dados)), false);
});
