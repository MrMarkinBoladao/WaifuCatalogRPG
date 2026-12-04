import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe } from './ajuda.mjs';
import {
  descansar, pedirEmprestimo, quitarEmprestimo, devolverNaLoja, devolverMembro, recomprarIntensity, comprarNaLoja,
  comprarPessoaDoBanco, desistirDaMissao, irPara, exportarBuild, lerPartida, resumoDaBase, abrirPortalAgora, novaPartida,
} from '../fonte/jogo.js';
import { lerBuild } from '../fonte/jogo.js';
import { textoDaBuild } from './ajuda.mjs';
import {
  situacaoDoEmprestimo, opcoesDevolviveis, devolucaoDePessoa, clausulasRecompraveis, aplicarDinheiroManda, liberarDialogo,
  entregasPendentes, maiorDrVisitado,
} from '../fonte/contrato.js';
import { registrarCaptura, lancarCreditos } from '../fonte/escrita.js';
import { efeitosDoGrupo, efeitosDaBuild, membrosDaPartida } from '../fonte/grupo.js';
import { contextoDoJogo, quemTenta } from '../fonte/situacoes.js';
import { abrirPortal, barraDoPortalAtiva } from '../fonte/viagem.js';
import { registrarMundo } from '../fonte/escrita.js';
import { localAtual, chaveDaPessoa } from '../fonte/leitura.js';
import { VERSAO_DO_FORMATO } from '../fonte/regras.js';
import { calcular } from '../vendor/builder/fonte/motor.js';
import { importarEConferir } from '../vendor/builder/fonte/texto.js';

const conta = (jogo) => calcular(jogo.build, dados);
const saldo = (jogo) => conta(jogo).conferencia.saldoFinal;
const devedor = (jogo) => conta(jogo).resumo.saldoDevedor;

// Troca uma opção de Intensity por outra (da mesma categoria, para não mexer no resto).
function trocarIntensity(jogo, sai, entra) {
  jogo.build.intensity = jogo.build.intensity.filter((id) => id !== sai);
  if (entra) jogo.build.intensity.push(entra);
}

function pularPara(jogo, dia) {
  jogo.dia = dia;
  jogo.periodo = 0;
}

test('empréstimo: limite do Builder, pegar e pagar viram linhas que o Builder relê', async () => {
  const jogo = await partidaDe('alvin');
  const s0 = situacaoDoEmprestimo(jogo, dados);
  assert.equal(s0.limite, 200);
  assert.equal(s0.devedor, 0);
  assert.ok(pedirEmprestimo(jogo, dados, 150).ok);
  assert.equal(saldo(jogo), 150);
  assert.equal(devedor(jogo), 150);
  const demais = pedirEmprestimo(jogo, dados, 100);
  assert.ok(!demais.ok);
  assert.match(demais.motivo, /até 50/);
  assert.ok(quitarEmprestimo(jogo, dados, 50).ok);
  assert.equal(saldo(jogo), 100);
  assert.equal(devedor(jogo), 100);
  assert.ok(!quitarEmprestimo(jogo, dados, 500).ok);
  // A build exportada volta igual no Builder, sem erro.
  const { estado, avisos } = importarEConferir(exportarBuild(jogo, dados), dados);
  assert.ok(!avisos.some((a) => a.etiqueta === 'ERRO'), JSON.stringify(avisos));
  assert.equal(calcular(estado, dados).resumo.saldoDevedor, 100);
});

test('juros: aviso 7 dias antes, cobrança a cada 30 dias; Interest Enforced tira a isenção', async () => {
  const jogo = await partidaDe('alvin'); // tem Interest Enforced
  pedirEmprestimo(jogo, dados, 100);
  pularPara(jogo, 23);
  const aviso = descansar(jogo, dados); // dia 24
  assert.ok(aviso.some((m) => /vencem em 7 dias/.test(m)), aviso.join(' | '));
  quitarEmprestimo(jogo, dados, 60); // devedor 40, juros 5, pago 60: haveria isenção
  pularPara(jogo, 30);
  const msgs = descansar(jogo, dados); // dia 31
  assert.ok(msgs.some((m) => /cobrou 5 créditos de juros/.test(m)), msgs.join(' | '));
  assert.equal(saldo(jogo), 100 - 60 - 5);

  // Sem Interest Enforced (trocada por outra cláusula de +1), o mês sai sem juros.
  const outro = await partidaDe('alvin');
  trocarIntensity(outro, 'intensity/interest-enforced', 'intensity/dialogue-randomizer');
  const base = saldo(outro);
  pedirEmprestimo(outro, dados, 100);
  quitarEmprestimo(outro, dados, 60);
  pularPara(outro, 30);
  const m2 = descansar(outro, dados);
  assert.ok(m2.some((m) => /Sem juros este mês/.test(m)), m2.join(' | '));
  assert.equal(saldo(outro), base + 40);
});

