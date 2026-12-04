// O contrato com a Company: os serviços (empréstimo, juros, dívida, devolução, recompra de
// Intensity) e a entrega das compras (Delivery Speed, Yeet). Puro: sem DOM.
// Regras em servicos-e-missoes.md e negociacoes-intensity.md da referência; como o RPG as
// aplica, em docs/design.md#o-contrato. Tudo o que mexe em crédito vira linha da build
// (empréstimos em `emprestimos`, o resto em `ajustes`), e o motor do Builder faz a conta.
import { resultadoDaBuild, chaveDaPessoa, localAtual, mundoEhDaObra } from './leitura.js';
import { lancarCreditos, PREFIXO_AJUSTE } from './escrita.js';
import { efeitosDoGrupo } from './grupo.js';
import { chaveDoMundo } from './mundo.js';
import { receberMissao, modeloDaMissao } from './missoes.js';
import { sortearDaLista } from './sorte.js';
import {
  JUROS_DO_EMPRESTIMO, JUROS_COM_DINHEIRO_MANDA, PERIODO_DE_JUROS, AVISO_DE_JUROS, CASTIGO_DA_OBRIGATORIA,
  CASTIGO_MINIMO, CATEGORIAS_DEVOLVIVEIS, TAXA_DE_DEVOLUCAO, PRAZO_DE_DEVOLUCAO_CHEIA, DIAS_PARA_RECOMPRA,
  precoDaRecompra, CASTIGO_DO_DIALOGO,
} from './regras.js';

export const MISSAO_DA_DIVIDA = 'cobranca-da-company';

// Campos do contrato na partida (formato 3).
export function estadoDoContrato(jogo) {
  if (!jogo.contrato) jogo.contrato = {};
  const c = jogo.contrato;
  if (!Array.isArray(c.recompras)) c.recompras = [];
  if (!c.pontosRecomprados) c.pontosRecomprados = 0;
  if (!c.pagoNoPeriodo) c.pagoNoPeriodo = 0;
  if (!c.semFiltro) c.semFiltro = {};
  if (!Array.isArray(jogo.entregas)) jogo.entregas = [];
  if (!jogo.compradas) jogo.compradas = {};
  return c;
}

export function clausulasDoJogo(jogo, dados) {
  return efeitosDoGrupo(jogo, dados).contrato;
}

// ---------------------------------------------------------------------------
// Empréstimo e juros (servicos-e-missoes.md#empréstimo)

function taxaDeJuros(contrato) {
  return contrato.dinheiroManda ? JUROS_COM_DINHEIRO_MANDA : JUROS_DO_EMPRESTIMO;
}

// Dia da próxima cobrança: a cada 30 dias, contados do dia 1.
export function proximaCobranca(dia) {
  return dia - ((dia - 1) % PERIODO_DE_JUROS) + PERIODO_DE_JUROS;
}

export function situacaoDoEmprestimo(jogo, dados) {
  const r = resultadoDaBuild(jogo, dados);
  const contrato = clausulasDoJogo(jogo, dados);
  const limite = r.resumo.limiteEmprestimoAtual == null ? 0 : r.resumo.limiteEmprestimoAtual;
  const devedor = Math.max(0, r.resumo.saldoDevedor || 0);
  const taxa = taxaDeJuros(contrato);
  return {
    limite,
    devedor,
    disponivel: Math.max(0, limite - devedor),
    acimaDoTeto: devedor > limite,
    taxa,
    proximaCobranca: proximaCobranca(jogo.dia),
    jurosPrevistos: Math.ceil(devedor * taxa),
    pagoNoPeriodo: estadoDoContrato(jogo).pagoNoPeriodo,
    semIsencao: !!contrato.jurosSemIsencao,
    saldo: r.conferencia.saldoFinal,
    divida: !!r.conferencia.divida,
  };
}

