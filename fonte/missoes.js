// Missões da Company: ofertas, progresso pelos eventos da partida e conclusão.
// Modelos em dados/missoes/; formato em docs/situacoes.md#missões.
// Uma missão aceita vira linha de Mission Rewards na build (situação `andamento`); concluída,
// perde a situação e o motor do Builder soma o ganho; vencida no prazo, vira `falhou`.
import { avaliarCondicao } from './condicoes.js';
import { calcularExpressao, paragrafos, variaveisDoTexto } from './textos.js';
import { embaralhar, passouNaChance, sortearDaLista } from './sorte.js';
import {
  TETO_DE_MISSAO, OFERTAS_DE_MISSAO, tierComoNumero, MAX_MISSOES_ATIVAS, RENOVACOES_POR_DIA, CONDICOES_DE_MISSAO,
  BONUS_POR_CONDICAO, CHANCE_DE_CONDICAO, CHANCE_DE_ITEM, TIER_DO_NERF, ESCALA_MINIMA, ESCALA_MAXIMA,
} from './regras.js';
import { candidatosDoBanco } from './inimigos.js';
import { mundoEhDaObra } from './leitura.js';
import { normalizarNome } from '../vendor/builder/fonte/motor.js';

function modelos(dados) {
  return (dados.jogo && dados.jogo.missoes) || [];
}

export function modeloDaMissao(dados, id) {
  return modelos(dados).find((m) => m.id === id) || null;
}

// Escala da economia (docs/design.md#economia): a recompensa acompanha, pela raiz quadrada, o
// preço oficial de uma pessoa do tier igual ao DR, contra o de DR 5. Mundo caro paga mais; o
// preço do catálogo não muda.
export function escalaDoMundo(dados, dr) {
  const tabela = (dados.economia && dados.economia.precoPorTier && dados.economia.precoPorTier.tier) || {};
  const aqui = Number(tabela[String(Math.max(1, Math.min(10, Math.round(Number(dr) || 5))))]) || 20;
  const ref = Number(tabela['5']) || 20;
  return Math.max(ESCALA_MINIMA, Math.min(ESCALA_MAXIMA, Math.sqrt(aqui / ref)));
}

function recompensaDe(modelo, ctx, bonusPct) {
  const vars = { dr: ctx.local.dr, intensity: ctx.r.resumo.intensity, dia: ctx.jogo.dia };
  const base = Math.max(0, Math.round(calcularExpressao(modelo.recompensa, vars) * escalaDoMundo(ctx.dados, ctx.local.dr)));
  const comBonus = Math.round(base * (1 + (bonusPct || 0) / 100));
  return Math.min(TETO_DE_MISSAO[modelo.escopo] || 100, comBonus);
}

// Condições (servicos-e-missoes.md#condições): as do modelo, mais uma sorteada às vezes, só se a
// missão continuar possível com ela. O prazo (Time Limit, hard) toda missão já tem.
function condicoesPossiveis(modelo, ctx) {
  const capturar = (modelo.objetivos || []).some((o) => o.tipo === 'capturar');
  const companions = ctx.membros.filter((m) => !m.ehContractor);
  const locais = companions.filter((m) => mundoEhDaObra(ctx.dados, ctx.local.mundo, m.obra));
  const out = [];
  if (!capturar) out.push('semRastro');
  out.push('sozinho');
  if (companions.length) out.push('semEnvolvimento');
  if ((Number(ctx.local.dr) || 1) <= 6) out.push('nerf');
  if (locais.length) out.push('forage');
  return out;
}

function condicoesDa(modelo, ctx) {
  const fixas = (modelo.condicoes || []).filter((c) => CONDICOES_DE_MISSAO[c]);
  if (modelo.condicaoSorteada === false || !passouNaChance(ctx.jogo.sorte, CHANCE_DE_CONDICAO)) return { lista: fixas, extra: 0 };
  const livres = condicoesPossiveis(modelo, ctx).filter((c) => !fixas.includes(c) && !(c === 'sozinho' && fixas.includes('semEnvolvimento')) && !(c === 'semEnvolvimento' && fixas.includes('sozinho')));
  if (!livres.length) return { lista: fixas, extra: 0 };
  return { lista: fixas.concat([sortearDaLista(ctx.jogo.sorte, livres)]), extra: 1 };
}

