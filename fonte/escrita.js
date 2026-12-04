// Tudo o que o jogo muda na build passa por aqui: créditos ganhos ou gastos fora do catálogo,
// capturas, vendas, compras, missões e mundos novos. Cada mudança vira uma linha que o Builder
// entende, e o motor do Builder faz a conta (docs/design.md#princípios).
import { normalizarNome } from '../vendor/builder/fonte/motor.js';
import { resultadoDaBuild, chaveDaPessoa, acharNoBanco } from './leitura.js';
import { efeitosDoGrupo, pessoasDaBuild } from './grupo.js';
import { vinculoAoMenos } from './regras.js';

// Only Followers (e as cláusulas mais restritas): todo subject entra como follower.
export function papelDeEntrada(jogo, dados, papel = 'companion') {
  return vinculoAoMenos(efeitosDoGrupo(jogo, dados).contrato, 'followers') ? 'follower' : papel;
}

export const PREFIXO_AJUSTE = 'RPG: ';

function saldo(jogo, dados) {
  return resultadoDaBuild(jogo, dados).conferencia.saldoFinal;
}

// Créditos ganhos (valor > 0) ou gastos (valor < 0) fora do catálogo: Specific credit modifiers.
// Lançamentos seguidos com a mesma descrição se somam numa linha só.
export function lancarCreditos(jogo, descricao, valor) {
  const v = Math.round(Number(valor) || 0);
  if (!v) return 0;
  const desc = PREFIXO_AJUSTE + String(descricao || 'evento').replace(/[|\r\n]+/g, ' ').trim();
  const aj = jogo.build.ajustes || (jogo.build.ajustes = []);
  const ultimo = aj[aj.length - 1];
  if (ultimo && ultimo.descricao === desc) ultimo.valor += v;
  else aj.push({ descricao: desc, valor: v });
  return v;
}

// A pessoa já está (ou esteve) no séquito?
export function estaNaBuild(jogo, nome, obra) {
  const n = normalizarNome(nome);
  const o = normalizarNome(obra || '');
  return (jogo.build.companions || []).some((c) => normalizarNome(c.nome) === n && (!o || !c.obra || normalizarNome(c.obra) === o));
}

export function estaNoSequito(jogo, nome, obra) {
  const n = normalizarNome(nome);
  const o = normalizarNome(obra || '');
  return (jogo.build.companions || []).some(
    (c) => (c.estado || 'no séquito') === 'no séquito' && normalizarNome(c.nome) === n && (!o || !c.obra || normalizarNome(c.obra) === o)
  );
}

// Captura: a pessoa entra como companion com entrada `captura`. O motor do Builder paga o
// valor de captura pela Intensity. Devolve { ok, ganho, motivo }.
// Figurante (Capturing Extras): a linha leva o papel figurante, e o motor do Builder paga 5% do
// preço na captura e nada na venda.
export function registrarCaptura(jogo, dados, { nome, obra, tier, papel = 'companion' }) {
  if (estaNaBuild(jogo, nome, obra)) return { ok: false, motivo: nome + ' já está na build.' };
  const b = acharNoBanco(dados, nome, obra);
  const t = tier != null && tier !== '' ? tier : b ? b.tier : 1;
  const antes = saldo(jogo, dados);
  jogo.build.companions.push({ nome, obra: obra || (b ? b.obra : ''), tier: t, entrada: 'captura', papel: papel === 'figurante' ? 'figurante' : papelDeEntrada(jogo, dados, papel), estado: 'no séquito' });
  preencherRebates(jogo.build, dados);
  const ganho = saldo(jogo, dados) - antes;
  const chave = chaveDaPessoa(nome, obra);
  if (jogo.relacoes[chave]) jogo.relacoes[chave].capturada = true;
  return { ok: true, ganho };
}

// Venda pelo app da Company: o estado vira `vendida` e o motor paga a venda.
export function venderCompanion(jogo, dados, chave) {
  const c = (jogo.build.companions || []).find((x) => chaveDaPessoa(x.nome, x.obra) === chave && (x.estado || 'no séquito') === 'no séquito');
  if (!c) return { ok: false, motivo: 'Essa pessoa não está no séquito.' };
  const antes = saldo(jogo, dados);
  c.estado = 'vendida';
  const ganho = saldo(jogo, dados) - antes;
  delete jogo.membros[chave];
  return { ok: true, ganho, nome: c.nome };
}

