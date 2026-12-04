import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe } from './ajuda.mjs';
import {
  explorar, escolherNaCena, continuar, comecarSituacao, combateAutomatico, descansar, resumoDaBase, venderMembro,
  precoNaLoja, comprarNaLoja, ofertasDeMissao, aceitarOferta, exportarBuild, lerPartida, viajarPeloPortal, comprarPessoaDoBanco,
} from '../fonte/jogo.js';
import { registrarCaptura, lancarCreditos } from '../fonte/escrita.js';
import { registrarEvento } from '../fonte/missoes.js';
import { abrirPortal } from '../fonte/viagem.js';
import { contextoDoJogo, escolhasDaCena } from '../fonte/situacoes.js';
import { efeitosDoGrupo } from '../fonte/grupo.js';
import { calcular } from '../vendor/builder/fonte/motor.js';
import { importarEConferir } from '../vendor/builder/fonte/texto.js';
import { gravarPartida, listarPartidas, abrirPartidaGuardada, apagarPartida, codigoDaPartida, lerCodigoDaPartida } from '../fonte/gravacao.js';

const saldo = (jogo) => calcular(jogo.build, dados).conferencia.saldoFinal;

test('partida nova marca o chargen como encerrado e oferece missões', async () => {
  const jogo = await partidaDe('alvin');
  assert.equal(jogo.build.chargenEncerrado, true);
  assert.equal(jogo.dia, 1);
  assert.ok(jogo.ofertas.length > 0);
  assert.equal(resumoDaBase(jogo, dados).creditos, 0);
});

test('captura: o motor do Builder paga pela Intensity (100%/0% do Alvin)', async () => {
  const jogo = await partidaDe('alvin');
  const r = registrarCaptura(jogo, dados, { nome: 'Lucy Heartfilia', obra: 'Fairy Tail', tier: 6 });
  assert.ok(r.ok);
  // Intensity 5 com 100%/0%: 80% de 50 = 40 na captura.
  assert.equal(r.ganho, 40);
  assert.equal(saldo(jogo), 40);
  assert.ok(!registrarCaptura(jogo, dados, { nome: 'Lucy Heartfilia', obra: 'Fairy Tail', tier: 6 }).ok);
  // Venda: 0% na venda.
  const v = venderMembro(jogo, dados, 'lucy heartfilia|fairy tail');
  assert.ok(v.ok);
  assert.equal(v.ganho, 0);
});

test('loja: o preço é o do motor, e sem créditos não compra', async () => {
  const jogo = await partidaDe('alvin');
  assert.equal(precoNaLoja(jogo, dados, 'talents/athletic-talent').pode, false);
  lancarCreditos(jogo, 'teste', 30);
  const s = precoNaLoja(jogo, dados, 'talents/athletic-talent');
  assert.equal(s.custo, 5);
  assert.ok(s.pode);
  const r = comprarNaLoja(jogo, dados, 'talents/athletic-talent');
  assert.ok(r.ok);
  assert.equal(saldo(jogo), 25);
  // Comprar de novo um Talent de compra única não muda nada.
  assert.equal(precoNaLoja(jogo, dados, 'talents/athletic-talent').pode, false);
  // Pessoa do banco pelo preço do tier.
  const p = comprarPessoaDoBanco(jogo, dados, { nome: 'Levy McGarden', obra: 'Fairy Tail', tier: 5 });
  assert.ok(p.ok);
  assert.equal(p.custo, 20);
  assert.equal(saldo(jogo), 5);
});

test('missão: aceita vira andamento na build; concluída, o Builder paga', async () => {
  const jogo = await partidaDe('alvin');
  const of = ofertasDeMissao(jogo, dados);
  const alvo = of.find((m) => m.objetivos.every((o) => o.tipo === 'explorar' || o.tipo === 'vencer')) || of[0];
  const { missao } = aceitarOferta(jogo, alvo.id);
  const linha = jogo.build.missoes.find((m) => m.nome === missao.nomeNaBuild);
  assert.equal(linha.situacao, 'andamento');
  assert.equal(saldo(jogo), 0);
  for (const o of missao.objetivos) {
    for (let i = 0; i < (o.quantidade || 1); i++) {
      if (o.tipo === 'explorar') registrarEvento(jogo, { tipo: 'exploracao', local: missao.local });
      if (o.tipo === 'vencer') registrarEvento(jogo, { tipo: 'vitoria', tierMax: 10, local: missao.local });
      if (o.tipo === 'capturar') registrarEvento(jogo, { tipo: 'captura', tier: 10, obra: 'Fairy Tail', local: missao.local });
      if (o.tipo === 'teste') registrarEvento(jogo, { tipo: 'teste', teste: (o.filtro || {}).tipo, sucesso: true, local: missao.local });
    }
  }
  assert.equal(missao.situacao, 'concluida');
  assert.equal(linha.situacao, undefined);
  assert.equal(saldo(jogo), missao.recompensa);
});