test('juros sem crédito entram no empréstimo; acima do limite viram dívida', async () => {
  const jogo = await partidaDe('alvin');
  pedirEmprestimo(jogo, dados, 200);
  lancarCreditos(jogo, 'gasto de teste', -200); // saldo 0, devedor no limite
  pularPara(jogo, 30);
  const msgs = descansar(jogo, dados);
  assert.ok(msgs.some((m) => /25 passaram do limite e viraram dívida/.test(m)), msgs.join(' | '));
  assert.equal(saldo(jogo), -25);
  assert.ok(conta(jogo).conferencia.divida);

  const outro = await partidaDe('alvin');
  pedirEmprestimo(outro, dados, 100);
  lancarCreditos(outro, 'gasto de teste', -100);
  pularPara(outro, 30);
  descansar(outro, dados);
  assert.equal(devedor(outro), 113);
  assert.equal(saldo(outro), 0);
});

test('dívida: Company desliga Bindings, recusa compras e manda missão obrigatória com castigo', async () => {
  const jogo = await partidaDe('alvin');
  assert.ok(efeitosDoGrupo(jogo, dados).captura.some((c) => c.opcao.startsWith('bindings/')));
  lancarCreditos(jogo, 'gasto de teste', -50);
  const msgs = descansar(jogo, dados);
  assert.ok(msgs.some((m) => /missão obrigatória/.test(m)), msgs.join(' | '));
  assert.ok(!efeitosDoGrupo(jogo, dados).captura.some((c) => c.opcao.startsWith('bindings/')));
  const m = jogo.missoes.find((x) => x.obrigatoria);
  assert.ok(m);
  assert.ok(!jogo.ofertas.some((o) => o.modelo === 'cobranca-da-company'));
  assert.throws(() => desistirDaMissao(jogo, m.id), /não se abandona/);
  assert.ok(!comprarNaLoja(jogo, dados, 'talents/athletic-talent').ok);
  // O prazo passa: a missão falha e a dívida cresce 10% (mínimo 10).
  pularPara(jogo, m.prazo);
  const fim = descansar(jogo, dados);
  assert.ok(fim.some((x) => /cobra mais 10 créditos/.test(x)), fim.join(' | '));
  assert.equal(saldo(jogo), -60);
  // Com a dívida ainda aberta, vem outra cobrança.
  assert.ok(jogo.missoes.filter((x) => x.obrigatoria && x.situacao === 'andamento').length === 1);
});

test('devolução de opção: 80% do que foi pago; origem e Heritage não aparecem', async () => {
  const jogo = await partidaDe('alvin');
  const lista = opcoesDevolviveis(jogo, dados);
  assert.ok(lista.length > 0);
  assert.ok(lista.every((x) => !x.id.startsWith('heritages/') && !x.id.startsWith('origens/')));
  const martial = lista.find((x) => x.id === 'talents/martial-talent');
  assert.ok(martial && !martial.motivo, JSON.stringify(martial));
  const r = devolverNaLoja(jogo, dados, martial.indice);
  assert.ok(r.ok);
  assert.equal(r.reembolso, Math.floor(martial.pago * 0.8));
  assert.equal(saldo(jogo), r.reembolso);
  assert.ok(!efeitosDaBuild(jogo, dados).some((e) => e.opcao === 'talents/martial-talent'));
  // A raiz de uma binding com expansão não sai sozinha (o Builder acusa o requisito).
  const exportada = importarEConferir(exportarBuild(jogo, dados), dados);
  assert.ok(!exportada.avisos.some((a) => a.etiqueta === 'ERRO'));
});

test('devolução de pessoa: preço cheio em 14 dias, 80% depois; captura não se devolve', async () => {
  const jogo = await partidaDe('alvin');
  pedirEmprestimo(jogo, dados, 200);
  const p = { nome: 'Erza Scarlet', obra: 'Fairy Tail', tier: 7 };
  const compra = comprarPessoaDoBanco(jogo, dados, p);
  assert.ok(compra.ok, JSON.stringify(compra));
  const chave = chaveDaPessoa(p.nome, p.obra);
  const d1 = devolucaoDePessoa(jogo, dados, chave);
  assert.ok(d1.pode && d1.cheio);
  assert.equal(d1.reembolso, compra.custo);
  pularPara(jogo, 20);
  const d2 = devolucaoDePessoa(jogo, dados, chave);
  assert.ok(!d2.cheio);
  assert.equal(d2.reembolso, Math.floor(compra.custo * 0.8));
  const antes = saldo(jogo);
  const r = devolverMembro(jogo, dados, chave);
  assert.ok(r.ok);
  assert.equal(saldo(jogo), antes + d2.reembolso);
  assert.ok(!jogo.build.companions.some((c) => c.nome === 'Erza Scarlet'));
  registrarCaptura(jogo, dados, { nome: 'Lucy Heartfilia', obra: 'Fairy Tail', tier: 6 });
  assert.ok(!devolucaoDePessoa(jogo, dados, 'lucy heartfilia|fairy tail').pode);
});

