// O mundo em que o grupo está: o mapa (lugares), o lugar atual, as flags da história daquele
// mundo e os inimigos com nome local. Formato dos mapas em docs/mundos.md.
//
// Cada mundo (mundo + condição) tem o próprio lugar atual, as próprias flags e a própria
// campanha: voltar a um mundo encontra tudo como ficou.
import { normalizarNome } from '../vendor/builder/fonte/motor.js';
import { localAtual, mundoEhDaObra } from './leitura.js';
import { PERIODOS } from './regras.js';
import { lugarDaCasa, LUGAR_DA_CASA } from './casa.js';

// Mapa mínimo, para quando nem o genérico existe nos dados.
const MAPA_MINIMO = {
  id: 'minimo',
  generico: true,
  lugares: [{ id: 'arredores', nome: 'Arredores', descricao: 'O lugar onde o grupo está.', tags: ['ermo', 'estrada', 'ceu-aberto'], inicio: true }],
};

export function chaveDoMundo(local) {
  return normalizarNome(local.mundo) + '|' + normalizarNome(local.condicao || '');
}

// Mapa do mundo atual: o arquivo da obra (e da condição, se o arquivo pedir uma), ou o genérico.
export function mapaDoMundo(dados, local) {
  const defs = (dados.jogo && dados.jogo.mundos) || [];
  const proprios = defs.filter((d) => !d.generico && d.obra && mundoEhDaObra(dados, local.mundo, d.obra));
  const daCondicao = proprios.find((d) => d.condicao && normalizarNome(local.condicao || '').includes(normalizarNome(d.condicao)));
  return daCondicao || proprios.find((d) => !d.condicao) || defs.find((d) => d.generico) || MAPA_MINIMO;
}

export function lugarDoMapa(mapa, id) {
  return mapa.lugares.find((l) => l.id === id) || null;
}

export function lugarInicial(mapa) {
  return mapa.lugares.find((l) => l.inicio) || mapa.lugares[0];
}

// Lugar atual do grupo no mundo atual.
// A casa (Pocket Apartment) é um lugar a mais em todo mundo (casa.js).
export function lugarAtual(jogo, dados) {
  const local = localAtual(jogo.build);
  const mapa = mapaDoMundo(dados, local);
  const id = (jogo.lugares || {})[chaveDoMundo(local)];
  if (id === LUGAR_DA_CASA) {
    const casa = lugarDaCasa(jogo, dados);
    if (casa) return casa;
  }
  return lugarDoMapa(mapa, id) || lugarInicial(mapa);
}

export function mudarDeLugar(jogo, dados, id) {
  const local = localAtual(jogo.build);
  const mapa = mapaDoMundo(dados, local);
  const lugar = id === LUGAR_DA_CASA ? lugarDaCasa(jogo, dados) : lugarDoMapa(mapa, id);
  if (!lugar) return null;
  jogo.lugares = jogo.lugares || {};
  jogo.lugares[chaveDoMundo(local)] = lugar.id;
  // Lugares já visitados, para a enciclopédia (registro.js).
  const vistos = (jogo.lugaresVistos = jogo.lugaresVistos || {});
  const lista = (vistos[chaveDoMundo(local)] = vistos[chaveDoMundo(local)] || []);
  if (!lista.includes(lugar.id)) lista.push(lugar.id);
  return lugar;
}

// Flags da história do mundo atual (objeto vivo: mexer nele muda a partida).
export function flagsDoMundo(jogo, local) {
  const k = chaveDoMundo(local);
  jogo.flags = jogo.flags || {};
  if (!jogo.flags[k] || typeof jogo.flags[k] !== 'object') jogo.flags[k] = {};
  return jogo.flags[k];
}

export function periodoAtual(jogo) {
  return PERIODOS[jogo.periodo || 0] || PERIODOS[0];
}

// Rotinas (docs/mundos.md#rotinas): onde cada personagem costuma estar em cada período.
// "personagens.rotinas": { "Hakurei Reimu": { "manha": "santuario-hakurei", "tarde": "vila-humana" } }.
// Período sem lugar: a pessoa não tem lugar fixo nessa hora.
export function rotinaDe(mapa, nome) {
  const r = (mapa && mapa.personagens && mapa.personagens.rotinas) || {};
  const n = normalizarNome(nome);
  for (const [k, v] of Object.entries(r)) if (normalizarNome(k) === n) return v;
  return null;
}

// 'aqui': a rotina põe a pessoa neste lugar agora; 'longe': em outro lugar; null: sem rotina.
export function ondeEstaPelaRotina(mapa, nome, lugarId, periodo) {
  const r = rotinaDe(mapa, nome);
  if (!r || !r[periodo]) return null;
  return r[periodo] === lugarId ? 'aqui' : 'longe';
}

export function quemEstaAqui(mapa, lugarId, periodo) {
  const r = (mapa && mapa.personagens && mapa.personagens.rotinas) || {};
  return Object.entries(r).filter(([, v]) => v[periodo] === lugarId).map(([k]) => k);
}

// O lugar combina com a especificação `lugar` de uma situação ou de um capítulo?
//   "qualquer" | "id" | ["id", "id"] | { ids: [...], tags: [...], semTags: [...] }
// Tags: basta uma em comum. semTags: nenhuma pode estar no lugar.
export function lugarCombina(spec, lugar) {
  if (spec == null || spec === 'qualquer') return true;
  if (!lugar) return false;
  if (typeof spec === 'string') return lugar.id === spec;
  if (Array.isArray(spec)) return spec.includes(lugar.id);
  if (spec.ids && !spec.ids.includes(lugar.id)) return false;
  if (spec.tags && !spec.tags.some((t) => (lugar.tags || []).includes(t))) return false;
  if (spec.semTags && spec.semTags.some((t) => (lugar.tags || []).includes(t))) return false;
  return true;
}

export function periodoCombina(spec, periodo) {
  if (spec == null) return true;
  return (Array.isArray(spec) ? spec : [spec]).includes(periodo);
}

// Inimigo genérico com o nome e o jeito do mundo atual (o "soldado" de Gensokyo é um youkai).
export function inimigoLocal(mapa, id) {
  return (mapa && mapa.inimigos && mapa.inimigos[id]) || null;
}

// ---------------------------------------------------------------------------
// Lugares escondidos (`escondido: true` no mapa): só aparecem depois de descobertos (efeito `descobrir`).

export function lugarDescoberto(jogo, local, lugar) {
  if (!lugar || !lugar.escondido) return true;
  return (((jogo.descobertos || {})[chaveDoMundo(local)]) || []).includes(lugar.id);
}

export function escondidosPorDescobrir(jogo, local, mapa) {
  return (mapa.lugares || []).filter((l) => l.escondido && !lugarDescoberto(jogo, local, l));
}

export function descobrirLugar(jogo, local, id) {
  const d = (jogo.descobertos = jogo.descobertos || {});
  const lista = (d[chaveDoMundo(local)] = d[chaveDoMundo(local)] || []);
  if (!lista.includes(id)) lista.push(id);
}