export function pegarEmprestimo(jogo, dados, valor) {
  const v = Math.trunc(Number(valor) || 0);
  if (v <= 0) return { ok: false, motivo: 'Diga quanto quer pegar.' };
  const s = situacaoDoEmprestimo(jogo, dados);
  if (s.acimaDoTeto) return { ok: false, motivo: 'O saldo devedor está acima do limite: nada de empréstimo novo até baixar.' };
  if (v > s.disponivel) return { ok: false, motivo: 'O limite permite pegar até ' + s.disponivel + ' créditos agora.' };
  jogo.build.emprestimos.push({ descricao: PREFIXO_AJUSTE + 'empréstimo, dia ' + jogo.dia, valor: v });
  return { ok: true, valor: v };
}

export function pagarEmprestimo(jogo, dados, valor) {
  const v = Math.trunc(Number(valor) || 0);
  if (v <= 0) return { ok: false, motivo: 'Diga quanto quer pagar.' };
  const s = situacaoDoEmprestimo(jogo, dados);
  if (v > s.devedor) return { ok: false, motivo: 'O saldo devedor é ' + s.devedor + '.' };
  if (v > s.saldo) return { ok: false, motivo: 'Créditos insuficientes.' };
  jogo.build.emprestimos.push({ descricao: PREFIXO_AJUSTE + 'pagamento, dia ' + jogo.dia, valor: -v });
  estadoDoContrato(jogo).pagoNoPeriodo += v;
  return { ok: true, valor: v };
}

// Cobrança dos juros, no dia certo. Os juros saem do saldo; sem crédito, entram no empréstimo;
// passando do limite, o excesso vira dívida. Devolve as mensagens.
function cobrarJuros(jogo, dados) {
  const msgs = [];
  const posicao = (jogo.dia - 1) % PERIODO_DE_JUROS;
  const s = situacaoDoEmprestimo(jogo, dados);
  if (posicao === PERIODO_DE_JUROS - AVISO_DE_JUROS && s.devedor > 0) {
    msgs.push('Aviso da Company: os juros do empréstimo (cerca de ' + s.jurosPrevistos + ' créditos) vencem em ' + AVISO_DE_JUROS + ' dias.');
  }
  if (posicao !== 0 || jogo.dia <= 1) return msgs;
  const c = estadoDoContrato(jogo);
  const pago = c.pagoNoPeriodo;
  c.pagoNoPeriodo = 0;
  if (s.devedor <= 0) return msgs;
  const juros = s.jurosPrevistos;
  if (!s.semIsencao && juros < pago / 2) {
    msgs.push('Sem juros este mês: o que você pagou do empréstimo passou do dobro dos juros.');
    return msgs;
  }
  const doSaldo = Math.min(juros, Math.max(0, s.saldo));
  const resto = juros - doSaldo;
  const noEmprestimo = Math.min(resto, Math.max(0, s.limite - s.devedor));
  const excesso = resto - noEmprestimo;
  if (noEmprestimo > 0) jogo.build.emprestimos.push({ descricao: PREFIXO_AJUSTE + 'juros no empréstimo, dia ' + jogo.dia, valor: noEmprestimo });
  lancarCreditos(jogo, 'juros do empréstimo, dia ' + jogo.dia, -(doSaldo + noEmprestimo + excesso));
  let msg = 'A Company cobrou ' + juros + ' créditos de juros';
  if (noEmprestimo) msg += ' (' + noEmprestimo + ' entraram no empréstimo)';
  if (excesso) msg += '; ' + excesso + ' passaram do limite e viraram dívida';
  msgs.push(msg + '.');
  return msgs;
}

