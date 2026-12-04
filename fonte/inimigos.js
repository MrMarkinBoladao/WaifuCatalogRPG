// Inimigos: personagens do banco (nomeados, capturáveis) e inimigos genéricos de
// dados/inimigos.json, ou escritos dentro da situação. Formato em docs/situacoes.md#combate.
import { normalizarNome } from '../vendor/builder/fonte/motor.js';
import { personagensDaObra, chaveDaPessoa, acharNoBanco } from './leitura.js';
import { calcularExpressao } from './textos.js';
import { sortearDaLista, sortearInteiro, hashDoTexto } from './sorte.js';
import { atributosDoTier, tierComoNumero, VARIACAO_PESSOAL } from './regras.js';
import { estaNaBuild } from './escrita.js';
import { inimigoLocal, ondeEstaPelaRotina, periodoAtual } from './mundo.js';
import { residentesDoMundo, fatorDeInimigosDoMundo } from './variancia.js';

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

// Quem do banco é criatura (Grimm, bijuu, dragão, Shenlong), pelo mapa do mundo:
// "personagens": { "criaturas": [nomes], "subsDeCriaturas": [subs], "padroesDeCriaturas": [trechos] }.
// O banco não diz quem é pessoa; sem essa lista, todo mundo conta como pessoa.
export function ehCriatura(p, mapa) {
  const def = (mapa && mapa.personagens) || {};
  const n = normalizarNome(p.nome);
  if ((def.criaturas || []).some((x) => normalizarNome(x) === n)) return true;
  if ((def.subsDeCriaturas || []).some((x) => normalizarNome(x) === normalizarNome(p.sub || ''))) return true;
  return (def.padroesDeCriaturas || []).some((x) => n.includes(normalizarNome(x)));
}

// Membros de um grupo do mundo ("grupos": { "huntsmen": [nomes] }), para cenas que pedem um papel.
function noGrupo(p, mapa, grupos) {
  const def = (mapa && mapa.personagens && mapa.personagens.grupos) || {};
  const n = normalizarNome(p.nome);
  return grupos.some((g) => (def[g] || []).some((x) => normalizarNome(x) === n));
}

// Candidatos do banco para um filtro { tierMin, tierMax, tag, obra, nome, tipo, grupo, sub }.
// tipo: "pessoa" (padrão), "criatura" ou "qualquer".
// Os nomes que podem aparecer nesta condição do mundo (mundos.md#elenco-da-época), ou null.
export function elencoDaEpoca(mapa, local) {
  const cond = normalizarNome((local && local.condicao) || '');
  for (const e of (mapa && mapa.personagens && mapa.personagens.elencoDaEpoca) || []) {
    if (!e.condicao || cond.includes(normalizarNome(e.condicao))) return new Set((e.nomes || []).map(normalizarNome));
  }
  return null;
}