test('Delivery Speed: com Neither Rain, a compra só vale no dia seguinte', async () => {
  const jogo = await partidaDe('alvin');
  trocarIntensity(jogo, 'intensity/same-day-shipping', 'intensity/neither-rain-nor-sleet-nor-snow');
  pedirEmprestimo(jogo, dados, 100);
  const r = comprarNaLoja(jogo, dados, 'talents/athletic-talent');
  assert.ok(r.ok && r.entrega, JSON.stringify(r));
  assert.ok(!efeitosDaBuild(jogo, dados).some((e) => e.opcao === 'talents/athletic-talent'));
  assert.equal(resumoDaBase(jogo, dados).entregas.length, 1);
  const msgs = descansar(jogo, dados);
  assert.ok(msgs.some((m) => /Chegou a encomenda: Athletic Talent/.test(m)), msgs.join(' | '));
  assert.ok(efeitosDaBuild(jogo, dados).some((e) => e.opcao === 'talents/athletic-talent'));
});

test('Submissive and Yeetable: a pessoa comprada chega solta num lugar do mundo e é preciso buscá-la', async () => {
  const jogo = await partidaDe('alvin');
  jogo.build.intensity.push('intensity/submissive-and-yeetable'); // Intensity maior, budget menor
  lancarCreditos(jogo, 'teste', 300);
  const p = { nome: 'Erza Scarlet', obra: 'Fairy Tail', tier: 7 };
  const r = comprarPessoaDoBanco(jogo, dados, p);
  assert.ok(r.ok && r.yeet && r.entrega && r.entrega.lugar, JSON.stringify(r));
  assert.equal(jogo.build.companions.find((c) => c.nome === 'Erza Scarlet').perk, 'yeet');
  assert.ok(!membrosDaPartida(jogo, dados).some((m) => m.nome === 'Erza Scarlet'));
  const avisos = descansar(jogo, dados);
  assert.ok(avisos.some((m) => /chegou por Yeet/.test(m)), avisos.join(' | '));
  const chegada = irPara(jogo, dados, r.entrega.lugar);
  assert.ok(chegada.some((m) => /entra no séquito/.test(m)), chegada.join(' | '));
  assert.ok(membrosDaPartida(jogo, dados).some((m) => m.nome === 'Erza Scarlet'));
  assert.equal(entregasPendentes(jogo).length, 0);
});

test('Only Followers: captura e compra entram como follower; No Bindings tira a captura por binding', async () => {
  const jogo = await partidaDe('alvin');
  jogo.build.intensity.push('intensity/only-followers');
  registrarCaptura(jogo, dados, { nome: 'Lucy Heartfilia', obra: 'Fairy Tail', tier: 6 });
  assert.equal(jogo.build.companions.find((c) => c.nome === 'Lucy Heartfilia').papel, 'follower');
  const outro = await partidaDe('alvin');
  outro.build.intensity.push('intensity/no-bindings');
  assert.ok(!efeitosDoGrupo(outro, dados).captura.some((c) => c.opcao.startsWith('bindings/')));
});

test('Defenses: Resistance Only tira a imunidade; No Defenses desliga tudo', async () => {
  const jogo = await partidaDe('alvin'); // Stress Defense x2
  assert.equal(efeitosDoGrupo(jogo, dados).defesas.cl, 2);
  jogo.build.intensity.push('intensity/resistance-only');
  assert.equal(efeitosDoGrupo(jogo, dados).defesas.cl, 1);
  trocarIntensity(jogo, 'intensity/resistance-only', 'intensity/no-defenses');
  assert.deepEqual(efeitosDoGrupo(jogo, dados).defesas, {});
});

test('Interesting Times: mundo novo vem com o maior DR já visitado', async () => {
  const jogo = await partidaDe('alvin');
  registrarMundo(jogo, { mundo: 'Teste Alto', condicao: '', dr: 9 });
  registrarMundo(jogo, { mundo: jogo.build.mundo, condicao: jogo.build.condicao, dr: jogo.build.dr });
  assert.equal(maiorDrVisitado(jogo.build), 9);
  const ctx = contextoDoJogo(jogo, dados);
  const p = abrirPortal(jogo, ctx, efeitosDoGrupo(jogo, dados), 'portal');
  assert.ok(p.opcoes.filter((o) => !o.visitado).every((o) => o.dr >= 9));
});