// Cash Still Rules: o que se gastou do budget inicial vira empréstimo. A sobra do budget fica
// como crédito comum (o crédito não guarda de onde veio). Aplica uma vez só.
export function aplicarDinheiroManda(jogo, dados) {
  const c = estadoDoContrato(jogo);
  if (c.dinheiroMandaAplicado || !clausulasDoJogo(jogo, dados).dinheiroManda) return 0;
  const r = resultadoDaBuild(jogo, dados);
  const budget = r.conferencia.budgetInicial || 0;
  const devedorNaCriacao = Math.max(0, r.resumo.saldoDevedor || 0);
  const sobra = r.conferencia.saldoFinal - devedorNaCriacao;
  const gasto = Math.max(0, Math.min(budget, budget - sobra));
  c.dinheiroMandaAplicado = true;
  if (!gasto) return 0;
  jogo.build.emprestimos.push({ descricao: PREFIXO_AJUSTE + 'Cash Still Rules, budget inicial gasto', valor: gasto });
  lancarCreditos(jogo, 'Cash Still Rules: o budget gasto vira empréstimo', -gasto);
  return gasto;
}

// ---------------------------------------------------------------------------
// Dívida (servicos-e-missoes.md#dívida): sem compras, Bindings, Lures e Other Controls
// desligados (grupo.js) e uma missão obrigatória com castigo se falhar.

export function conferirDivida(ctx) {
  const msgs = [];
  if (!ctx.r.conferencia.divida) return msgs;
  if ((ctx.jogo.missoes || []).some((m) => m.modelo === MISSAO_DA_DIVIDA && m.situacao === 'andamento')) return msgs;
  if (!modeloDaMissao(ctx.dados, MISSAO_DA_DIVIDA)) return msgs;
  const m = receberMissao(ctx, MISSAO_DA_DIVIDA, 0);
  if (m) {
    m.obrigatoria = true;
    msgs.push('Você está com dívida: a Company desligou Bindings, Lures e Other Controls e mandou uma missão obrigatória, "' + m.titulo + '".');
  }
  return msgs;
}

// Missão obrigatória que falhou: castigo de 10% da dívida (no mínimo 10 créditos).
export function castigarObrigatoria(jogo, dados, m) {
  const saldo = resultadoDaBuild(jogo, dados).conferencia.saldoFinal;
  const castigo = Math.max(CASTIGO_MINIMO, Math.ceil(Math.abs(Math.min(0, saldo)) * CASTIGO_DA_OBRIGATORIA));
  lancarCreditos(jogo, 'castigo da missão obrigatória ' + m.titulo, -castigo);
  return 'A missão obrigatória falhou: a Company cobra mais ' + castigo + ' créditos.';
}

// ---------------------------------------------------------------------------
// Devolução (servicos-e-missoes.md#reembolso-e-devolução)

function avisosDeErroDe(r) {
  return new Set((r.avisos || []).filter((a) => a.etiqueta === 'ERRO').map((a) => a.texto));
}

function nomeDaOpcao(dados, id) {
  const cat = id.split('/')[0];
  const op = ((dados.categorias[cat] && dados.categorias[cat].opcoes) || []).find((o) => o.id === id);
  return op ? op.nome : id;
}

function simularSemACompra(jogo, dados, indice) {
  const antes = resultadoDaBuild(jogo, dados);
  const copia = { build: JSON.parse(JSON.stringify(jogo.build)) };
  const cp = copia.build.compras[indice];
  if ((cp.quantidade || 1) > 1) cp.quantidade -= 1;
  else copia.build.compras.splice(indice, 1);
  const depois = resultadoDaBuild(copia, dados);
  const errosAntes = avisosDeErroDe(antes);
  const erros = [...avisosDeErroDe(depois)].filter((t) => !errosAntes.has(t) && !/Saldo final negativo/.test(t));
  const pago = depois.conferencia.saldoFinal - antes.conferencia.saldoFinal;
  return { pago, erros, build: copia.build };
}