test('viagem: o mundo novo entra em Mundos visitados', async () => {
  const jogo = await partidaDe('alvin');
  const ctx = contextoDoJogo(jogo, dados);
  abrirPortal(jogo, ctx, efeitosDoGrupo(jogo, dados), 'missao');
  const destino = viajarPeloPortal(jogo, dados, 0);
  assert.ok(destino);
  assert.equal(jogo.build.mundosVisitados.at(-1).mundo, destino.mundo);
  assert.ok(Math.abs(destino.dr - 5) <= 1);
  assert.equal(resumoDaBase(jogo, dados).local.mundo, destino.mundo);
});

test('a build exportada abre no Builder com o mesmo saldo', async () => {
  const jogo = await partidaDe('argento-vampir');
  registrarCaptura(jogo, dados, { nome: 'Hong Meiling', obra: 'Touhou', tier: 7 });
  lancarCreditos(jogo, 'Ruínas', 12);
  const txt = exportarBuild(jogo, dados);
  assert.ok(txt.includes('Chargen: encerrado'));
  assert.ok(txt.includes('Hong Meiling'));
  assert.ok(txt.includes('RPG: Ruínas'));
  const { estado } = importarEConferir(txt, dados);
  assert.equal(calcular(estado, dados).conferencia.saldoFinal, saldo(jogo));
});

test('cadeia de Touhou: as flags levam do portão à dona da mansão', async () => {
  const jogo = await partidaDe('argento-vampir');
  comecarSituacao(jogo, dados, 'obras/touhou/nevoa-escarlate');
  escolherNaCena(jogo, dados, 0);
  assert.equal(jogo.flags['nevoa-escarlate'], 1);
  continuar(jogo, dados);
  comecarSituacao(jogo, dados, 'obras/touhou/portao');
  assert.equal(jogo.cena.alvo.nome, 'Hong Meiling');
  // Conversar até passar (a sorte decide; tenta de novo se falhar).
  let tentativas = 0;
  while (jogo.flags['nevoa-escarlate'] < 2 && tentativas++ < 20) {
    if (!jogo.cena) comecarSituacao(jogo, dados, 'obras/touhou/portao');
    escolherNaCena(jogo, dados, 2);
    continuar(jogo, dados);
  }
  assert.equal(jogo.flags['nevoa-escarlate'], 2);
  jogo.cena = null;
  const ctx = contextoDoJogo(jogo, dados);
  assert.ok(ctx.jogo.flags['nevoa-escarlate'] === 2);
  comecarSituacao(jogo, dados, 'obras/touhou/biblioteca');
  assert.equal(jogo.cena.alvo.nome, 'Patchouli Knowledge');
});

test('situação com combate: Lutar! começa a luta e o resultado volta para a cena', async () => {
  const jogo = await partidaDe('alvin');
  comecarSituacao(jogo, dados, 'geral/estrada/emboscada');
  const es = escolhasDaCena(contextoDoJogo(jogo, dados));
  escolherNaCena(jogo, dados, es[0].indice);
  assert.equal(jogo.cena.pendente.tipo, 'combate');
  continuar(jogo, dados);
  assert.equal(jogo.cena.tipo, 'combate');
  combateAutomatico(jogo, dados);
  assert.equal(jogo.cena.tipo, 'situacao');
  assert.ok(['vitoria', 'derrota', 'fuga'].includes(jogo.cena.fimDoCombate));
  const r = continuar(jogo, dados);
  assert.equal(r.tipo, 'base');
  assert.equal(jogo.cena, null);
});

test('explorar três vezes passa o dia; descansar cura tudo', async () => {
  const jogo = await partidaDe('alvin');
  for (let i = 0; i < 3; i++) {
    explorar(jogo, dados);
    let guarda = 0;
    while (jogo.cena && guarda++ < 30) {
      if (jogo.cena.tipo === 'combate') combateAutomatico(jogo, dados);
      else if (jogo.cena.fase === 'escolha') escolherNaCena(jogo, dados, escolhasDaCena(contextoDoJogo(jogo, dados))[0].indice);
      else continuar(jogo, dados);
    }
  }
  assert.ok(jogo.dia >= 2);
  descansar(jogo, dados);
  for (const m of resumoDaBase(jogo, dados).membros) assert.equal(m.pv, m.atributos.pvMax);
});

test('gravação: guardar, listar, abrir, apagar e levar por código', async () => {
  const m = new Map();
  const armazem = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
  const jogo = await partidaDe('alvin');
  explorar(jogo, dados);
  gravarPartida(armazem, jogo);
  assert.equal(listarPartidas(armazem).length, 1);
  const aberta = abrirPartidaGuardada(armazem, jogo.id);
  assert.deepEqual(aberta.build, jogo.build);
  assert.equal(aberta.sorte.s, jogo.sorte.s);
  const cod = await codigoDaPartida(jogo);
  assert.ok(cod.startsWith('WCRPG1.'));
  const volta = await lerCodigoDaPartida(cod);
  assert.deepEqual(volta, JSON.parse(JSON.stringify(jogo)));
  apagarPartida(armazem, jogo.id);
  assert.equal(listarPartidas(armazem).length, 0);
  assert.throws(() => lerPartida('{"formato":"outro"}'), /não é uma partida/);
});