// Novo mundo: entra em Mundos visitados (o último é o atual).
export function registrarMundo(jogo, { mundo, condicao, dr }) {
  jogo.build.mundosVisitados = jogo.build.mundosVisitados || [];
  jogo.build.mundosVisitados.push({ mundo, condicao: condicao || '', dr: Number(dr) || 1 });
}

// ---------------------------------------------------------------------------
// Compras da loja. O preço é a diferença de saldo que o motor calcula com a compra.

function avisosDeErro(r) {
  return (r.avisos || []).filter((a) => a.etiqueta === 'ERRO').map((a) => a.texto);
}

// ---------------------------------------------------------------------------
// Defense Rebates automáticos: cada pessoa do séquito com a tag de uma Defense dá o desconto nela
// (a mesma regra que a interface do Builder marca pelas tags; o motor faz a conta e respeita os
// tetos). Quem o jogador tirou de propósito (`rebatesTirados`) fica de fora. Devolve as pessoas
// adicionadas: [{ nome, defesa }].
export function preencherRebates(build, dados) {
  if ((build.intensity || []).includes('intensity/defense-rebates-disabled')) return [];
  const tags = (dados.jogo && dados.jogo.tags && dados.jogo.tags.tags) || {};
  const defesas = (dados.categorias.defenses && dados.categorias.defenses.opcoes) || [];
  const siglaDa = {};
  for (const op of defesas) {
    const s = Object.keys(tags).find((k) => tags[k].nome + ' Defense' === op.nome);
    if (s && (op.descontos || []).some((d) => d.tipo === 'porMembro')) siglaDa[op.id] = s;
  }
  const naBuild = new Set((build.companions || []).filter((c) => (c.estado || 'no séquito') === 'no séquito' && (c.papel || 'companion') !== 'figurante').map((c) => normalizarNome(c.nome)));
  const origem = build.origem && build.origem.id;
  const contractorDa = origem !== 'origens/walk-in' && (build.tierContractor || ['origens/possess', 'origens/substitute'].includes(origem));
  const pessoas = pessoasDaBuild(build, dados).filter((p) => (p.ehContractor ? contractorDa : naBuild.has(normalizarNome(p.nome))));
  const novos = [];
  for (const c of build.compras || []) {
    const sigla = siglaDa[c.id];
    if (!sigla) continue;
    const ja = new Set([].concat(c.rebates || []).map((n) => normalizarNome(n)));
    const tirados = new Set([].concat(c.rebatesTirados || []).map((n) => normalizarNome(n)));
    const op = defesas.find((o) => o.id === c.id);
    for (const p of pessoas) {
      if (!(p.tags || []).includes(sigla)) continue;
      const nome = p.ehContractor ? 'contractor' : p.nome;
      const n = normalizarNome(nome);
      if (ja.has(n) || tirados.has(n) || (p.ehContractor && tirados.has(normalizarNome(p.nome)))) continue;
      c.rebates = [].concat(c.rebates || [], nome);
      ja.add(n);
      novos.push({ nome: p.nome, defesa: op.nome });
    }
  }
  return novos;
}

function aplicarCompra(build, id, escolha) {
  const esc = escolha == null || escolha === '' ? [] : Array.isArray(escolha) ? escolha : [escolha];
  const existente = (build.compras || []).find((c) => c.id === id && JSON.stringify(c.escolha || []) === JSON.stringify(esc));
  if (existente && !esc.length) existente.quantidade = (existente.quantidade || 1) + 1;
  else build.compras.push(esc.length ? { id, escolha: esc } : { id });
}

// Simula a compra sem mexer na partida: { custo, saldoDepois, erros, pode }.
export function simularCompra(jogo, dados, id, escolha) {
  const antes = resultadoDaBuild(jogo, dados);
  const errosAntes = new Set(avisosDeErro(antes));
  const copia = { build: JSON.parse(JSON.stringify(jogo.build)) };
  aplicarCompra(copia.build, id, escolha);
  preencherRebates(copia.build, dados);
  const depois = resultadoDaBuild(copia, dados);
  const erros = avisosDeErro(depois).filter((t) => !errosAntes.has(t));
  const posseAntes = (antes.posse && antes.posse[id]) || 0;
  const posseDepois = (depois.posse && depois.posse[id]) || 0;
  if (posseDepois <= posseAntes && !erros.length) erros.push('A compra não muda nada na build (limite de compras ou opção já incluída).');
  const custo = antes.conferencia.saldoFinal - depois.conferencia.saldoFinal;
  const saldoDepois = depois.conferencia.saldoFinal;
  return { custo, saldoDepois, erros, pode: !erros.length && saldoDepois >= 0 };
}

