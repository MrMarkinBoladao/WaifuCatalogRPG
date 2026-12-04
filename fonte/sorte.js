// Sorte com semente: o jogo nunca usa Math.random. O estado é um objeto { s } guardado na
// partida, então a mesma partida gravada e reaberta continua a mesma sequência, e os testes
// e o simulador são reproduzíveis.

export function novaSorte(semente) {
  return { s: (semente >>> 0) || 1 };
}

// Número em [0, 1). Algoritmo mulberry32.
export function sortear(sorte) {
  sorte.s = (sorte.s + 0x6d2b79f5) >>> 0;
  let t = sorte.s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// Inteiro de min a max, os dois inclusive.
export function sortearInteiro(sorte, min, max) {
  return min + Math.floor(sortear(sorte) * (max - min + 1));
}

export function sortearDaLista(sorte, itens) {
  if (!itens.length) return undefined;
  return itens[Math.floor(sortear(sorte) * itens.length)];
}

// Item por peso: pesoDe(item) devolve um número >= 0.
export function sortearPorPeso(sorte, itens, pesoDe) {
  let total = 0;
  for (const it of itens) total += Math.max(0, pesoDe(it));
  if (total <= 0) return undefined;
  let r = sortear(sorte) * total;
  for (const it of itens) {
    r -= Math.max(0, pesoDe(it));
    if (r < 0) return it;
  }
  return itens[itens.length - 1];
}

export function passouNaChance(sorte, p) {
  return sortear(sorte) < p;
}

// Embaralha uma cópia da lista.
export function embaralhar(sorte, itens) {
  const a = itens.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(sortear(sorte) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Hash estável de um texto (FNV-1a), para a variação pessoal de cada personagem.
export function hashDoTexto(s) {
  let h = 0x811c9dc5;
  const t = String(s || '');
  for (let i = 0; i < t.length; i++) {
    h ^= t.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}