// Recompensa em item (servicos-e-missoes.md#recompensas): o modelo pode pedir uma opção do
// catálogo (`item: { tipo: 'perk', id }`) ou uma pessoa do banco (`item: { tipo: 'companion',
// banco: filtro }`); standard e grand sem item têm chance de trazer alguém do mundo da missão.
function itemDa(modelo, ctx) {
  let spec = modelo.item;
  if (!spec && modelo.escopo !== 'quick' && passouNaChance(ctx.jogo.sorte, CHANCE_DE_ITEM)) {
    spec = { tipo: 'companion', banco: { tierMax: Math.max(3, Math.min(9, Number(ctx.local.dr) || 3)) } };
  }
  if (!spec) return null;
  if (spec.tipo === 'perk') {
    const cat = String(spec.id).split('/')[0];
    const op = ((ctx.dados.categorias[cat] && ctx.dados.categorias[cat].opcoes) || []).find((o) => o.id === spec.id);
    return op ? { tipo: 'perk', id: op.id, nome: op.nome } : null;
  }
  const marcadas = new Set(((ctx.jogo.missoes || []).concat(ctx.jogo.ofertas || [])).map((m) => m.item && m.item.nome).filter(Boolean));
  // Recompensa não depende de onde a pessoa está agora.
  const lista = candidatosDoBanco(spec.banco || {}, { ...ctx, ignorarRotina: true }, { dr: ctx.local.dr }).filter((p) => !marcadas.has(p.nome));
  if (!lista.length) return null;
  const p = sortearDaLista(ctx.jogo.sorte, lista);
  return { tipo: 'companion', nome: p.nome, obra: p.obra, tier: p.tier };
}

function instanciar(modelo, ctx, bonusPct) {
  ctx.jogo.contadorMissoes = (ctx.jogo.contadorMissoes || 0) + 1;
  const vars = variaveisDoTexto(ctx);
  const cond = condicoesDa(modelo, ctx);
  const recompensa = Math.min(TETO_DE_MISSAO[modelo.escopo] || 100, Math.round(recompensaDe(modelo, ctx, bonusPct) * (1 + (cond.extra * BONUS_POR_CONDICAO) / 100)));
  return {
    id: 'm' + ctx.jogo.contadorMissoes,
    modelo: modelo.id,
    titulo: modelo.titulo,
    escopo: modelo.escopo,
    categoria: modelo.categoria || 'Other',
    descricao: paragrafos(modelo.descricao, vars, ctx),
    local: ctx.local.mundo,
    recompensa,
    condicoes: cond.lista,
    item: itemDa(modelo, ctx),
    prazoDias: modelo.prazoDias || 7,
    objetivos: (modelo.objetivos || []).map((o) => ({ ...o, progresso: 0 })),
    situacao: 'oferta',
  };
}

// Atualiza as ofertas do app (no começo e a cada três dias, ou quando acabam).
export function atualizarOfertas(ctx, bonusPct, { forcar = false } = {}) {
  const jogo = ctx.jogo;
  if (!forcar && jogo.ofertas && jogo.ofertas.length && jogo.dia - (jogo.diaOfertas || 0) < 3) return jogo.ofertas;
  const ativos = new Set((jogo.missoes || []).filter((m) => m.situacao === 'andamento').map((m) => m.modelo));
  const temGrand = (jogo.missoes || []).some((m) => m.situacao === 'andamento' && m.escopo === 'grand');
  const elegiveis = modelos(ctx.dados).filter((m) => {
    if (ativos.has(m.id) || m.obrigatoria) return false;
    if (m.escopo === 'grand' && temGrand) return false;
    if (m.unica && (jogo.missoes || []).some((x) => x.modelo === m.id && x.situacao === 'concluida')) return false;
    return avaliarCondicao(m.quando, ctx);
  });
  jogo.ofertas = embaralhar(jogo.sorte, elegiveis).slice(0, OFERTAS_DE_MISSAO).map((m) => instanciar(m, ctx, bonusPct));
  jogo.diaOfertas = jogo.dia;
  return jogo.ofertas;
}

export function missoesAtivas(jogo) {
  return (jogo.missoes || []).filter((m) => m.situacao === 'andamento' && !m.obrigatoria);
}

