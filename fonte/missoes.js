// Missões da Company: ofertas, progresso pelos eventos da partida e conclusão.
// Modelos em dados/missoes/; formato em docs/situacoes.md#missões.
// Uma missão aceita vira linha de Mission Rewards na build (situação `andamento`); concluída,
// perde a situação e o motor do Builder soma o ganho; vencida no prazo, vira `falhou`.
import { avaliarCondicao } from './condicoes.js';
import { calcularExpressao, paragrafos, variaveisDoTexto } from './textos.js';
import { embaralhar } from './sorte.js';
import { TETO_DE_MISSAO, OFERTAS_DE_MISSAO, tierComoNumero } from './regras.js';
import { normalizarNome } from '../vendor/builder/fonte/motor.js';

function modelos(dados) {
  return (dados.jogo && dados.jogo.missoes) || [];
}

export function modeloDaMissao(dados, id) {
  return modelos(dados).find((m) => m.id === id) || null;
}

function recompensaDe(modelo, ctx, bonusPct) {
  const vars = { dr: ctx.local.dr, intensity: ctx.r.resumo.intensity, dia: ctx.jogo.dia };
  const base = Math.max(0, Math.round(calcularExpressao(modelo.recompensa, vars)));
  const comBonus = Math.round(base * (1 + (bonusPct || 0) / 100));
  return Math.min(TETO_DE_MISSAO[modelo.escopo] || 100, comBonus);
}

function instanciar(modelo, ctx, bonusPct) {
  ctx.jogo.contadorMissoes = (ctx.jogo.contadorMissoes || 0) + 1;
  const vars = variaveisDoTexto(ctx);
  return {
    id: 'm' + ctx.jogo.contadorMissoes,
    modelo: modelo.id,
    titulo: modelo.titulo,
    escopo: modelo.escopo,
    categoria: modelo.categoria || 'Other',
    descricao: paragrafos(modelo.descricao, vars, ctx),
    local: ctx.local.mundo,
    recompensa: recompensaDe(modelo, ctx, bonusPct),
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

function nomeNaBuild(m, jogo) {
  return m.titulo + ' (' + m.local + ', dia ' + jogo.dia + ')';
}

export function aceitarMissao(jogo, idOferta) {
  const k = (jogo.ofertas || []).findIndex((o) => o.id === idOferta);
  if (k < 0) return { ok: false, motivo: 'Essa oferta não existe mais.' };
  const m = jogo.ofertas.splice(k, 1)[0];
  m.situacao = 'andamento';
  m.diaAceita = jogo.dia;
  m.prazo = jogo.dia + m.prazoDias;
  m.nomeNaBuild = nomeNaBuild(m, jogo);
  jogo.missoes.push(m);
  jogo.build.missoes = jogo.build.missoes || [];
  jogo.build.missoes.push({ nome: m.nomeNaBuild, local: m.local, escopo: m.escopo, categoria: m.categoria, situacao: 'andamento', creditos: m.recompensa });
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
  return aceitarMissao(ctx.jogo, m.id).missao;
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
    default:
      return false;
  }
}

export const TIPOS_DE_OBJETIVO = ['vencer', 'capturar', 'teste', 'explorar', 'situacao', 'flag'];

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
