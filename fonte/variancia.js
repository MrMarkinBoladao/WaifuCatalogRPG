// World Variance e Dimensional Resonance (negociacoes-intensity.md#world-variance e
// #dimensional-resonance). Puro: sem DOM. Como o RPG aplica, em docs/design.md#variância-e-ressonância.
//
// World Variance: cada mundo, na primeira vez que o grupo chega, ganha diferenças do cânone,
// sorteadas com uma sorte própria do mundo (a mesma partida sempre gera as mesmas). Quantas e quão
// fortes depende da cláusula: Pinpoint Lock nenhuma, Close Enough uma pequena (o padrão), Wild Shot
// duas, Spray and Pray três e mais fortes. Close Enough nunca mexe na força do mundo.
//
// Dimensional Resonance: So Far Away (padrão) não muda nada; Closer Than They Appear deixa todo
// portal voltar a qualquer mundo visitado; Brave New Worlds também abre portais ao acaso em lugares
// remotos, às vezes com invasão; Not in Kansas Anymore, além disso, pode levar a um mundo novo.
import { normalizarNome } from '../vendor/builder/fonte/motor.js';
import { listaDeMundos, personagensDaObra, chaveDaPessoa, mundoEhDaObra } from './leitura.js';
import { chaveDoMundo } from './mundo.js';
import { novaSorte, sortearDaLista, sortearInteiro, embaralhar, hashDoTexto, passouNaChance } from './sorte.js';
import { faccoesDoMundo, mudarReputacao } from './reputacao.js';

export const NIVEL_DA_VARIANCIA = { fiel: 0, perto: 1, longe: 2, caos: 3 };
// Chance, por exploração em lugar remoto, de um portal de ressonância abrir.
export const CHANCE_DE_PORTAL_DE_RESSONANCIA = 0.04;
// Desses portais, quantos trazem uma invasão do outro lado.
export const CHANCE_DE_INVASAO = 0.3;
// Not in Kansas Anymore: chance, por exploração em lugar remoto, de achar um mundo novo.
export const CHANCE_DE_MUNDO_NOVO = 0.03;

// Tipos de diferença, por nível mínimo. `forte` só aparece com Spray and Pray.
const TIPOS_DE_VARIACAO = [
  { tipo: 'reputacao', nivel: 1 },
  { tipo: 'precos', nivel: 1 },
  { tipo: 'inimigos', nivel: 1 },
  { tipo: 'residentes', nivel: 2 },
  { tipo: 'inimigos-fortes', nivel: 3 },
];

function sorteDoMundo(jogo, local) {
  // Blank Slate (perks.js): cada paralelo novo do mesmo mundo sorteia diferenças novas.
  const paralelo = ((jogo.paralelos || {})[chaveDoMundo(local)]) || 0;
  return novaSorte(hashDoTexto(String(jogo.semente || 1) + '|' + chaveDoMundo(local) + (paralelo ? '|' + paralelo : '')));
}

// Pessoas de outras obras que vivem aqui como versões locais (Wild Shot: "elencos refeitos com
// versões locais de gente de outras obras").
function sortearResidentes(dados, local, sorte, n) {
  const dr = Number(local.dr) || 1;
  const outros = listaDeMundos(dados).filter((m) => chaveDoMundo(m) !== chaveDoMundo(local) && !mundoEhDaObra(dados, local.mundo, m.mundo));
  const out = [];
  const vistos = new Set();
  for (let tentativa = 0; tentativa < n * 8 && out.length < n; tentativa++) {
    const m = sortearDaLista(sorte, outros);
    if (!m) break;
    const pessoas = personagensDaObra(dados, m.mundo, { tierMin: Math.max(1, dr - 2), tierMax: Math.min(10, dr + 1) });
    if (!pessoas.length) continue;
    const p = sortearDaLista(sorte, pessoas);
    const k = chaveDaPessoa(p.nome, p.obra);
    if (vistos.has(k)) continue;
    vistos.add(k);
    out.push({ nome: p.nome, obra: p.obra });
  }
  return out;
}

function descreverVariacao(d, mapa) {
  switch (d.tipo) {
    case 'reputacao': {
      const f = faccoesDoMundo(mapa)[d.faccao];
      const nome = f ? f.nome : d.faccao;
      return d.valor > 0 ? 'Aqui, ' + nome + ' já ouviu falar bem do grupo antes de conhecê-lo (reputação ' + d.valor + ').' : 'Aqui, ' + nome + ' desconfia do grupo desde o primeiro dia (reputação ' + d.valor + ').';
    }
    case 'precos':
      return d.fator > 1 ? 'Tudo custa mais caro neste mundo: os serviços pagos com o salário saem ' + Math.round((d.fator - 1) * 100) + '% acima do normal.' : 'A vida é mais barata neste mundo: os serviços pagos com o salário saem ' + Math.round((1 - d.fator) * 100) + '% abaixo do normal.';
    case 'inimigos':
      return d.fator > 1 ? 'Os inimigos comuns daqui são um pouco mais duros que no cânone (+' + Math.round((d.fator - 1) * 100) + '%).' : 'Os inimigos comuns daqui são um pouco mais fracos que no cânone (' + Math.round((d.fator - 1) * 100) + '%).';
    case 'residentes':
      return 'O elenco deste mundo tem versões locais de gente de outras obras: ' + d.pessoas.map((p) => p.nome + ' (' + p.obra + ')').join(', ') + '.';
    default:
      return '';
  }
}