// Renovar a lista: até três vezes por dia, com pelo menos uma vaga livre.
export function renovacoesRestantes(jogo) {
  const r = jogo.renovacoes && jogo.renovacoes.dia === jogo.dia ? jogo.renovacoes.n : 0;
  return RENOVACOES_POR_DIA - r;
}

export function renovarOfertas(ctx, bonusPct) {
  const jogo = ctx.jogo;
  if (missoesAtivas(jogo).length >= MAX_MISSOES_ATIVAS) return { ok: false, motivo: 'Sem vaga livre: já há três missões em andamento.' };
  if (renovacoesRestantes(jogo) <= 0) return { ok: false, motivo: 'A lista só se renova três vezes por dia.' };
  jogo.renovacoes = { dia: jogo.dia, n: RENOVACOES_POR_DIA - renovacoesRestantes(jogo) + 1 };
  atualizarOfertas(ctx, bonusPct, { forcar: true });
  return { ok: true, ofertas: jogo.ofertas };
}

// Condições das missões em andamento no mundo atual (para o combate e o séquito).
export function condicoesNoMundo(jogo, mundo) {
  const out = new Set();
  for (const m of jogo.missoes || []) if (m.situacao === 'andamento' && m.local === mundo) for (const c of m.condicoes || []) out.add(c);
  return out;
}

// Recusar o item da missão concluída: 80% do preço em créditos (o Builder faz a conta).
export function recusarItem(jogo, id) {
  const m = (jogo.missoes || []).find((x) => x.id === id);
  if (!m || m.situacao !== 'concluida' || !m.item) return { ok: false, motivo: 'Não há item para recusar.' };
  const l = linhaDaBuild(jogo, m);
  if (!l || !l.itens || !l.itens[0] || l.itens[0].recusado) return { ok: false, motivo: 'O item já foi recusado.' };
  l.itens[0].recusado = true;
  m.itemRecusado = true;
  return { ok: true, nome: m.item.nome };
}

function nomeNaBuild(m, jogo) {
  return m.titulo + ' (' + m.local + ', dia ' + jogo.dia + ')';
}

export function aceitarMissao(jogo, idOferta, { semLimite = false } = {}) {
  const k = (jogo.ofertas || []).findIndex((o) => o.id === idOferta);
  if (k < 0) return { ok: false, motivo: 'Essa oferta não existe mais.' };
  if (!semLimite && missoesAtivas(jogo).length >= MAX_MISSOES_ATIVAS) return { ok: false, motivo: 'Já há três missões em andamento: termine ou desista de uma.' };
  const m = jogo.ofertas.splice(k, 1)[0];
  m.situacao = 'andamento';
  m.diaAceita = jogo.dia;
  m.prazo = jogo.dia + m.prazoDias;
  m.nomeNaBuild = nomeNaBuild(m, jogo);
  jogo.missoes.push(m);
  jogo.build.missoes = jogo.build.missoes || [];
  const linha = { nome: m.nomeNaBuild, local: m.local, escopo: m.escopo, categoria: m.categoria, situacao: 'andamento', creditos: m.recompensa };
  if (m.item) linha.itens = [m.item.tipo === 'perk' ? { tipo: 'perk', id: m.item.id } : { tipo: 'companion', nome: m.item.nome, obra: m.item.obra, tier: m.item.tier }];
  if ((m.condicoes || []).length) linha.outras = 'Condições: ' + m.condicoes.join(', ');
  jogo.build.missoes.push(linha);
  return { ok: true, missao: m };
}

// Aceita direto a partir de um modelo (efeito `missao` de uma situação).
export function receberMissao(ctx, idModelo, bonusPct) {
  const modelo = modeloDaMissao(ctx.dados, idModelo);
  if (!modelo) throw new Error('Missão desconhecida: ' + idModelo);
  if ((ctx.jogo.missoes || []).some((m) => m.modelo === idModelo && m.situacao === 'andamento')) return null;
  const m = instanciar(modelo, ctx, bonusPct);
  ctx.jogo.ofertas = ctx.jogo.ofertas || [];
  ctx.jogo.ofertas.push(m);
  return aceitarMissao(ctx.jogo, m.id, { semLimite: true }).missao;
}

