import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe, flags } from './ajuda.mjs';
import { irPara, resumoDaHistoria, seguirHistoria, escolherNaCena, continuar, combateAutomatico, descansar, comecarSituacao } from '../fonte/jogo.js';
import { contextoDoJogo, escolhasDaCena } from '../fonte/situacoes.js';
import { chaveDoMundo, mapaDoMundo, lugarAtual } from '../fonte/mundo.js';
import { localAtual } from '../fonte/leitura.js';
import { consequenciasProntas, fatosLembrados } from '../fonte/memoria.js';
import { escolherPeloDiretor } from '../fonte/diretor.js';

// Resolve a cena atual (lutas no automático), escolhendo pela lista de padrões.
function resolverCena(jogo, padroes = []) {
  for (let g = 0; g < 30 && jogo.cena; g++) {
    if (jogo.cena.tipo === 'combate') combateAutomatico(jogo, dados);
    else if (jogo.cena.fase === 'escolha') {
      const es = escolhasDaCena(contextoDoJogo(jogo, dados));
      const e = padroes.map((p) => es.find((x) => p.test(x.texto))).find(Boolean) || es[0];
      escolherNaCena(jogo, dados, e.indice);
    } else continuar(jogo, dados);
  }
}

// Joga a campanha inteira escolhendo, em cada cena, a primeira escolha que casa com um padrão.
async function jogar(padroes) {
  const jogo = await partidaDe('bleach');
  for (let i = 0; i < 300 && !resumoDaHistoria(jogo, dados).concluida; i++) {
    const h = resumoDaHistoria(jogo, dados);
    if (!h.aqui) irPara(jogo, dados, h.lugares[0].id);
    else if (!h.podeSeguir && h.periodoCerto !== 'noite') descansar(jogo, dados);
    else {
      if (h.periodoCerto === 'noite') jogo.periodo = 2; // o Hollow só aparece de noite
      seguirHistoria(jogo, dados);
      resolverCena(jogo, padroes);
    }
  }
  const est = jogo.campanhas[chaveDoMundo(localAtual(jogo.build))];
  return { jogo, h: resumoDaHistoria(jogo, dados), est };
}

const INVASORES = [/Esconder a Shinigami/, /Aceitar o teste/, /canhão de Shiba/, /pelos esgotos/, /Parar a ave/];
const REUS = [/Tirar os vivos/, /avise a Soul Society/, /portão oeste/, /Ajudar a 4ª Divisão/, /Revelar diante/];

test('a build de Bleach cai no mapa de Karakura e da Soul Society (Standard)', async () => {
  const jogo = await partidaDe('bleach');
  const mapa = mapaDoMundo(dados, localAtual(jogo.build));
  assert.equal(mapa.id, 'bleach');
  assert.equal(lugarAtual(jogo, dados).id, 'karakura');
});

test('quem entra pela força atravessa o Seireitei como invasor', async () => {
  const { jogo, h, est } = await jogar(INVASORES);
  assert.equal(h.concluida, true);
  assert.ok(flags(jogo).rebeldia >= 2, String(flags(jogo).rebeldia));
  assert.ok(est.pulados.includes(4), 'a audiência devia ficar para trás');
  assert.equal(est.fim, 'invasores-lendarios');
});

test('quem pede passagem vira réu, acha a câmara vazia e termina com outro fim', async () => {
  const { jogo, h, est } = await jogar(REUS);
  assert.equal(h.concluida, true);
  assert.ok(flags(jogo).rebeldia <= 0, String(flags(jogo).rebeldia));
  assert.ok(est.pulados.includes(3), 'a invasão devia ficar para trás');
  assert.ok(flags(jogo)['pista-de-aizen'], 'a 4ª Divisão devia levar o grupo à câmara');
  assert.ok(['a-verdade', 'aliados-do-gotei'].includes(est.fim), est.fim);
});

test('quem prometeu proteger alguém em Karakura volta a encontrar essa pessoa, e o Hollow', async () => {
  const jogo = await partidaDe('bleach');
  jogo.periodo = 0;
  const cena = comecarSituacao(jogo, dados, 'obras/bleach/alguem-me-segue');
  assert.ok(cena && cena.alvo);
  const alvo = cena.alvo;
  resolverCena(jogo, [/Prometer acompanhar/]);
  assert.equal(fatosLembrados(jogo, { chave: 'vigia-prometida' }).length, 1);
  const local = contextoDoJogo(jogo, dados).local;
  jogo.dia += 7; // último dia da validade: a volta é certa
  jogo.periodo = 0;
  assert.equal(consequenciasProntas(jogo, local).length, 1);
  const volta = escolherPeloDiretor(contextoDoJogo(jogo, dados));
  assert.equal(volta.id, 'obras/bleach/o-que-seguia');
  assert.equal(volta.alvo.nome, alvo.nome);
  assert.match(JSON.stringify(volta.paragrafos), /o grupo prometeu, e o grupo veio/);
  assert.match(volta.retorno, /ainda não apareceu/);
});

test('o capitão da 13ª lembra a noite do Hollow em Karakura', async () => {
  const { jogo } = await jogar(INVASORES);
  irPara(jogo, dados, 'seireitei');
  jogo.periodo = 0;
  const cena = comecarSituacao(jogo, dados, 'obras/bleach/cha-na-13a');
  assert.ok(cena);
  assert.match(JSON.stringify(cena.paragrafos), /Agradece, antes de qualquer outra coisa/);
  const es = escolhasDaCena(contextoDoJogo(jogo, dados));
  assert.ok(es.some((e) => /Contar o que o grupo viu/.test(e.texto)));
});