// Compras que se podem devolver agora: [{ indice, id, nome, escolha, pago, reembolso, motivo }].
export function opcoesDevolviveis(jogo, dados) {
  const out = [];
  (jogo.build.compras || []).forEach((cp, indice) => {
    if (!cp || !CATEGORIAS_DEVOLVIVEIS.includes(String(cp.id).split('/')[0])) return;
    const s = simularSemACompra(jogo, dados, indice);
    const item = { indice, id: cp.id, nome: nomeDaOpcao(dados, cp.id), escolha: (cp.escolha || []).join(', '), pago: s.pago, reembolso: Math.floor(s.pago * TAXA_DE_DEVOLUCAO) };
    if (s.erros.length) item.motivo = s.erros[0];
    else if (s.pago <= 0) item.motivo = 'Não houve pagamento a devolver (veio de graça).';
    out.push(item);
  });
  return out;
}

export function devolverOpcao(jogo, dados, indice) {
  const cp = (jogo.build.compras || [])[indice];
  if (!cp || !CATEGORIAS_DEVOLVIVEIS.includes(String(cp.id).split('/')[0])) return { ok: false, motivo: 'Essa compra não tem devolução.' };
  const s = simularSemACompra(jogo, dados, indice);
  if (s.erros.length) return { ok: false, motivo: s.erros[0] };
  if (s.pago <= 0) return { ok: false, motivo: 'Não houve pagamento a devolver.' };
  const reembolso = Math.floor(s.pago * TAXA_DE_DEVOLUCAO);
  const nome = nomeDaOpcao(dados, cp.id);
  jogo.build.compras = s.build.compras;
  lancarCreditos(jogo, 'devolução de ' + nome + ' (20% retido)', -(s.pago - reembolso));
  const k = (jogo.entregas || []).findIndex((e) => e.tipo === 'opcao' && e.id === cp.id);
  if (k >= 0) jogo.entregas.splice(k, 1);
  return { ok: true, nome, reembolso };
}

// Subject comprado: em até 14 dias, devolve o preço cheio; depois, 80%. Captura não se devolve
// (vende-se pelo app).
export function devolucaoDePessoa(jogo, dados, chave) {
  const i = (jogo.build.companions || []).findIndex((c) => chaveDaPessoa(c.nome, c.obra) === chave && (c.estado || 'no séquito') === 'no séquito');
  if (i < 0) return { pode: false, motivo: 'Essa pessoa não está no séquito.' };
  const c = jogo.build.companions[i];
  if (c.entrada !== 'compra') return { pode: false, motivo: 'Só se devolve quem foi comprado; captura se vende.' };
  const antes = resultadoDaBuild(jogo, dados).conferencia.saldoFinal;
  const copia = { build: JSON.parse(JSON.stringify(jogo.build)) };
  copia.build.companions.splice(i, 1);
  const pago = resultadoDaBuild(copia, dados).conferencia.saldoFinal - antes;
  estadoDoContrato(jogo);
  const dias = jogo.dia - (jogo.compradas[chave] || 1);
  const cheio = dias < PRAZO_DE_DEVOLUCAO_CHEIA;
  return { pode: pago > 0, indice: i, nome: c.nome, pago, cheio, reembolso: cheio ? pago : Math.floor(pago * TAXA_DE_DEVOLUCAO), motivo: pago > 0 ? '' : 'Não houve pagamento a devolver.' };
}

export function devolverPessoa(jogo, dados, chave) {
  const d = devolucaoDePessoa(jogo, dados, chave);
  if (!d.pode) return { ok: false, motivo: d.motivo };
  jogo.build.companions.splice(d.indice, 1);
  if (d.reembolso < d.pago) lancarCreditos(jogo, 'devolução de ' + d.nome + ' (20% retido)', -(d.pago - d.reembolso));
  delete jogo.membros[chave];
  delete jogo.compradas[chave];
  jogo.entregas = (jogo.entregas || []).filter((e) => !(e.tipo === 'pessoa' && e.chave === chave));
  return { ok: true, nome: d.nome, reembolso: d.reembolso, cheio: d.cheio };
}

// ---------------------------------------------------------------------------
// Recompra de Intensity (negociacoes-intensity.md#intensity-buybacks)

