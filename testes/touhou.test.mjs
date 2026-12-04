// Gensokyo mais fundo: rotinas, o segundo arco da campanha, lugares e eventos que dependem da
// história, e o atalho para o capítulo cuja pessoa já está na build.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe, flags } from './ajuda.mjs';
import { irPara, resumoDaBase, resumoDaHistoria, seguirHistoria, escolherNaCena, continuar, combateAutomatico, descansar } from '../fonte/jogo.js';
import { contextoDoJogo, escolhasDaCena, situacaoElegivel } from '../fonte/situacoes.js';
import { candidatosDoBanco, candidatosDoAlvo, alvoDoRegistro } from '../fonte/inimigos.js';
import { relacaoCom } from '../fonte/situacoes.js';
import { chaveDoMundo, flagsDoMundo, ondeEstaPelaRotina, quemEstaAqui } from '../fonte/mundo.js';
import { eventosHoje } from '../fonte/reputacao.js';
import { conferirCampanha } from '../fonte/campanha.js';
import { registrarCaptura } from '../fonte/escrita.js';
import { acharNoBanco } from '../fonte/leitura.js';

const mapa = dados.jogo.mundos.find((m) => m.id === 'touhou');
const nomes = (lista) => lista.map((p) => p.nome);

function marcar(jogo, nome, valor) {
  flagsDoMundo(jogo, contextoDoJogo(jogo, dados).local)[nome] = valor;
}

// Dá por concluído o primeiro arco no dia de hoje.
function fecharPrimeiroArco(jogo) {
  const ctx = contextoDoJogo(jogo, dados);
  marcar(jogo, 'nevoa-escarlate', 6);
  jogo.campanhas = jogo.campanhas || {};
  jogo.campanhas[chaveDoMundo(ctx.local)] = { id: 'nevoa-escarlate', capitulo: 6, concluida: true, diaConcluida: jogo.dia, concluidas: [] };
}

function resolverCena(jogo, preferida = 0) {
  for (let g = 0; g < 30 && jogo.cena; g++) {
    if (jogo.cena.tipo === 'combate') combateAutomatico(jogo, dados);
    else if (jogo.cena.fase === 'escolha') {
      const es = escolhasDaCena(contextoDoJogo(jogo, dados));
      escolherNaCena(jogo, dados, (es.find((e) => e.indice === preferida) || es[0]).indice);
    } else continuar(jogo, dados);
  }
}

test('rotinas: quem está em outro lugar a esta hora não aparece aqui; rotina: true pede só quem está', async () => {
  const jogo = await partidaDe('argento-vampir'); // começa na Vila Humana, de manhã
  jogo.periodo = 0;
  assert.equal(ondeEstaPelaRotina(mapa, 'Hakurei Reimu', 'vila-humana', 'manha'), 'longe');
  assert.equal(ondeEstaPelaRotina(mapa, 'Kamishirasawa Keine', 'vila-humana', 'manha'), 'aqui');
  assert.equal(ondeEstaPelaRotina(mapa, 'Letty Whiterock', 'vila-humana', 'manha'), null); // sem rotina: pode estar em qualquer lugar
  let ctx = contextoDoJogo(jogo, dados);
  const todos = nomes(candidatosDoBanco({ tierMin: 1, tierMax: 10 }, ctx, { dr: 5 }));
  assert.ok(!todos.includes('Hakurei Reimu'));
  assert.ok(todos.includes('Kamishirasawa Keine'));
  const daRotina = nomes(candidatosDoBanco({ rotina: true }, ctx, { dr: 5 }));
  assert.ok(daRotina.length && daRotina.every((n) => quemEstaAqui(mapa, 'vila-humana', 'manha').includes(n)));
  // Cena sorteada que pede a pessoa pelo nome, ou alguém já conhecido, também respeita a rotina;
  // só o capítulo da campanha vai atrás dela onde estiver.
  assert.deepEqual(nomes(candidatosDoBanco({ nome: 'Hakurei Reimu' }, ctx, { dr: 5 })), []);
  assert.deepEqual(nomes(candidatosDoAlvo({ nome: 'Hakurei Reimu', obra: 'Touhou' }, ctx, { dr: 5 })), []);
  assert.deepEqual(nomes(candidatosDoAlvo({ nome: 'Hakurei Reimu', obra: 'Touhou' }, { ...ctx, ignorarRotina: true }, { dr: 5 })), ['Hakurei Reimu']);
  relacaoCom(jogo, alvoDoRegistro(acharNoBanco(dados, 'Hakurei Reimu', 'Touhou'))).afinidade = 10;
  assert.ok(!nomes(candidatosDoAlvo({ relacao: true }, ctx, { dr: 5 })).includes('Hakurei Reimu'));
  // À tarde, Reimu desce à vila.
  jogo.periodo = 1;
  ctx = contextoDoJogo(jogo, dados);
  assert.ok(nomes(candidatosDoBanco({ rotina: true }, ctx, { dr: 5 })).includes('Hakurei Reimu'));
  assert.ok(nomes(candidatosDoAlvo({ relacao: true }, ctx, { dr: 5 })).includes('Hakurei Reimu'));
  assert.ok(resumoDaBase(jogo, dados).aquiAgora.includes('Hakurei Reimu'));
});

