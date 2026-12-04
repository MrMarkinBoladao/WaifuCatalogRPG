// Leitura da build e dos bancos: mundo atual, obra do mundo, personagens do banco, tags.
// Puro: sem DOM. A build é o `estado` do motor do Builder (vendor/builder/fonte/motor.js).
import { normalizarNome, calcular } from '../vendor/builder/fonte/motor.js';
import { TAGS_PERSONAGEM } from '../vendor/builder/fonte/personagens.js';

// Siglas de tag que viram poder no jogo (as de Defense e o Dragon).
export const SIGLAS_DE_PODER = Object.keys(TAGS_PERSONAGEM);

// Resultado do motor do Builder para a build da partida. Guardado até a build mudar.
export function resultadoDaBuild(jogo, dados) {
  const chave = JSON.stringify(jogo.build);
  if (jogo.__r && jogo.__r.chave === chave) return jogo.__r.r;
  const r = calcular(jogo.build, dados);
  try {
    Object.defineProperty(jogo, '__r', { value: { chave, r }, enumerable: false, configurable: true, writable: true });
  } catch (e) {
    /* objeto congelado */
  }
  return r;
}

export function saldoDaBuild(jogo, dados) {
  return resultadoDaBuild(jogo, dados).conferencia.saldoFinal;
}

// Mundo atual: o último dos mundos visitados, ou o inicial.
export function localAtual(build) {
  const v = build.mundosVisitados || [];
  if (v.length) {
    const u = v[v.length - 1];
    return { mundo: u.mundo || '', condicao: u.condicao || '', dr: Number(u.dr) || 1 };
  }
  return { mundo: build.mundo || '', condicao: build.condicao || '', dr: Number(build.dr) || 1 };
}

// ---------------------------------------------------------------------------
// Banco de personagens (o banco juntado do Builder: [nome, obraIdx, sub, tier, tags, origem])

function indiceDoBanco(dados) {
  if (dados.__banco) return dados.__banco;
  const banco = dados.banco || { obras: [], personagens: [] };
  const porNome = new Map();
  const porObra = new Map();
  const obraNorm = banco.obras.map((o) => normalizarNome(o));
  banco.personagens.forEach((p, k) => {
    const n = normalizarNome(p[0]);
    if (!porNome.has(n)) porNome.set(n, []);
    porNome.get(n).push(k);
    const o = p[1];
    if (!porObra.has(o)) porObra.set(o, []);
    porObra.get(o).push(k);
  });
  const ix = { banco, porNome, porObra, obraNorm, cacheObra: new Map() };
  try {
    Object.defineProperty(dados, '__banco', { value: ix, enumerable: false });
  } catch (e) {
    /* congelado */
  }
  return ix;
}

export function tagsDoTexto(t) {
  return String(t || '')
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter((s) => SIGLAS_DE_PODER.includes(s));
}

function registroDoBanco(ix, k) {
  const p = ix.banco.personagens[k];
  return { nome: p[0], obra: ix.banco.obras[p[1]] || '', sub: p[2] || '', tier: p[3], tags: tagsDoTexto(p[4]), indice: k };
}

// Personagem do banco por nome (e obra, para desempatar).
export function acharNoBanco(dados, nome, obra) {
  const ix = indiceDoBanco(dados);
  const ks = ix.porNome.get(normalizarNome(nome)) || [];
  if (!ks.length) return null;
  if (obra) {
    const on = normalizarNome(obra);
    const k = ks.find((i) => ix.obraNorm[ix.banco.personagens[i][1]] === on);
    if (k !== undefined) return registroDoBanco(ix, k);
    const idx = indicesDaObra(dados, obra);
    const k2 = ks.find((i) => idx.includes(ix.banco.personagens[i][1]));
    if (k2 !== undefined) return registroDoBanco(ix, k2);
  }
  return registroDoBanco(ix, ks[0]);
}

function palavrasDe(s) {
  const vazias = new Set(['the', 'of', 'a', 'no', 'and', 'de', 'series', 'dlc']);
  return new Set(normalizarNome(s).split(' ').filter((w) => w && !vazias.has(w)));
}

// Índices das obras do banco que correspondem ao nome de um mundo (ou de uma obra).
// Ordem: apelido em dados.jogo.apelidos, nome igual, nome parecido.
export function indicesDaObra(dados, obra) {
  const ix = indiceDoBanco(dados);
  const chave = normalizarNome(obra);
  if (ix.cacheObra.has(chave)) return ix.cacheObra.get(chave);
  const apelidos = (dados.jogo && dados.jogo.apelidos && dados.jogo.apelidos.obras) || {};
  const alvos = [obra].concat(apelidos[obra] || []);
  const achados = new Set();
  for (const a of alvos) {
    const n = normalizarNome(a);
    ix.obraNorm.forEach((o, i) => {
      if (o === n) achados.add(i);
    });
  }
  if (!achados.size) {
    const A = palavrasDe(obra);
    let melhor = 0;
    const notas = [];
    ix.obraNorm.forEach((o, i) => {
      const B = palavrasDe(o);
      if (!A.size || !B.size) return;
      let comum = 0;
      for (const w of A) if (B.has(w)) comum++;
      const nota = comum / Math.max(A.size, B.size);
      if (nota > melhor) melhor = nota;
      notas.push([i, nota]);
    });
    if (melhor >= 0.5) for (const [i, nota] of notas) if (nota === melhor) achados.add(i);
  }
  const lista = [...achados];
  ix.cacheObra.set(chave, lista);
  return lista;
}

// Personagens da obra do mundo, com filtro de tier (números; imaginários ficam de fora).
export function personagensDaObra(dados, obra, { tierMin = 1, tierMax = 10 } = {}) {
  const ix = indiceDoBanco(dados);
  const out = [];
  for (const i of indicesDaObra(dados, obra)) {
    for (const k of ix.porObra.get(i) || []) {
      const t = ix.banco.personagens[k][3];
      if (typeof t !== 'number' || t < tierMin || t > tierMax) continue;
      out.push(registroDoBanco(ix, k));
    }
  }
  return out;
}

// O mundo (nome da lista oficial) é dessa obra? Nome igual, apelido ou obra do banco em comum.
export function mundoEhDaObra(dados, mundo, obra) {
  if (!mundo || !obra) return false;
  if (normalizarNome(mundo) === normalizarNome(obra)) return true;
  const a = indicesDaObra(dados, mundo);
  const b = indicesDaObra(dados, obra);
  return a.some((i) => b.includes(i));
}

export function obraTemPersonagens(dados, obra) {
  return personagensDaObra(dados, obra).length > 0;
}

// Mundos da lista oficial: [{ mundo, condicao, dr }].
export function listaDeMundos(dados) {
  const m = (dados.mundos && dados.mundos.mundos) || [];
  return m.map(([mundo, condicao, dr]) => ({ mundo, condicao, dr }));
}

// Chave estável de uma pessoa (contractor ou companion).
export function chaveDaPessoa(nome, obra) {
  return normalizarNome(nome) + '|' + normalizarNome(obra || '');
}

export function mesmaObra(a, b) {
  return normalizarNome(a) === normalizarNome(b);
}
