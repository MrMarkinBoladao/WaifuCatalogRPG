// Condições: a linguagem que decide em que build e em que momento uma situação, uma escolha
// ou uma missão aparece. Formato completo em docs/situacoes.md#condições.
//
// Uma condição é um objeto; várias chaves no mesmo objeto valem todas juntas (E).
// O contexto (ctx) vem de contextoDoJogo em situacoes.js:
// { jogo, dados, r, posse, membros, local, mapa, lugar, periodo, flags, alvo, companion }.
import { normalizarNome } from '../vendor/builder/fonte/motor.js';
import { mundoEhDaObra } from './leitura.js';
import { lugarCombina, periodoCombina, escondidosPorDescobrir, chaveDoMundo } from './mundo.js';
import { tierComoNumero, RELACAO_INICIAL } from './regras.js';
import { eventosHoje, reputacaoCom, ehAniversario } from './reputacao.js';
import { estadoDaIdade } from './idades.js';
import { lembraDe, promessaAberta, promessaCumprida, memoriaDaPessoa, fatosLembrados, estadoDaMemoria } from './memoria.js';

function faixa(v, f) {
  if (f == null) return true;
  if (typeof f === 'number') return v >= f;
  if (f.min != null && v < f.min) return false;
  if (f.max != null && v > f.max) return false;
  return true;
}

function comoLista(v) {
  return Array.isArray(v) ? v : [v];
}

function quantidadeDe(ctx, id) {
  return (ctx.posse && ctx.posse[id]) || 0;
}

// A obra do mundo atual combina com o nome dado? (mesmo nome, apelido ou obra do banco igual)
export function obraCombina(ctx, nome) {
  return mundoEhDaObra(ctx.dados, ctx.local.mundo, nome);
}

// Filtro de pessoa (companion da situação, condição `companion`, alvo). emCasa e foraDeCasa
// comparam a obra da pessoa com o mundo atual: quem sente saudade de casa não pode estar em casa.
export function pessoaCombina(p, f, ctx) {
  if (f.nome && !comoLista(f.nome).some((n) => normalizarNome(n) === normalizarNome(p.nome))) return false;
  if (f.obra && !comoLista(f.obra).some((o) => normalizarNome(o) === normalizarNome(p.obra))) return false;
  const t = tierComoNumero(p.tier);
  if (f.tierMin != null && t < f.tierMin) return false;
  if (f.tierMax != null && t > f.tierMax) return false;
  if (f.tag && !comoLista(f.tag).some((x) => (p.tags || []).includes(x))) return false;
  if (f.papel && !comoLista(f.papel).includes(p.papel)) return false;
  if (f.ativo != null && !!p.ativo !== !!f.ativo) return false;
  // Traço de personalidade (dados/personalidades.json) e relação com o contractor (só companions).
  if (f.traco && ctx && !comoLista(f.traco).some((t) => tracosDaPessoa(ctx.dados, p).includes(t))) return false;
  if (f.aniversario != null && ctx && ehAniversario((fichaDaPessoa(ctx.dados, p) || {}).aniversario, ctx.jogo.dia) !== !!f.aniversario) return false;
  if (f.interesse && ctx && !comoLista(f.interesse).some((t) => interessesDaPessoa(ctx.dados, p).includes(t))) return false;
  if (f.relacao && ctx) {
    const r = (p.chave && ctx.jogo.membros[p.chave] && ctx.jogo.membros[p.chave].relacao) || RELACAO_INICIAL;
    if (!dentroDosLimites(r, f.relacao)) return false;
    // Pedir romance pede também romance ligado e idade adulta (idades.js) agora, não só o valor
    // guardado: quem ficou fora (romance desligado, versão incerta) não entra em cena de romance.
    if (f.relacao.romance != null && !romanceLiberado(ctx, p)) return false;
  }
  // Ferida: menos de 40% da vida (só quem tem atributos, isto é, gente do séquito).
  if (f.ferida != null) {
    const pvMax = (p.atributos && p.atributos.pvMax) || 0;
    const ferida = pvMax > 0 && p.pv / pvMax < 0.4;
    if (ferida !== !!f.ferida) return false;
  }
  if ((f.emCasa != null || f.foraDeCasa != null) && ctx) {
    const emCasa = !!p.obra && obraCombina(ctx, p.obra);
    if (f.emCasa != null && emCasa !== !!f.emCasa) return false;
    if (f.foraDeCasa != null && emCasa === !!f.foraDeCasa) return false;
  }
  return true;
}