test('Hakugyokurou só aparece no mapa quando a história chega lá', async () => {
  const jogo = await partidaDe('argento-vampir');
  const ids = () => resumoDaBase(jogo, dados).lugares.map((l) => l.id);
  assert.ok(ids().includes('mayohiga'));
  assert.ok(!ids().includes('hakugyokurou'));
  assert.throws(() => irPara(jogo, dados, 'hakugyokurou'), /Ainda não há caminho/);
  marcar(jogo, 'primavera', 3);
  assert.ok(ids().includes('hakugyokurou'));
  irPara(jogo, dados, 'hakugyokurou');
  assert.equal(resumoDaBase(jogo, dados).lugar.id, 'hakugyokurou');
});

test('o hanami só acontece depois que a primavera volta', async () => {
  const jogo = await partidaDe('argento-vampir');
  jogo.dia = 25;
  assert.ok(!eventosHoje(mapa, 25, contextoDoJogo(jogo, dados)).some((e) => e.id === 'hanami'));
  marcar(jogo, 'primavera', 5);
  const ctx = contextoDoJogo(jogo, dados);
  assert.ok(eventosHoje(mapa, 25, ctx).some((e) => e.id === 'hanami'));
  assert.ok(eventosHoje(mapa, 26, ctx).some((e) => e.id === 'hanami')); // dura dois dias
  assert.ok(!eventosHoje(mapa, 27, ctx).some((e) => e.id === 'hanami'));
  irPara(jogo, dados, 'santuario-hakurei');
  const sit = dados.jogo.situacoes.find((s) => s.id === 'obras/touhou/hanami-no-santuario');
  assert.ok(situacaoElegivel(sit, contextoDoJogo(jogo, dados)));
});

test('segundo arco: começa dias depois do primeiro e vai até a cerejeira, com Hakugyokurou no caminho', async () => {
  const jogo = await partidaDe('argento-vampir', 11);
  fecharPrimeiroArco(jogo);
  let h = resumoDaHistoria(jogo, dados);
  assert.equal(h.titulo, 'O Incidente da Névoa Escarlate');
  assert.equal(h.concluida, true);
  jogo.dia += 5;
  h = resumoDaHistoria(jogo, dados);
  assert.equal(h.titulo, 'A Primavera Roubada');
  assert.equal(h.numero, 1);
  assert.equal(h.capitulo, 'Neve fora de época');
  // Quem perde o duelo tenta conversar na vez seguinte, como uma pessoa jogando.
  let tentativas = 0;
  for (let i = 0; i < 200 && !resumoDaHistoria(jogo, dados).concluida; i++) {
    h = resumoDaHistoria(jogo, dados);
    if (!h.aqui) irPara(jogo, dados, h.lugares[0].id);
    else if (!h.podeSeguir) {
      if (h.periodoCerto === 'noite') jogo.periodo = 2;
      else descansar(jogo, dados);
    } else {
      seguirHistoria(jogo, dados);
      resolverCena(jogo, tentativas++ % 2);
      descansar(jogo, dados);
    }
  }
  const fim = resumoDaHistoria(jogo, dados);
  assert.equal(fim.titulo, 'A Primavera Roubada');
  assert.equal(fim.concluida, true);
  assert.equal(flags(jogo).primavera, 5);
  assert.ok(jogo.diario.some((d) => d.texto.includes('capítulo concluído: A cerejeira que não deve florescer')));
});

test('capítulo de quem já está no séquito: a história segue por outro caminho, sem travar', async () => {
  const jogo = await partidaDe('argento-vampir');
  const cirno = acharNoBanco(dados, 'Cirno', 'Touhou');
  assert.equal(registrarCaptura(jogo, dados, { nome: cirno.nome, obra: 'Touhou', tier: cirno.tier }).ok, true);
  marcar(jogo, 'nevoa-escarlate', 1);
  conferirCampanha(contextoDoJogo(jogo, dados));
  let h = resumoDaHistoria(jogo, dados);
  assert.equal(h.capitulo, 'O lago das fadas');
  irPara(jogo, dados, 'lago-da-nevoa');
  jogo.periodo = 0;
  h = resumoDaHistoria(jogo, dados);
  assert.equal(h.podeSeguir, true);
  const cena = seguirHistoria(jogo, dados);
  assert.equal(cena.id, 'geral/campanha/do-lado-do-grupo');
  assert.equal(cena.alvo.nome, 'Cirno');
  assert.equal(cena.titulo, 'O lago das fadas');
  resolverCena(jogo, 0);
  assert.equal(flags(jogo)['nevoa-escarlate'], 2);
  assert.equal(resumoDaHistoria(jogo, dados).capitulo, 'O portão');
});

test('capítulo de quem foi vendida: outra cena, com teste, e a história também segue', async () => {
  const jogo = await partidaDe('argento-vampir');
  const cirno = acharNoBanco(dados, 'Cirno', 'Touhou');
  registrarCaptura(jogo, dados, { nome: cirno.nome, obra: 'Touhou', tier: cirno.tier });
  jogo.build.companions.find((c) => c.nome === cirno.nome).estado = 'vendida';
  marcar(jogo, 'nevoa-escarlate', 1);
  conferirCampanha(contextoDoJogo(jogo, dados));
  irPara(jogo, dados, 'lago-da-nevoa');
  jogo.periodo = 0;
  for (let i = 0; i < 30 && (flags(jogo)['nevoa-escarlate'] || 0) < 2; i++) {
    const cena = seguirHistoria(jogo, dados);
    assert.equal(cena.id, 'geral/campanha/fora-da-historia');
    resolverCena(jogo, 0);
    jogo.periodo = 0;
  }
  assert.equal(flags(jogo)['nevoa-escarlate'], 2);
});
