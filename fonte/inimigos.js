// Inimigos: personagens do banco (nomeados, capturáveis) e inimigos genéricos de
// dados/inimigos.json, ou escritos dentro da situação. Formato em docs/situacoes.md#combate.
import { normalizarNome } from '../vendor/builder/fonte/motor.js';
import { personagensDaObra, chaveDaPessoa, acharNoBanco } from './leitura.js';
import { calcularExpressao } from './textos.js';
import { sortearDaLista, sortearInteiro, hashDoTexto } from './sorte.js';
import { atributosDoTier, tierComoNumero, VARIACAO_PESSOAL } from './regras.js';
import { estaNaBuild } from './escrita.js';

function limitarTier(t) {
  return Math.min(10, Math.max(1, Math.round(t)));
}

export function valorDoTier(expr, vars) {
  if (expr == null) return null;
  if (typeof expr === 'string' && /^[XYZ]$/i.test(expr)) return expr.toUpperCase();
  return limitarTier(calcularExpressao(expr, vars));
}

function quantidadeSorteada(q, sorte) {
  if (q == null) return 1;
  if (typeof q === 'number') return Math.max(1, Math.round(q));
  const m = /^(\d+)\s*-\s*(\d+)$/.exec(String(q));
  if (m) return sortearInteiro(sorte, Number(m[1]), Number(m[2]));
  return Math.max(1, parseInt(q, 10) || 1);
}

// Candidatos do banco para um filtro { tierMin, tierMax, tag, obra, nome }.
export function candidatosDoBanco(filtro, ctx, vars) {
  const obra = filtro.obra || ctx.local.mundo;
  const tierMin = filtro.tierMin != null ? valorDoTier(filtro.tierMin, vars) : 1;
  const tierMax = filtro.tierMax != null ? valorDoTier(filtro.tierMax, vars) : 10;
  let lista = personagensDaObra(ctx.dados, obra, { tierMin, tierMax });
  if (filtro.tag) {
    const tags = Array.isArray(filtro.tag) ? filtro.tag : [filtro.tag];
    lista = lista.filter((p) => tags.some((t) => p.tags.includes(t)));
  }
  if (filtro.nome) {
    const nomes = (Array.isArray(filtro.nome) ? filtro.nome : [filtro.nome]).map(normalizarNome);
    lista = lista.filter((p) => nomes.includes(normalizarNome(p.nome)));
  }
  // Quem já está na build não aparece como alvo novo.
  return lista.filter((p) => !estaNaBuild(ctx.jogo, p.nome, p.obra));
}

// Alvo de uma situação a partir da especificação `alvo`.
export function candidatosDoAlvo(spec, ctx, vars) {
  if (spec.nome && !spec.banco) {
    const b = acharNoBanco(ctx.dados, spec.nome, spec.obra);
    if (!b || estaNaBuild(ctx.jogo, b.nome, b.obra)) return [];
    return [b];
  }
  if (spec.relacao) {
    return Object.values(ctx.jogo.relacoes)
      .filter((r) => !r.capturada && r.afinidade > 0 && !estaNaBuild(ctx.jogo, r.nome, r.obra))
      .filter((r) => personagensDaObra(ctx.dados, ctx.local.mundo, { tierMin: 1, tierMax: 10 }).some((p) => p.nome === r.nome))
      .map((r) => acharNoBanco(ctx.dados, r.nome, r.obra))
      .filter(Boolean);
  }
  return candidatosDoBanco(spec.banco || {}, ctx, vars);
}

export function alvoDoRegistro(b) {
  return {
    nome: b.nome,
    obra: b.obra,
    sub: b.sub || '',
    tier: b.tier,
    tags: b.tags || [],
    capturavel: typeof b.tier === 'number' || /^[XYZ]$/.test(String(b.tier)),
    chave: chaveDaPessoa(b.nome, b.obra),
  };
}

export function sortearAlvo(spec, ctx, vars) {
  const c = candidatosDoAlvo(spec, ctx, vars);
  if (!c.length) return null;
  return alvoDoRegistro(sortearDaLista(ctx.jogo.sorte, c));
}

function variacao(nome) {
  const h = hashDoTexto(normalizarNome(nome));
  const v = (k) => ((((h >>> (k * 8)) & 0xff) / 255) * 2 - 1) * VARIACAO_PESSOAL;
  return { ataque: v(0), defesa: v(1), velocidade: v(2) };
}

// Base de combatente (para combate.js) de um inimigo já decidido.
export function baseDoInimigo({ nome, obra, tier, tags = [], acoes = [], capturavel = false, ref = null }, ctx) {
  const t = tierComoNumero(tier);
  const a = atributosDoTier(t);
  const v = variacao(nome);
  const atr = {};
  for (const k of Object.keys(a)) atr[k] = Math.max(1, Math.round(a[k] * (1 + (v[k] || 0))));
  const tagsDados = (ctx.dados.jogo && ctx.dados.jogo.tags && ctx.dados.jogo.tags.tags) || {};
  const todas = acoes.slice();
  for (const tg of tags) if (tagsDados[tg] && tagsDados[tg].acao && !todas.includes(tagsDados[tg].acao)) todas.push(tagsDados[tg].acao);
  return { nome, obra: obra || '', tierNum: t, tags, acoes: todas, capturavel, ref, atributos: atr };
}

// Resolve a lista `inimigos` de um combate em bases de combatente.
export function resolverInimigos(lista, ctx, vars) {
  const genericos = (ctx.dados.jogo && ctx.dados.jogo.inimigos && ctx.dados.jogo.inimigos.inimigos) || {};
  const out = [];
  for (const spec of lista || []) {
    if (spec === 'alvo' || spec.alvo) {
      // { "alvo": true, "acoes": [...] } dá ao alvo habilidades a mais (o Quirk, a técnica).
      if (ctx.alvo) out.push(baseDoInimigo({ ...ctx.alvo, acoes: (spec.acoes || []).slice(), ref: ctx.alvo }, ctx));
      continue;
    }
    const n = quantidadeSorteada(spec.quantidade, ctx.jogo.sorte);
    if (spec.banco) {
      const c = candidatosDoBanco(spec.banco, ctx, vars);
      for (let i = 0; i < n && c.length; i++) {
        const p = alvoDoRegistro(sortearDaLista(ctx.jogo.sorte, c));
        out.push(baseDoInimigo({ ...p, ref: p }, ctx));
      }
      continue;
    }
    let d = spec;
    if (spec.inimigo) {
      const g = genericos[spec.inimigo];
      if (!g) throw new Error('Inimigo desconhecido: ' + spec.inimigo);
      d = { ...g, ...spec };
    }
    const tier = valorDoTier(d.tier != null ? d.tier : 'dr', vars);
    for (let i = 0; i < n; i++) {
      const nome = n > 1 ? d.nome + ' ' + String.fromCharCode(65 + i) : d.nome;
      out.push(baseDoInimigo({ nome, obra: '', tier, tags: d.tags || [], acoes: d.acoes || [], capturavel: false }, ctx));
    }
  }
  return out;
}