function romanceLiberado(ctx, p) {
  if (!ctx.jogo.opcoes || !ctx.jogo.opcoes.romance || p.ehContractor) return false;
  if (!p.chave || !ctx.jogo.membros[p.chave]) return false;
  return estadoDaIdade(ctx.jogo, ctx.dados, p).estado === 'maior';
}

function fichaDaPessoa(dados, p) {
  const lista = (dados && dados.jogo && dados.jogo.personalidades && dados.jogo.personalidades.pessoas) || [];
  return lista.find((y) => normalizarNome(y.nome) === normalizarNome(p.nome) && normalizarNome(y.obra) === normalizarNome(p.obra || '')) || null;
}

function tracosDaPessoa(dados, p) {
  const x = fichaDaPessoa(dados, p);
  return x ? x.tracos || [] : [];
}

export function interessesDaPessoa(dados, p) {
  const x = fichaDaPessoa(dados, p);
  return x ? x.interesses || [] : [];
}

// { amizade: { min, max }, ... } contra os valores (relação ou laço).
export function dentroDosLimites(valores, limites) {
  for (const [k, lim] of Object.entries(limites || {})) {
    const v = valores[k] || 0;
    if (lim.min != null && v < lim.min) return false;
    if (lim.max != null && v > lim.max) return false;
  }
  return true;
}

function flagsDe(ctx) {
  return ctx.flags || {};
}

// A história do mundo atual ainda tem capítulo pela frente (para missões Diversions).
function campanhaEmAberto(ctx) {
  const lista = (ctx.mapa && ctx.mapa.campanhas) || [];
  const c = lista.find((x) => avaliarCondicao(x.quando, ctx));
  if (!c) return false;
  const k = normalizarNome(ctx.local.mundo) + '|' + normalizarNome(ctx.local.condicao || '');
  const est = (ctx.jogo.campanhas || {})[k];
  return !(est && est.id === c.id && est.concluida);
}

