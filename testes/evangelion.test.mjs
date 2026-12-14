import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe, flags } from './ajuda.mjs';
import { irPara, resumoDaHistoria, seguirHistoria, escolherNaCena, continuar, combateAutomatico, descansar } from '../fonte/jogo.js';
import { contextoDoJogo, escolhasDaCena, iniciarSituacao } from '../fonte/situacoes.js';
import { chaveDoMundo, mapaDoMundo, mudarDeLugar } from '../fonte/mundo.js';
import { localAtual } from '../fonte/leitura.js';
import { avaliarCondicao } from '../fonte/condicoes.js';
import { estadoDaMemoria, fatosLembrados } from '../fonte/memoria.js';
import { escolherPeloDiretor } from '../fonte/diretor.js';

const OBRA = 'obras/evangelion/';

// Termina a cena atual escolhendo, em cada escolha, a primeira cujo texto casa com algum padrão.
function terminarCena(jogo, padroes = []) {
  for (let g = 0; g < 30 && jogo.cena; g++) {
    if (jogo.cena.tipo === 'combate') combateAutomatico(jogo, dados);
    else if (jogo.cena.fase === 'escolha') {
      const es = escolhasDaCena(contextoDoJogo(jogo, dados));
      const e = padroes.map((p) => es.find((x) => p.test(x.texto))).find(Boolean) || es[0];
      escolherNaCena(jogo, dados, e.indice);
    } else continuar(jogo, dados);
  }
}

// Joga a campanha inteira escolhendo pelos padrões (na ordem); sem nenhum, a primeira escolha.
async function jogar(padroes, semente = 7) {
  const jogo = await partidaDe('evangelion', semente);
  for (let i = 0; i < 300 && !resumoDaHistoria(jogo, dados).concluida; i++) {
    const h = resumoDaHistoria(jogo, dados);
    if (!h.aqui) irPara(jogo, dados, h.lugares[0].id);
    else if (!h.podeSeguir) descansar(jogo, dados);
    else {
      seguirHistoria(jogo, dados);
      terminarCena(jogo, padroes);
    }
  }
  const est = jogo.campanhas[chaveDoMundo(localAtual(jogo.build))];
  return { jogo, h: resumoDaHistoria(jogo, dados), est };
}

const texto = (x) => (typeof x === 'string' ? x : x.texto);

test('Evangelion, main series: a build carrega o mapa de Tóquio-3, e as outras condições usam o genérico', async () => {
  const jogo = await partidaDe('evangelion');
  const ctx = contextoDoJogo(jogo, dados);
  assert.equal(ctx.mapa.id, 'evangelion');
  assert.equal(ctx.lugar.id, 'tokyo-3');
  assert.equal(ctx.mapa.lugares.filter((l) => l.escondido).length, 1);
  assert.ok(mapaDoMundo(dados, { mundo: 'Evangelion', condicao: 'End of Evangelion' }).generico);
});

test('quem confia na NERV e tira gente do caminho passa por Matsushiro e termina como guardião de Tóquio-3', async () => {
  const { jogo, h, est } = await jogar([/Levar a família/, /Contar a verdade/, /Esvaziar as vilas/, /Tirar a equipe/, /Segurar os corredores/]);
  assert.equal(h.concluida, true);
  assert.ok(flags(jogo).civis >= 3, String(flags(jogo).civis));
  assert.ok(est.pulados.includes(4), 'a rota de Kaji devia ficar para trás');
  assert.equal(est.fim, 'guardioes-de-toquio-3');
});

test('quem foge do interrogatório desce com Kaji e termina sabendo demais', async () => {
  const { jogo, h, est } = await jogar([/Subir num prédio/, /Esperar a troca de guarda/, /Manter os transformadores/, /Descer com/, /Levar um piloto/]);
  assert.equal(h.concluida, true);
  assert.ok(flags(jogo).verdade >= 2, String(flags(jogo).verdade));
  assert.ok(est.pulados.includes(3), 'a rota de Matsushiro devia ficar para trás');
  assert.equal(est.fim, 'quem-sabe-demais');
  assert.ok(fatosLembrados(jogo, { chave: 'a-figura-na-cruz' }).length >= 1);
});

test('quem sai do Geofront antes do fim tem o final longe da batalha', async () => {
  const { est, h } = await jogar([/Levar a família/, /Contar a verdade/, /Esvaziar as vilas/, /Tirar a equipe/, /Sair do Geofront/]);
  assert.equal(est.fim, 'longe-do-geofront');
  assert.equal(h.final, 'Longe do Geofront');
});

test('a fita de Kensuke volta dias depois, com ele avisando quem o ajudou', async () => {
  const jogo = await partidaDe('evangelion');
  mudarDeLugar(jogo, dados, 'escola');
  const sit = dados.jogo.situacoes.find((s) => s.id === OBRA + 'kensuke-e-a-camera');
  const cena = iniciarSituacao(contextoDoJogo(jogo, dados), sit);
  assert.ok(cena && cena.alvo);
  const alvo = cena.alvo;
  terminarCena(jogo, [/esconder a fita/]);
  assert.equal(fatosLembrados(jogo, { chave: 'fita-do-kensuke' }).length, 1);
  const [p] = estadoDaMemoria(jogo).pendentes;
  assert.equal(p.situacao, OBRA + 'a-fita-volta');
  jogo.dia = p.ate;
  const volta = escolherPeloDiretor(contextoDoJogo(jogo, dados));
  assert.equal(volta.id, OBRA + 'a-fita-volta');
  assert.equal(volta.alvo.chave, alvo.chave);
  assert.ok(volta.paragrafos.some((x) => /Veio avisar/.test(texto(x))));
});

test('a representante de turma lembra do abrigo do Terceiro Anjo', async () => {
  const jogo = await partidaDe('evangelion');
  seguirHistoria(jogo, dados);
  terminarCena(jogo, [/Levar a família/]);
  assert.ok(fatosLembrados(jogo, { chave: 'abrigo-do-terceiro-anjo' }).length >= 1);
  mudarDeLugar(jogo, dados, 'tokyo-3'); // à tarde, Hikari já saiu da escola
  const sit = dados.jogo.situacoes.find((s) => s.id === OBRA + 'a-representante-de-turma');
  const cena = iniciarSituacao(contextoDoJogo(jogo, dados), sit);
  assert.ok(cena.paragrafos.some((x) => /grupo do abrigo/.test(texto(x))));
});

test('o envelope da horta de Kaji chega às mãos da Misato', async () => {
  const jogo = await partidaDe('evangelion');
  mudarDeLugar(jogo, dados, 'nerv');
  const horta = dados.jogo.situacoes.find((s) => s.id === OBRA + 'horta-do-kaji');
  assert.ok(iniciarSituacao(contextoDoJogo(jogo, dados), horta));
  terminarCena(jogo, [/Aceitar entregar/]);
  const entrega = dados.jogo.situacoes.find((s) => s.id === OBRA + 'entrega-do-envelope');
  assert.ok(iniciarSituacao(contextoDoJogo(jogo, dados), entrega));
  terminarCena(jogo, [/Entregar o envelope fechado/]);
  assert.equal(avaliarCondicao({ promessa: { chave: 'envelope-do-kaji', estado: 'cumprida' } }, contextoDoJogo(jogo, dados)), true);
});
