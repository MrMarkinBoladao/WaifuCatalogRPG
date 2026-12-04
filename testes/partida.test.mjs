import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe, flags } from './ajuda.mjs';
import {
  explorar, escolherNaCena, continuar, comecarSituacao, combateAutomatico, descansar, resumoDaBase, venderMembro,
  precoNaLoja, comprarNaLoja, ofertasDeMissao, aceitarOferta, exportarBuild, lerPartida, viajarPeloPortal, comprarPessoaDoBanco,
  irPara, seguirHistoria, resumoDaHistoria, migrarPartida, opcoesDaLoja, trocarNoGrupo,
} from '../fonte/jogo.js';
import { registrarCaptura, lancarCreditos } from '../fonte/escrita.js';
import { registrarEvento } from '../fonte/missoes.js';
import { abrirPortal } from '../fonte/viagem.js';
import { contextoDoJogo, escolhasDaCena, situacoesElegiveis } from '../fonte/situacoes.js';
import { efeitosDoGrupo, membrosDaPartida } from '../fonte/grupo.js';
import { VERSAO_DO_FORMATO } from '../fonte/regras.js';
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
  // Pessoa do banco pelo preço do tier (20), menos o Defense Rebate automático: Levy tem a tag
  // Stress, e a build tem Stress Defense (2 créditos de volta).
  const p = comprarPessoaDoBanco(jogo, dados, { nome: 'Levy McGarden', obra: 'Fairy Tail', tier: 5 });
  assert.ok(p.ok);
  assert.equal(p.custo, 18);
  assert.equal(saldo(jogo), 7);
  assert.ok(jogo.build.compras.find((c) => c.id === 'defenses/stress-defense').rebates.includes('Levy McGarden'));
});

test('Defense Rebates: entram sozinhos pelas tags; quem foi tirado à mão fica de fora', async () => {
  const jogo = await partidaDe('alvin');
  const linha = jogo.build.compras.find((c) => c.id === 'defenses/stress-defense');
  linha.rebatesTirados = ['Levy McGarden'];
  lancarCreditos(jogo, 'teste', 30);
  const p = comprarPessoaDoBanco(jogo, dados, { nome: 'Levy McGarden', obra: 'Fairy Tail', tier: 5 });
  assert.equal(p.custo, 20);
  assert.ok(!(linha.rebates || []).includes('Levy McGarden'));
  // Sem Stress, ninguém entra no desconto.
  const j2 = await partidaDe('alvin');
  lancarCreditos(j2, 'teste', 30);
  const p2 = comprarPessoaDoBanco(j2, dados, { nome: 'Lucy Heartfilia', obra: 'Fairy Tail', tier: 5 });
  assert.ok(p2.ok);
});

test('Talent Sharing: a loja lista os Talents da build que ainda não são de todos', async () => {
  const jogo = await partidaDe('alvin');
  lancarCreditos(jogo, 'teste', 100);
  const ts = () => opcoesDaLoja(jogo, dados, 'outros-perks').find((o) => o.id === 'outros-perks/talent-sharing');
  const antes = ts().escolha.opcoes.map((o) => o.valor);
  comprarNaLoja(jogo, dados, 'talents/athletic-talent');
  const depois = ts().escolha.opcoes.map((o) => o.valor);
  assert.ok(depois.includes('Athletic Talent') && !antes.includes('Athletic Talent'));
  assert.ok(comprarNaLoja(jogo, dados, 'outros-perks/talent-sharing', 'Athletic Talent').ok);
  assert.ok(!ts().escolha.opcoes.some((o) => o.valor === 'Athletic Talent'));
});