function linhaDaBuild(jogo, m) {
  return (jogo.build.missoes || []).find((x) => x.nome === m.nomeNaBuild);
}

function encerrar(jogo, m, situacao) {
  m.situacao = situacao;
  m.diaFim = jogo.dia;
  const l = linhaDaBuild(jogo, m);
  if (l) {
    if (situacao === 'concluida') delete l.situacao;
    else l.situacao = situacao;
  }
}

export function abandonarMissao(jogo, id) {
  const m = (jogo.missoes || []).find((x) => x.id === id && x.situacao === 'andamento');
  if (!m) return false;
  encerrar(jogo, m, 'falhou');
  return true;
}

function objetivoCombina(o, ev) {
  const f = o.filtro || {};
  switch (o.tipo) {
    case 'vencer':
      return ev.tipo === 'vitoria' && (f.tierMin == null || ev.tierMax >= f.tierMin);
    case 'capturar':
      if (ev.tipo !== 'captura') return false;
      if (f.tierMin != null && tierComoNumero(ev.tier) < f.tierMin) return false;
      if (f.obra && normalizarNome(f.obra) !== normalizarNome(ev.obra)) return false;
      return true;
    case 'teste':
      return ev.tipo === 'teste' && ev.sucesso && (!f.tipo || f.tipo === ev.teste);
    case 'explorar':
      return ev.tipo === 'exploracao';
    case 'situacao':
      return ev.tipo === 'situacao' && (!f.id || f.id === ev.id);
    case 'treinar':
      return ev.tipo === 'treino';
    case 'capitulo':
      return ev.tipo === 'capitulo';
    default:
      return false;
  }
}

export const TIPOS_DE_OBJETIVO = ['vencer', 'capturar', 'teste', 'explorar', 'situacao', 'flag', 'treinar', 'capitulo'];

// Flags da missão: as do mundo da missão (o primeiro com esse nome de mundo, em qualquer condição).
function flagsDaMissao(jogo, m) {
  const prefixo = normalizarNome(m.local) + '|';
  for (const [k, v] of Object.entries(jogo.flags || {})) if (k.startsWith(prefixo) && v && typeof v === 'object') return v;
  return {};
}

function objetivoCumprido(o, jogo, m) {
  if (o.tipo === 'flag') return (flagsDaMissao(jogo, m)[o.flag] || 0) >= (o.quantidade || 1);
  return o.progresso >= (o.quantidade || 1);
}

// Conta um evento nas missões em andamento. Devolve as mensagens (missão concluída etc.).
export function registrarEvento(jogo, ev) {
  const msgs = [];
  for (const m of jogo.missoes || []) {
    if (m.situacao !== 'andamento' || m.local !== ev.local) continue;
    // Leave no trace: uma captura no mundo da missão derruba a missão.
    if (ev.tipo === 'captura' && (m.condicoes || []).includes('semRastro')) {
      encerrar(jogo, m, 'falhou');
      msgs.push({ tipo: 'falha', missao: m, motivo: 'Leave no trace: houve uma captura no mundo da missão.' });
      continue;
    }
    for (const o of m.objetivos) {
      if (o.tipo !== 'flag' && !objetivoCumprido(o, jogo, m) && objetivoCombina(o, ev)) o.progresso++;
    }
    if (m.objetivos.every((o) => objetivoCumprido(o, jogo, m))) {
      encerrar(jogo, m, 'concluida');
      msgs.push({ tipo: 'missao', missao: m });
    }
  }
  return msgs;
}

// Missões que passaram do prazo falham.
export function conferirPrazos(jogo) {
  const falhas = [];
  for (const m of jogo.missoes || []) {
    if (m.situacao === 'andamento' && m.prazo != null && jogo.dia > m.prazo) {
      encerrar(jogo, m, 'falhou');
      falhas.push(m);
    }
  }
  return falhas;
}

export function descreverObjetivo(o, jogo, m) {
  const alvo = o.quantidade || 1;
  const feito = o.tipo === 'flag' ? Math.min(alvo, (m ? flagsDaMissao(jogo, m) : {})[o.flag] || 0) : Math.min(alvo, o.progresso || 0);
  return (o.descricao || o.tipo) + ' (' + feito + '/' + alvo + ')';
}