test('Dialogue Randomizer: -2 no teste social de quem não é do mundo, até a barra encher', async () => {
  const jogo = await partidaDe('alvin');
  const antes = quemTenta(contextoDoJogo(jogo, dados), 'social').valor;
  trocarIntensity(jogo, 'intensity/interest-enforced', 'intensity/dialogue-randomizer');
  const ctx = contextoDoJogo(jogo, dados);
  const q = quemTenta(ctx, 'social');
  assert.equal(q.valor, antes - 2);
  // Alguém de Fairy Tail no séquito fala sem o filtro (social é só do contractor, então o castigo
  // some quando a barra enche).
  liberarDialogo(jogo, localAtual(jogo.build));
  assert.equal(quemTenta(contextoDoJogo(jogo, dados), 'social').valor, antes);
});

test('New Worlds: Delayed tem barra no mundo de partida mesmo sem Exit Stage Left; Limited em todo mundo; Open abre à vontade', async () => {
  const jogo = await partidaDe('alvin');
  const g = efeitosDoGrupo(jogo, dados);
  const temESL = g.viagem.includes('portal');
  // Tira o Exit Stage Left para ver a regra da barra.
  const semESL = { ...g, viagem: g.viagem.filter((v) => v !== 'portal') };
  const partida = localAtual(jogo.build);
  assert.equal(barraDoPortalAtiva(jogo, partida, semESL), true);
  assert.equal(barraDoPortalAtiva(jogo, { mundo: 'Outro', condicao: '', dr: 3 }, semESL), false);
  const limitada = { ...semESL, contrato: { ...semESL.contrato, exploracao: 'limitada' } };
  assert.equal(barraDoPortalAtiva(jogo, { mundo: 'Outro', condicao: '', dr: 3 }, limitada), true);
  const aberta = { ...semESL, contrato: { ...semESL.contrato, exploracao: 'aberta' } };
  assert.equal(barraDoPortalAtiva(jogo, partida, aberta), false);
  // Open Exploration com Exit Stage Left: o portal abre quando quiser.
  if (temESL) {
    trocarIntensity(jogo, 'intensity/delayed-exploration', 'intensity/open-exploration');
    assert.ok(resumoDaBase(jogo, dados).portalAVontade);
    assert.ok(abrirPortalAgora(jogo, dados));
  }
});

test('Cash Still Rules: o budget inicial gasto vira empréstimo, com juros de 20%', async () => {
  const { estado } = await lerBuild(textoDaBuild('alvin'), dados);
  estado.intensity = estado.intensity.filter((id) => id !== 'intensity/interest-enforced' && id !== 'intensity/twilight-zone');
  estado.intensity.push('intensity/cash-still-rules');
  const r0 = calcular(estado, dados);
  const jogo = novaPartida(estado, dados, { semente: 3, agora: new Date('2026-12-01T12:00:00Z') });
  const gasto = r0.conferencia.budgetInicial - r0.conferencia.saldoFinal;
  assert.ok(gasto > 0);
  assert.equal(devedor(jogo), gasto);
  assert.equal(saldo(jogo), r0.conferencia.saldoFinal);
  assert.equal(situacaoDoEmprestimo(jogo, dados).taxa, 0.2);
  assert.equal(aplicarDinheiroManda(jogo, dados), 0); // só uma vez
});

test('recompra de Intensity: só depois de 180 dias, 500 por ponto em escada, e a cláusula deixa de valer', async () => {
  const jogo = await partidaDe('alvin');
  jogo.build.intensity.push('intensity/resistance-only');
  const it = clausulasRecompraveis(jogo, dados).find((x) => x.id === 'intensity/resistance-only');
  assert.equal(it.preco, 500);
  assert.ok(!it.liberada);
  assert.ok(!recomprarIntensity(jogo, dados, 'intensity/resistance-only').ok);
  pularPara(jogo, 181);
  lancarCreditos(jogo, 'teste', 2000);
  assert.ok(recomprarIntensity(jogo, dados, 'intensity/resistance-only').ok);
  assert.equal(efeitosDoGrupo(jogo, dados).defesas.cl, 2);
  // O próximo ponto custa 1.000.
  const prox = clausulasRecompraveis(jogo, dados).find((x) => x.id === 'intensity/interesting-times');
  assert.equal(prox.preco, 1000);
});

test('partida do formato 2 abre na versão atual sem perder o período', async () => {
  const jogo = await partidaDe('alvin');
  const antiga = JSON.parse(JSON.stringify(jogo));
  antiga.versaoDoFormato = 2;
  antiga.periodo = 2;
  delete antiga.contrato;
  delete antiga.entregas;
  delete antiga.compradas;
  const nova = lerPartida(JSON.stringify(antiga));
  assert.equal(nova.versaoDoFormato, VERSAO_DO_FORMATO);
  assert.equal(nova.periodo, 2);
  assert.deepEqual(nova.entregas, []);
  assert.deepEqual(nova.contrato.recompras, []);
});