export function candidatosDoBanco(filtro, ctx, vars) {
  const obra = filtro.obra || ctx.local.mundo;
  const tierMin = filtro.tierMin != null ? valorDoTier(filtro.tierMin, vars) : 1;
  const tierMax = filtro.tierMax != null ? valorDoTier(filtro.tierMax, vars) : 10;
  let lista = personagensDaObra(ctx.dados, obra, { tierMin, tierMax });
  const tipo = filtro.tipo || 'pessoa';
  if (tipo !== 'qualquer') lista = lista.filter((p) => ehCriatura(p, ctx.mapa) === (tipo === 'criatura'));
  if (filtro.grupo) {
    const grupos = Array.isArray(filtro.grupo) ? filtro.grupo : [filtro.grupo];
    lista = lista.filter((p) => noGrupo(p, ctx.mapa, grupos));
  }
  if (filtro.sub) {
    const subs = (Array.isArray(filtro.sub) ? filtro.sub : [filtro.sub]).map(normalizarNome);
    lista = lista.filter((p) => subs.includes(normalizarNome(p.sub || '')));
  }
  // Quem o mapa diz que não aparece em encontros (deuses, entidades únicas) fica de fora.
  const defP = (ctx.mapa && ctx.mapa.personagens) || {};
  const fora = (defP.foraDosEncontros || []).map(normalizarNome);
  const subsFora = (defP.subsForaDosEncontros || []).map(normalizarNome);
  if (fora.length || subsFora.length) {
    lista = lista.filter((p) => !fora.includes(normalizarNome(p.nome)) && !subsFora.includes(normalizarNome(p.sub || '')));
  }
  // Elenco da época: num mundo cuja condição tem elenco (Dragonball na Classic Adventure), só
  // essas pessoas cruzam o caminho do grupo. Quem a cena pede pelo nome passa.
  const elenco = elencoDaEpoca(ctx.mapa, ctx.local);
  if (elenco && !filtro.nome) lista = lista.filter((p) => elenco.has(normalizarNome(p.nome)));
  // World Variance (Wild Shot, Spray and Pray): versões locais de gente de outras obras entram nos
  // encontros com qualquer pessoa do mundo; nunca em cena que pede obra, nome, grupo ou sub.
  if (!filtro.obra && !filtro.nome && !filtro.grupo && !filtro.sub && tipo === 'pessoa') {
    lista = lista.concat(residentesDoMundo(ctx.jogo, ctx.dados, ctx.local, { tierMin, tierMax }));
  }
  if (filtro.tag) {
    const tags = Array.isArray(filtro.tag) ? filtro.tag : [filtro.tag];
    lista = lista.filter((p) => tags.some((t) => p.tags.includes(t)));
  }
  if (filtro.nome) {
    const nomes = (Array.isArray(filtro.nome) ? filtro.nome : [filtro.nome]).map(normalizarNome);
    lista = lista.filter((p) => nomes.includes(normalizarNome(p.nome)));
  }
  // Rotina: quem a rotina põe em outro lugar agora não aparece aqui; `rotina: true` pede só quem
  // a rotina põe aqui. Capítulo da campanha e recompensa de missão (ctx.ignorarRotina) vão atrás
  // da pessoa onde ela estiver.
  if (ctx.lugar && (filtro.rotina || !ctx.ignorarRotina)) {
    lista = lista.filter((p) => {
      const onde = ondeEstaPelaRotina(ctx.mapa, p.nome, ctx.lugar.id, periodoAtual(ctx.jogo));
      return filtro.rotina ? onde === 'aqui' : onde !== 'longe';
    });
  }
  // Quem já está na build não aparece como alvo novo.
  const marcadas = new Set(((ctx.jogo.vinculos && ctx.jogo.vinculos.emAndamento) || []).map((x) => x.chave));
  return lista.filter((p) => !estaNaBuild(ctx.jogo, p.nome, p.obra) && !marcadas.has(chaveDaPessoa(p.nome, p.obra)));
}

// A rotina põe a pessoa em outro lugar agora (e a cena não é da campanha)?
function longeAgora(p, ctx) {
  return !ctx.ignorarRotina && !!ctx.lugar && ondeEstaPelaRotina(ctx.mapa, p.nome, ctx.lugar.id, periodoAtual(ctx.jogo)) === 'longe';
}

// Alvo de uma situação a partir da especificação `alvo`.
export function candidatosDoAlvo(spec, ctx, vars) {
  if (spec.nome && !spec.banco) {
    const b = acharNoBanco(ctx.dados, spec.nome, spec.obra);
    if (!b || estaNaBuild(ctx.jogo, b.nome, b.obra) || longeAgora(b, ctx)) return [];
    return [b];
  }
  if (spec.relacao) {
    return Object.values(ctx.jogo.relacoes)
      .filter((r) => !r.capturada && r.afinidade > 0 && !estaNaBuild(ctx.jogo, r.nome, r.obra))
      .filter((r) => personagensDaObra(ctx.dados, ctx.local.mundo, { tierMin: 1, tierMax: 10 }).some((p) => p.nome === r.nome && !ehCriatura(p, ctx.mapa)))
      .map((r) => acharNoBanco(ctx.dados, r.nome, r.obra))
      .filter((b) => b && !longeAgora(b, ctx));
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
      // O mapa do mundo dá nome e jeito local ao genérico (o "soldado" de Gensokyo é um youkai).
      d = { ...g, ...inimigoLocal(ctx.mapa, spec.inimigo), ...spec };
    }
    const tier = valorDoTier(d.tier != null ? d.tier : 'dr', vars);
    for (let i = 0; i < n; i++) {
      const nome = n > 1 ? d.nome + ' ' + String.fromCharCode(65 + i) : d.nome;
      // Figurante (Capturing Extras): gente comum sem nome, capturável pelo meio do grupo.
      const base = baseDoInimigo({ nome, obra: '', tier, tags: d.tags || [], acoes: d.acoes || [], capturavel: !!d.figurante }, ctx);
      if (d.figurante) base.figurante = true;
      if (d.elemento) base.elementos = [d.elemento];
      // World Variance: inimigos comuns um pouco mais duros ou mais fracos neste mundo.
      const fator = fatorDeInimigosDoMundo(ctx.jogo, ctx.local);
      if (fator !== 1) for (const k of Object.keys(base.atributos)) base.atributos[k] = Math.max(1, Math.round(base.atributos[k] * fator));
      out.push(base);
    }
  }
  return out;
}