const AVALIADORES = {
  // Contadores da partida (lutas, vitorias, derrotas, capturas, situacoes) em faixas.
  // Há lugar escondido ainda por descobrir no mapa do mundo atual.
  lugarEscondido: (v, ctx) => (escondidosPorDescobrir(ctx.jogo, ctx.local, ctx.mapa || { lugares: [] }).length > 0) === !!v,
  estatistica: (v, ctx) => dentroDosLimites(ctx.jogo.estatisticas || {}, v),
  campanhaEmAberto: (v, ctx) => campanhaEmAberto(ctx) === !!v,
  // Evento do calendário do mundo ativo hoje (docs/mundos.md#eventos).
  evento: (v, ctx) => {
    const hoje = eventosHoje(ctx.mapa, ctx.jogo.dia, ctx).map((e) => e.id);
    return comoLista(v).some((id) => hoje.includes(id));
  },
  // Reputação com uma facção do mundo atual: { faccao, min, max }.
  reputacao: (v, ctx) => {
    const r = reputacaoCom(ctx.jogo, ctx.local, v.faccao);
    return (v.min == null || r >= v.min) && (v.max == null || r <= v.max);
  },
  // Opções da build (ids do Builder). Lista: todas.
  tem: (v, ctx) => comoLista(v).every((id) => quantidadeDe(ctx, id) > 0),
  temAlguma: (v, ctx) => comoLista(v).some((id) => quantidadeDe(ctx, id) > 0),
  quantidade: (v, ctx) => faixa(quantidadeDe(ctx, v.id), v),
  categoria: (v, ctx) => {
    let n = 0;
    for (const [id, q] of Object.entries(ctx.posse || {})) if (id.startsWith(v.id + '/') && q > 0 && id !== 'bindings/empty-hand') n++;
    return faixa(n, v.min == null && v.max == null ? { min: 1 } : v);
  },
  origem: (v, ctx) => {
    const o = ctx.jogo.build.origem && ctx.jogo.build.origem.id;
    return comoLista(v).some((x) => o === x || o === 'origens/' + x);
  },
  // Mundo atual
  obra: (v, ctx) => comoLista(v).some((n) => obraCombina(ctx, n)),
  condicaoDoMundo: (v, ctx) => comoLista(v).some((c) => normalizarNome(ctx.local.condicao).includes(normalizarNome(c))),
  dr: (v, ctx) => faixa(ctx.local.dr, v),
  intensity: (v, ctx) => faixa(ctx.r.resumo.intensity, v),
  // Partida
  creditos: (v, ctx) => faixa(ctx.r.conferencia.saldoFinal, v),
  dia: (v, ctx) => faixa(ctx.jogo.dia, v),
  // Flags são do mundo atual (cada mundo tem a própria história).
  flag: (v, ctx) => {
    if (typeof v === 'string') return (flagsDe(ctx)[v] || 0) > 0;
    return faixa(flagsDe(ctx)[v.nome] || 0, v.min == null && v.max == null ? { min: 1 } : v);
  },
  semFlag: (v, ctx) => comoLista(v).every((f) => !(flagsDe(ctx)[f] > 0)),
  lugar: (v, ctx) => lugarCombina(v, ctx.lugar),
  periodo: (v, ctx) => periodoCombina(v, ctx.periodo),
  // O contractor está num corpo (Possess ou Substitute) que é da obra do mundo atual?
  corpoDaObra: (v, ctx) => {
    const c = ctx.membros.find((m) => m.ehContractor);
    const daObra = !!(c && c.corpo && c.obraDoCorpo && obraCombina(ctx, c.obraDoCorpo));
    return daObra === !!v;
  },
  missaoAtiva: (v, ctx) => comoLista(v).some((id) => (ctx.jogo.missoes || []).some((m) => m.modelo === id && m.situacao === 'andamento')),
  missaoConcluida: (v, ctx) => comoLista(v).some((id) => (ctx.jogo.missoes || []).some((m) => m.modelo === id && m.situacao === 'concluida')),
  // Séquito (o contractor fica de fora de `companion`)
  companion: (v, ctx) => {
    const f = v === true ? {} : v;
    const n = ctx.membros.filter((p) => !p.ehContractor && pessoaCombina(p, f, ctx)).length;
    return faixa(n, { min: f.min != null ? f.min : 1, max: f.max });
  },
  membros: (v, ctx) => faixa(ctx.membros.length, v),
  // A pessoa está na build em qualquer estado (no séquito, vendida, morta). Junto com `companion`,
  // separa "viaja com o grupo" de "saiu da história" (a Torre do Paraíso precisa da Erza).
  naBuild: (v, ctx) =>
    comoLista(v).some((n) => (ctx.jogo.build.companions || []).some((c) => normalizarNome(c.nome) === normalizarNome(n))),
  tag: (v, ctx) => comoLista(v).some((t) => ctx.membros.some((p) => (p.tags || []).includes(t))),
  tierContractor: (v, ctx) => {
    const c = ctx.membros.find((p) => p.ehContractor);
    return faixa(c ? tierComoNumero(c.tier) : 1, v);
  },
  // Alvo da situação (personagem sorteado do banco)
  alvo: (v, ctx) => {
    if (!ctx.alvo) return false;
    if (v === true) return true;
    if (v.capturavel != null && !!ctx.alvo.capturavel !== !!v.capturavel) return false;
    return pessoaCombina(ctx.alvo, v, ctx);
  },
  afinidade: (v, ctx) => {
    const chave = v.chave || (ctx.alvo && ctx.alvo.chave);
    const rel = chave && ctx.jogo.relacoes[chave];
    return faixa(rel ? rel.afinidade : 0, v);
  },
  // Memória de longo prazo (memoria.js, docs/memoria.md)
  // O grupo lembra de um fato com esta chave (no mundo atual; `qualquerMundo` olha todos).
  lembra: (v, ctx) => {
    if (typeof v === 'string' || Array.isArray(v)) return comoLista(v).some((k) => lembraDe(ctx.jogo, ctx.local, k) > 0);
    return faixa(lembraDe(ctx.jogo, ctx.local, v.chave, { qualquerMundo: !!v.qualquerMundo }), { min: v.min != null ? v.min : 1, max: v.max });
  },
  // Promessa com esta chave no mundo atual: "chave" (aberta) ou { chave, estado: aberta | cumprida | quebrada }.
  promessa: (v, ctx) => {
    const spec = typeof v === 'string' ? { chave: v, estado: 'aberta' } : v;
    if ((spec.estado || 'aberta') === 'aberta') return !!promessaAberta(ctx.jogo, ctx.local, spec.chave);
    if (spec.estado === 'cumprida') return promessaCumprida(ctx.jogo, ctx.local, spec.chave);
    const mundo = chaveDoMundo(ctx.local);
    return estadoDaMemoria(ctx.jogo).promessas.some((p) => p.chave === spec.chave && p.mundo === mundo && p.situacao === 'quebrada');
  },
  // O que o grupo já fez ao alvo: { conhecido, ajudas, ofensas, promessasQuebradas } (números são mínimos).
  memoriaDoAlvo: (v, ctx) => {
    if (!ctx.alvo) return false;
    const ficha = memoriaDaPessoa(ctx.jogo, ctx.alvo.chave);
    if (v.conhecido != null && !!ficha !== !!v.conhecido) return false;
    for (const k of ['ajudas', 'ofensas', 'promessasQuebradas']) if (v[k] != null && !faixa(ficha ? ficha[k] || 0 : 0, v[k])) return false;
    return true;
  },
  // Fatos de um tipo no mundo atual: { tipo, min, max, dias } (dias: só os dos últimos N dias).
  fato: (v, ctx) => {
    const fatos = fatosLembrados(ctx.jogo, { mundo: chaveDoMundo(ctx.local), tipo: v.tipo }).filter((f) => v.dias == null || ctx.jogo.dia - f.dia <= v.dias);
    return faixa(fatos.length, { min: v.min != null ? v.min : 1, max: v.max });
  },
  // Tensão do Diretor de Aventura (0 a 100): { min, max }.
  tensao: (v, ctx) => faixa((ctx.jogo.diretor && ctx.jogo.diretor.tensao) || 0, v),
  // Combinações
  todas: (v, ctx) => v.every((c) => avaliarCondicao(c, ctx)),
  alguma: (v, ctx) => v.some((c) => avaliarCondicao(c, ctx)),
  nao: (v, ctx) => !avaliarCondicao(v, ctx),
};