// Power Swap (perks.js): a compra leva o tier antigo e o novo; o motor do Builder cobra a diferença
// (em quem já está no séquito, mais 20% do preço do tier antigo). Pode devolver crédito.
export function comprarPowerSwap(jogo, dados, { poder, de, para, situacao }) {
  const linha = { id: 'outros-perks/power-swap', escolha: [poder], swap: { de, para, situacao } };
  const antes = resultadoDaBuild(jogo, dados);
  const errosAntes = new Set(avisosDeErro(antes));
  const copia = { build: JSON.parse(JSON.stringify(jogo.build)) };
  copia.build.compras.push(linha);
  const depois = resultadoDaBuild(copia, dados);
  const erros = avisosDeErro(depois).filter((t) => !errosAntes.has(t));
  const custo = antes.conferencia.saldoFinal - depois.conferencia.saldoFinal;
  if (erros.length || depois.conferencia.saldoFinal < 0) return { ok: false, erros: erros.length ? erros : ['Créditos insuficientes.'], custo };
  jogo.build.compras.push(linha);
  return { ok: true, custo };
}

export function comprarOpcao(jogo, dados, id, escolha) {
  const s = simularCompra(jogo, dados, id, escolha);
  if (!s.pode) return { ok: false, ...s };
  aplicarCompra(jogo.build, id, escolha);
  preencherRebates(jogo.build, dados);
  return { ok: true, ...s };
}

// Compra de uma pessoa do banco pelo preço do tier. Com Yeet, a linha leva o perk de compra
// (o motor do Builder dá o desconto) e a pessoa chega solta no mundo (contrato.js).
// Opções da compra: yeet (Yeet, 40%), usado (Slightly Used, 30%) e mestre (follower de alguém da
// build, 50%: o motor do Builder dá o desconto pelo papel follower e pelo campo `de`).
function linhaDaPessoaComprada(jogo, dados, { nome, obra, tier }, { yeet = false, usado = false, mestre = null } = {}) {
  const l = { nome, obra, tier, entrada: 'compra', papel: mestre ? 'follower' : papelDeEntrada(jogo, dados), estado: 'no séquito' };
  if (mestre) l.de = mestre;
  if (yeet) l.perk = 'yeet';
  else if (usado) l.perk = 'slightly-used';
  return l;
}

export function simularCompraDePessoa(jogo, dados, pessoa, { yeet = false, usado = false, mestre = null } = {}) {
  if (estaNaBuild(jogo, pessoa.nome, pessoa.obra)) return { pode: false, erros: [pessoa.nome + ' já está na build.'], custo: 0 };
  const r = resultadoDaBuild(jogo, dados);
  if (r.conferencia.divida) return { pode: false, erros: ['Com dívida, a Company não vende nada.'], custo: 0 };
  const antes = r.conferencia.saldoFinal;
  const copia = { build: JSON.parse(JSON.stringify(jogo.build)) };
  copia.build.companions.push(linhaDaPessoaComprada(jogo, dados, pessoa, { yeet, usado, mestre }));
  preencherRebates(copia.build, dados);
  const depois = resultadoDaBuild(copia, dados).conferencia.saldoFinal;
  const custo = antes - depois;
  return { pode: depois >= 0, erros: depois >= 0 ? [] : ['Créditos insuficientes.'], custo, saldoDepois: depois, yeet, usado: usado && !yeet, mestre };
}

export function comprarPessoa(jogo, dados, pessoa, { yeet = false, usado = false, mestre = null } = {}) {
  const s = simularCompraDePessoa(jogo, dados, pessoa, { yeet, usado, mestre });
  if (!s.pode) return { ok: false, ...s };
  jogo.build.companions.push(linhaDaPessoaComprada(jogo, dados, pessoa, { yeet, usado, mestre }));
  preencherRebates(jogo.build, dados);
  return { ok: true, ...s, chave: chaveDaPessoa(pessoa.nome, pessoa.obra) };
}