function pontosDaClausula(dados, id) {
  const op = ((dados.categorias.intensity && dados.categorias.intensity.opcoes) || []).find((o) => o.id === id);
  const ef = op && (op.efeitos || []).find((e) => e.tipo === 'intensity');
  return { nome: op ? op.nome : id, pontos: ef ? ef.valor : 0 };
}

// Só as cláusulas que o RPG aplica se recompram aqui: as que mudam o que a loja vende ficam com
// o Builder, que não sabe recomprar (a opção continua na build e a regra continua valendo).
function clausulaDoJogo(dados, id) {
  const def = ((dados.jogo && dados.jogo.efeitos && dados.jogo.efeitos.opcoes) || {})[id];
  return !!def && (def.efeitos || []).some((e) => e.tipo === 'clausula');
}

export function clausulasRecompraveis(jogo, dados) {
  const c = estadoDoContrato(jogo);
  const r = resultadoDaBuild(jogo, dados);
  const liberada = jogo.dia > DIAS_PARA_RECOMPRA;
  const out = [];
  for (const id of Object.keys(r.posse || {})) {
    if (!id.startsWith('intensity/') || c.recompras.includes(id) || !clausulaDoJogo(dados, id)) continue;
    const { nome, pontos } = pontosDaClausula(dados, id);
    if (pontos <= 0) continue;
    out.push({ id, nome, pontos, preco: precoDaRecompra(pontos, c.pontosRecomprados), liberada });
  }
  return out;
}

export function recomprarClausula(jogo, dados, id) {
  const item = clausulasRecompraveis(jogo, dados).find((x) => x.id === id);
  if (!item) return { ok: false, motivo: 'Essa cláusula não se recompra.' };
  if (!item.liberada) return { ok: false, motivo: 'A recompra só abre depois de ' + DIAS_PARA_RECOMPRA + ' dias de contrato.' };
  if (resultadoDaBuild(jogo, dados).conferencia.saldoFinal < item.preco) return { ok: false, motivo: 'Créditos insuficientes.' };
  const c = estadoDoContrato(jogo);
  lancarCreditos(jogo, 'recompra de Intensity: ' + item.nome, -item.preco);
  c.recompras.push(id);
  c.pontosRecomprados += item.pontos;
  return { ok: true, nome: item.nome, preco: item.preco };
}

// ---------------------------------------------------------------------------
// Entregas (Delivery Speed, Yeet)

// Registra a compra que ainda não chegou. pessoa: { chave, nome, obra, yeet }.
export function registrarEntrega(jogo, dados, ctx, item) {
  estadoDoContrato(jogo);
  const contrato = clausulasDoJogo(jogo, dados);
  if (item.tipo === 'pessoa' && (item.yeet || contrato.entregaDePessoa === 'yeet')) {
    const mapa = ctx.mapa;
    const outros = mapa.lugares.filter((l) => l.id !== ctx.lugar.id);
    const lugar = outros.length ? sortearDaLista(jogo.sorte, outros) : ctx.lugar;
    const e = { tipo: 'pessoa', chave: item.chave, nome: item.nome, obra: item.obra, chega: jogo.dia + Math.max(1, contrato.entrega), mundo: chaveDoMundo(ctx.local), lugar: lugar.id, nomeDoLugar: lugar.nome };
    jogo.entregas.push(e);
    return e;
  }
  if (!contrato.entrega) return null;
  const e = item.tipo === 'pessoa'
    ? { tipo: 'pessoa', chave: item.chave, nome: item.nome, obra: item.obra, chega: jogo.dia + contrato.entrega }
    : { tipo: 'opcao', id: item.id, nome: item.nome, chega: jogo.dia + contrato.entrega };
  jogo.entregas.push(e);
  return e;
}

function textoDaEntrega(e) {
  return e.tipo === 'pessoa' ? e.nome : e.nome || e.id;
}