export const CHAVES_DE_CONDICAO = Object.keys(AVALIADORES);

export function avaliarCondicao(cond, ctx) {
  if (cond == null) return true;
  if (Array.isArray(cond)) return cond.every((c) => avaliarCondicao(c, ctx));
  for (const [k, v] of Object.entries(cond)) {
    const f = AVALIADORES[k];
    if (!f) throw new Error('Condição desconhecida: ' + k);
    if (!f(v, ctx)) return false;
  }
  return true;
}

// A condição depende da build (opção, origem, companion, tag, obra)? Situações assim
// recebem peso extra no sorteio, para a build aparecer no jogo.
const CHAVES_ESPECIFICAS = new Set(['tem', 'temAlguma', 'quantidade', 'categoria', 'origem', 'obra', 'companion', 'tag', 'corpoDaObra']);
export function condicaoEspecifica(cond) {
  if (cond == null || typeof cond !== 'object') return false;
  if (Array.isArray(cond)) return cond.some(condicaoEspecifica);
  for (const [k, v] of Object.entries(cond)) {
    if (CHAVES_ESPECIFICAS.has(k)) return true;
    if ((k === 'todas' || k === 'alguma') && v.some(condicaoEspecifica)) return true;
  }
  return false;
}

// Percorre uma condição e chama f(chave, valor) em cada pedaço (para o validador).
export function percorrerCondicao(cond, f) {
  if (cond == null) return;
  if (Array.isArray(cond)) return cond.forEach((c) => percorrerCondicao(c, f));
  for (const [k, v] of Object.entries(cond)) {
    f(k, v);
    if (k === 'todas' || k === 'alguma') v.forEach((c) => percorrerCondicao(c, f));
    if (k === 'nao') percorrerCondicao(v, f);
  }
}