test('séquito: trocar direto quem está no grupo por quem está na reserva', async () => {
  const jogo = await partidaDe('alvin');
  lancarCreditos(jogo, 'teste', 500);
  for (const nome of ['Levy McGarden', 'Lucy Heartfilia', 'Wendy Marvell', 'Cana Alberona']) comprarPessoaDoBanco(jogo, dados, { nome, obra: 'Fairy Tail', tier: 5 });
  const ms = () => membrosDaPartida(jogo, dados);
  const grupo = ms().filter((m) => m.ativo && !m.ehContractor);
  const reserva = ms().filter((m) => !m.ativo);
  assert.ok(reserva.length && grupo.length);
  assert.ok(trocarNoGrupo(jogo, dados, reserva[0].chave, grupo[0].chave));
  assert.ok(ms().find((m) => m.chave === reserva[0].chave).ativo);
  assert.ok(!ms().find((m) => m.chave === grupo[0].chave).ativo);
  assert.ok(!trocarNoGrupo(jogo, dados, grupo[0].chave, 'contractor'));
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

// Resolve a cena atual escolhendo sempre a escolha de índice `preferida` (ou a primeira), lutando no automático.
function resolverCena(jogo, preferida = 0) {
  let guarda = 0;
  while (jogo.cena && guarda++ < 40) {
    if (jogo.cena.tipo === 'combate') combateAutomatico(jogo, dados);
    else if (jogo.cena.fase === 'escolha') {
      const es = escolhasDaCena(contextoDoJogo(jogo, dados));
      escolherNaCena(jogo, dados, (es.find((e) => e.indice === preferida) || es[0]).indice);
    } else continuar(jogo, dados);
  }
}

test('campanha de Touhou: os capítulos andam na ordem, cada um no lugar dele', async () => {
  const jogo = await partidaDe('argento-vampir');
  let h = resumoDaHistoria(jogo, dados);
  assert.equal(h.titulo, 'O Incidente da Névoa Escarlate');
  assert.equal(h.numero, 1);
  assert.ok(h.aqui && h.podeSeguir); // começa na Vila Humana
  // Fora do lugar do capítulo, a história não continua.
  irPara(jogo, dados, 'lago-da-nevoa');
  assert.equal(resumoDaHistoria(jogo, dados).podeSeguir, false);
  assert.throws(() => seguirHistoria(jogo, dados), /não continua aqui/);
  irPara(jogo, dados, 'vila-humana');
  // A sorte decide testes e lutas; quem falha tenta de novo, como uma pessoa jogando.
  for (let i = 0; i < 120 && !resumoDaHistoria(jogo, dados).concluida; i++) {
    h = resumoDaHistoria(jogo, dados);
    if (!h.aqui) irPara(jogo, dados, h.lugares[0].id);
    else if (!h.podeSeguir) {
      if (h.periodoCerto === 'noite') jogo.periodo = 2;
      else descansar(jogo, dados);
    } else {
      seguirHistoria(jogo, dados);
      resolverCena(jogo, i % 2);
      descansar(jogo, dados);
    }
  }
  const fim = resumoDaHistoria(jogo, dados);
  assert.equal(fim.concluida, true);
  assert.equal(flags(jogo)['nevoa-escarlate'], 6);
  assert.ok(jogo.diario.some((d) => d.texto.includes('capítulo concluído: A dona da mansão')));
});

test('lugares e períodos: a feira só acontece num mercado de dia; a noite só à noite', async () => {
  const jogo = await partidaDe('argento-vampir');
  const ids = () => situacoesElegiveis(contextoDoJogo(jogo, dados)).map((s) => s.id);
  // Vila Humana, de manhã: tem mercado; não tem emboscada (lugar seguro) nem noite tranquila.
  let e = ids();
  assert.ok(e.includes('geral/estrada/mercado-local'));
  assert.ok(!e.includes('geral/estrada/emboscada') && !e.includes('geral/estrada/noite-tranquila'));
  irPara(jogo, dados, 'lago-da-nevoa');
  jogo.periodo = 2;
  e = ids();
  assert.ok(!e.includes('geral/estrada/mercado-local'));
  assert.ok(e.includes('geral/estrada/noite-tranquila'));
  // Gensokyo não tem polícia: a patrulha nunca aparece.
  for (const l of resumoDaBase(jogo, dados).lugares) {
    irPara(jogo, dados, l.id);
    for (let p = 0; p < 3; p++) {
      jogo.periodo = p;
      assert.ok(!ids().includes('geral/estrada/patrulha'), 'patrulha em ' + l.id);
    }
  }
});

test('coerência: saudade de casa só fora do mundo da companion; corpo possuído só é reconhecido no mundo dele', async () => {
  const jogo = await partidaDe('argento-vampir'); // Kuzuha é de Tensei Kyuuketsuki, não de Touhou
  const vistas = new Set();
  for (let p = 0; p < 3; p++) {
    jogo.periodo = p;
    for (const s of situacoesElegiveis(contextoDoJogo(jogo, dados))) vistas.add(s.id);
  }
  assert.ok(vistas.has('sequito/companions/saudade-de-casa'));
  assert.ok(!vistas.has('sequito/companions/em-casa'));
  // O corpo da Argento é de outra obra: ninguém em Gensokyo a reconhece.
  assert.ok(!vistas.has('build/defenses-e-perks/memorias-do-corpo'));
  // RWBY com companions de RWBY: em casa, nada de saudade.
  const rwby = await partidaDe('rwby');
  const v2 = new Set(situacoesElegiveis(contextoDoJogo(rwby, dados)).map((s) => s.id));
  assert.ok(!v2.has('sequito/companions/saudade-de-casa'));
  assert.ok(v2.has('sequito/companions/em-casa'));
});

test('flags são de cada mundo; viajar não leva a história junto', async () => {
  const jogo = await partidaDe('argento-vampir');
  flags(jogo)['nevoa-escarlate'] = 3;
  const ctx = contextoDoJogo(jogo, dados);
  abrirPortal(jogo, ctx, efeitosDoGrupo(jogo, dados), 'missao');
  viajarPeloPortal(jogo, dados, 0);
  assert.equal(flags(jogo)['nevoa-escarlate'], undefined);
  assert.equal(Object.values(jogo.flags).find((f) => f['nevoa-escarlate'])['nevoa-escarlate'], 3);
});

test('partida gravada na versão anterior abre na nova sem perder nada', async () => {
  const jogo = await partidaDe('argento-vampir');
  const antiga = JSON.parse(JSON.stringify(jogo));
  delete antiga.versaoDoFormato;
  delete antiga.lugares;
  delete antiga.campanhas;
  delete antiga.periodo;
  antiga.flags = { 'nevoa-escarlate': 2, informado: 1 };
  antiga.acoesNoDia = 1;
  const nova = lerPartida(JSON.stringify(antiga));
  assert.equal(nova.versaoDoFormato, VERSAO_DO_FORMATO);
  assert.equal(nova.periodo, 1);
  assert.equal(flags(nova)['nevoa-escarlate'], 2);
  // A campanha reconhece o progresso das flags antigas no primeiro retorno à base.
  comecarSituacao(nova, dados, 'obras/touhou/historiadora');
  resolverCena(nova);
  assert.equal(resumoDaHistoria(nova, dados).numero, 3);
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

test('manhã, tarde e noite: três ações passam o dia; descansar cura tudo e acorda de manhã', async () => {
  const jogo = await partidaDe('alvin');
  assert.equal(resumoDaBase(jogo, dados).periodo, 'manha');
  explorar(jogo, dados);
  resolverCena(jogo);
  assert.ok(jogo.dia > 1 || resumoDaBase(jogo, dados).periodo === 'tarde');
  irPara(jogo, dados, 'estrada-de-fiore');
  explorar(jogo, dados);
  resolverCena(jogo);
  assert.ok(jogo.dia >= 2);
  descansar(jogo, dados);
  assert.equal(resumoDaBase(jogo, dados).periodo, 'manha');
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

test('missão sem envolvimento: o contractor fica fora da luta, e a tela sabe dizer por quê', async () => {
  const { quemFicaForaDaLuta } = await import('../fonte/jogo.js');
  const { localAtual } = await import('../fonte/leitura.js');
  const jogo = await partidaDe('alvin');
  assert.deepEqual(quemFicaForaDaLuta(jogo, dados), []);
  jogo.missoes = (jogo.missoes || []).concat({ id: 'x', situacao: 'andamento', local: localAtual(jogo.build).mundo, condicoes: ['semEnvolvimento'] });
  const fora = quemFicaForaDaLuta(jogo, dados);
  assert.equal(fora.length, 1);
  assert.match(fora[0].motivo, /No personal involvement/);
});