// No começo de cada dia: o que chegou. Quem veio por Yeet espera num lugar do mundo.
function conferirEntregas(jogo) {
  const msgs = [];
  const ficam = [];
  for (const e of jogo.entregas || []) {
    if (e.chega > jogo.dia) ficam.push(e);
    else if (e.lugar) {
      if (!e.avisado) msgs.push(textoDaEntrega(e) + ' chegou por Yeet e está em ' + e.nomeDoLugar + ': vá até lá buscar.');
      e.avisado = true;
      ficam.push(e);
    } else msgs.push('Chegou a encomenda: ' + textoDaEntrega(e) + '.');
  }
  jogo.entregas = ficam;
  return msgs;
}

// Ao chegar num lugar: quem veio por Yeet e espera ali entra no séquito.
export function buscarEntregasAqui(jogo, local, lugarId) {
  const msgs = [];
  const k = chaveDoMundo(local);
  jogo.entregas = (jogo.entregas || []).filter((e) => {
    if (e.tipo !== 'pessoa' || !e.lugar || e.mundo !== k || e.lugar !== lugarId || e.chega > jogo.dia) return true;
    msgs.push(e.nome + ' estava em ' + e.nomeDoLugar + ', sem saber de nada. A tatuagem dormente acorda, e ' + e.nome + ' entra no séquito.');
    return false;
  });
  return msgs;
}

export function entregasPendentes(jogo) {
  return (jogo.entregas || []).map((e) => ({ ...e, texto: textoDaEntrega(e) }));
}

// ---------------------------------------------------------------------------
// Dialogue Randomizer e Interesting Times

export function liberarDialogo(jogo, local) {
  estadoDoContrato(jogo).semFiltro[chaveDoMundo(local)] = true;
}

// Castigo no teste social: com Dialogue Randomizer, quem não é do mundo fala absurdo até a
// barra do portal encher ali.
export function castigoDeDialogo(jogo, dados, contrato, membro, tipo) {
  if (tipo !== 'social' || !contrato.dialogo) return 0;
  const local = localAtual(jogo.build);
  if (((jogo.contrato && jogo.contrato.semFiltro) || {})[chaveDoMundo(local)]) return 0;
  const obra = membro.ehContractor ? membro.obraDoCorpo : membro.obra;
  if (obra && mundoEhDaObra(dados, local.mundo, obra)) return 0;
  return CASTIGO_DO_DIALOGO;
}

// O maior DR que o séquito já enfrentou (Interesting Times).
export function maiorDrVisitado(build) {
  let dr = Number(build.dr) || 1;
  for (const m of build.mundosVisitados || []) dr = Math.max(dr, Number(m.dr) || 1);
  return dr;
}

// ---------------------------------------------------------------------------
// Um dia novo: entregas, juros e dívida.

export function diaDoContrato(jogo, dados) {
  estadoDoContrato(jogo);
  return conferirEntregas(jogo).concat(cobrarJuros(jogo, dados));
}

// Para a tela: o contrato em linguagem de jogo.
export function resumoDoContrato(jogo, dados) {
  const g = efeitosDoGrupo(jogo, dados);
  const lista = g.lista.filter((x) => x.efeito.tipo === 'clausula');
  const vistas = new Set();
  const clausulas = [];
  for (const x of lista) {
    if (vistas.has(x.opcao)) continue;
    vistas.add(x.opcao);
    const def = ((dados.jogo.efeitos && dados.jogo.efeitos.opcoes) || {})[x.opcao];
    clausulas.push({ id: x.opcao, nome: x.nome, descricao: def ? def.descricao : '' });
  }
  return {
    clausulas,
    recompradas: estadoDoContrato(jogo).recompras.map((id) => pontosDaClausula(dados, id).nome),
    emprestimo: situacaoDoEmprestimo(jogo, dados),
    entregas: entregasPendentes(jogo),
    recompras: clausulasRecompraveis(jogo, dados),
    diasParaRecompra: Math.max(0, DIAS_PARA_RECOMPRA + 1 - jogo.dia),
  };
}