// Diferenças de um mundo: [{ tipo, ..., texto }]. Sorteia na primeira vez e guarda na partida.
// Devolve também `novas` (mensagens) quando acabou de sortear.
export function variacoesDoMundo(jogo, dados, local, mapa, nivel) {
  jogo.variacoes = jogo.variacoes || {};
  const k = chaveDoMundo(local);
  if (jogo.variacoes[k]) return { lista: jogo.variacoes[k], novas: [] };
  const lista = [];
  if (nivel > 0) {
    const sorte = sorteDoMundo(jogo, local);
    const forte = nivel >= 3;
    const quantas = nivel === 1 ? 1 : nivel === 2 ? 2 : 3;
    const tipos = embaralhar(sorte, TIPOS_DE_VARIACAO.filter((t) => t.nivel <= nivel).map((t) => t.tipo));
    for (const tipo of tipos) {
      if (lista.length >= quantas) break;
      const sinal = sortearInteiro(sorte, 0, 1) ? 1 : -1;
      if (tipo === 'reputacao') {
        const ids = Object.keys(faccoesDoMundo(mapa));
        if (!ids.length) continue;
        lista.push({ tipo, faccao: sortearDaLista(sorte, ids), valor: sinal * (forte ? 30 : 15) });
      } else if (tipo === 'precos') {
        lista.push({ tipo, fator: sinal > 0 ? (forte ? 1.5 : 1.25) : forte ? 0.6 : 0.8 });
      } else if (tipo === 'inimigos') {
        lista.push({ tipo, fator: sinal > 0 ? 1.1 : 0.9 });
      } else if (tipo === 'inimigos-fortes') {
        lista.push({ tipo: 'inimigos', fator: 1.25 });
      } else if (tipo === 'residentes') {
        const pessoas = sortearResidentes(dados, local, sorte, forte ? 6 : 3);
        if (pessoas.length) lista.push({ tipo, pessoas });
      }
    }
    for (const d of lista) d.texto = descreverVariacao(d, mapa);
  }
  jogo.variacoes[k] = lista;
  const novas = [];
  for (const d of lista) {
    if (d.tipo === 'reputacao') mudarReputacao(jogo, local, mapa, d.faccao, d.valor, { comRivais: false });
  }
  if (lista.length) novas.push('Este mundo não é exatamente o do cânone. ' + lista.map((d) => d.texto).join(' '));
  return { lista, novas };
}

function variacoesDoTipo(jogo, local, tipo) {
  return ((jogo.variacoes || {})[chaveDoMundo(local)] || []).filter((d) => d.tipo === tipo);
}

// Multiplicador dos serviços pagos com salário no mundo atual.
export function fatorDePrecoDoMundo(jogo, local) {
  return variacoesDoTipo(jogo, local, 'precos').reduce((f, d) => f * d.fator, 1);
}

// Multiplicador dos atributos dos inimigos genéricos no mundo atual.
export function fatorDeInimigosDoMundo(jogo, local) {
  return variacoesDoTipo(jogo, local, 'inimigos').reduce((f, d) => f * d.fator, 1);
}

// Versões locais de gente de outras obras (registros do banco), para os encontros com qualquer um.
export function residentesDoMundo(jogo, dados, local, { tierMin = 1, tierMax = 10 } = {}) {
  const out = [];
  for (const d of variacoesDoTipo(jogo, local, 'residentes')) {
    for (const p of d.pessoas) {
      const b = personagensDaObra(dados, p.obra, { tierMin, tierMax }).find((x) => normalizarNome(x.nome) === normalizarNome(p.nome));
      if (b) out.push(b);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Dimensional Resonance: depois de explorar um lugar remoto (sem a tag `seguro`).
// Devolve { tipo: 'portal' | 'mundo-novo', invasao } ou null.
export function sortearRessonancia(jogo, modo, lugar) {
  if (!lugar || (lugar.tags || []).includes('seguro') || lugar.casa) return null;
  if (modo === 'kansas' && passouNaChance(jogo.sorte, CHANCE_DE_MUNDO_NOVO)) return { tipo: 'mundo-novo', invasao: false };
  if ((modo === 'portais' || modo === 'kansas') && passouNaChance(jogo.sorte, CHANCE_DE_PORTAL_DE_RESSONANCIA)) {
    return { tipo: 'portal', invasao: passouNaChance(jogo.sorte, CHANCE_DE_INVASAO) };
  }
  return null;
}
