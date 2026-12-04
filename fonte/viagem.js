// Viagem entre mundos: o portal do Exit Stage Left e o mundo novo que uma missão standard ou
// grand abre (docs/design.md#viagem).
import { listaDeMundos, obraTemPersonagens } from './leitura.js';
import { sortearPorPeso } from './sorte.js';
import { PROGRESSO_DO_PORTAL, PROGRESSO_POR_EXPLORACAO } from './regras.js';
import { registrarMundo } from './escrita.js';
import { chaveDoMundo } from './mundo.js';
import { liberarDialogo, maiorDrVisitado } from './contrato.js';

export function progressoDoPortal(jogo, local) {
  return (jogo.portal.progresso && jogo.portal.progresso[chaveDoMundo(local)]) || 0;
}

// Mundos com mapa que não estão na lista oficial (Nekopara): o mapa diz o DR, pela tabela não
// oficial (`foraDaLista` em dados/mundos/<id>.json). Entram no sorteio do portal como os outros.
export function mundosForaDaLista(dados) {
  return ((dados.jogo && dados.jogo.mundos) || []).filter((m) => m.foraDaLista && m.obra).map((m) => ({ mundo: m.obra, condicao: m.foraDaLista.condicao || '', dr: m.foraDaLista.dr }));
}

function opcoesDeMundo(jogo, ctx, n) {
  const atual = chaveDoMundo(ctx.local);
  const todos = listaDeMundos(ctx.dados).concat(mundosForaDaLista(ctx.dados)).filter((m) => chaveDoMundo(m) !== atual && Math.abs(m.dr - ctx.local.dr) <= 1);
  const restantes = todos.slice();
  const out = [];
  while (out.length < n && restantes.length) {
    const m = sortearPorPeso(jogo.sorte, restantes, (x) => (obraTemPersonagens(ctx.dados, x.mundo) ? 3 : 1));
    out.push(m);
    restantes.splice(restantes.indexOf(m), 1);
  }
  return out;
}

// Abre o portal. motivo: 'portal' (Exit Stage Left) ou 'missao'.
export function abrirPortal(jogo, ctx, g, motivo) {
  // O Gateway do Stronghold oferece uma pequena seleção (stronghold.md#gateways-e-mundos-novos).
  // Universal Calibration: o algoritmo de mira oferece mais mundos (I: +1; II: +1 de novo).
  const calibracao = (g.viagem.includes('calibracao') ? 1 : 0) + (g.viagem.includes('calibracao2') ? 1 : 0);
  const n = (g.viagem.includes('escolher7') ? 7 : motivo === 'gateway' ? 3 : 1) + calibracao;
  // Interesting Times: o mundo novo tem o maior DR que o séquito já enfrentou.
  const piso = g.contrato && g.contrato.temposInteressantes ? maiorDrVisitado(jogo.build) : 0;
  const opcoes = opcoesDeMundo(jogo, ctx, n).map((m) => ({ ...m, dr: Math.max(m.dr, piso), visitado: false }));
  if (g.viagem.includes('voltar')) {
    const atual = chaveDoMundo(ctx.local);
    const vistos = [{ mundo: jogo.build.mundo, condicao: jogo.build.condicao, dr: jogo.build.dr }].concat(jogo.build.mundosVisitados || []);
    const ja = new Set();
    for (const v of vistos) {
      const k = chaveDoMundo(v);
      if (k === atual || ja.has(k)) continue;
      ja.add(k);
      opcoes.push({ mundo: v.mundo, condicao: v.condicao || '', dr: Number(v.dr) || 1, visitado: true });
    }
  }
  if (!opcoes.length) return null;
  jogo.portal.aberto = { motivo, opcoes, dia: jogo.dia };
  return jogo.portal.aberto;
}

// A barra de progresso vale com Exit Stage Left; sem ele, no mundo de partida (Delayed
// Exploration, o padrão) ou em todo mundo (Limited Exploration): negociacoes-intensity.md#new-worlds.
export function barraDoPortalAtiva(jogo, local, g) {
  if (g.viagem.includes('portal')) return true;
  const ex = (g.contrato && g.contrato.exploracao) || 'adiada';
  if (ex === 'limitada') return true;
  if (ex === 'adiada') return chaveDoMundo(local) === chaveDoMundo({ mundo: jogo.build.mundo, condicao: jogo.build.condicao });
  return false;
}

// Exploração enche a barra do Exit Stage Left. Devolve a mensagem quando o portal abre.
export function avancarPortal(jogo, ctx, g) {
  if (!barraDoPortalAtiva(jogo, ctx.local, g) || jogo.portal.aberto) return null;
  const k = chaveDoMundo(ctx.local);
  jogo.portal.progresso = jogo.portal.progresso || {};
  const passo = Math.round(PROGRESSO_POR_EXPLORACAO * (1 + (g.exploracao.portal || 0) / 100));
  // A dica do informante (servicos.js) entra na próxima exploração.
  const dica = jogo.bonusDePortal || 0;
  jogo.bonusDePortal = 0;
  jogo.portal.progresso[k] = Math.min(PROGRESSO_DO_PORTAL, (jogo.portal.progresso[k] || 0) + passo + dica);
  if (jogo.portal.progresso[k] >= PROGRESSO_DO_PORTAL) {
    jogo.portal.progresso[k] = 0;
    liberarDialogo(jogo, ctx.local);
    if (abrirPortal(jogo, ctx, g, 'portal')) return 'A barra do Exit Stage Left encheu: um portal se abre por dois minutos.';
  }
  return null;
}

// Rainbow Bridge: a sala de portais abre para o mundo de partida e todo mundo já visitado.
export function abrirPonte(jogo, ctx) {
  const atual = chaveDoMundo(ctx.local);
  const vistos = [{ mundo: jogo.build.mundo, condicao: jogo.build.condicao, dr: jogo.build.dr }].concat(jogo.build.mundosVisitados || []);
  const ja = new Set([atual]);
  const opcoes = [];
  for (const v of vistos) {
    const k = chaveDoMundo(v);
    if (ja.has(k)) continue;
    ja.add(k);
    opcoes.push({ mundo: v.mundo, condicao: v.condicao || '', dr: Number(v.dr) || 1, visitado: true });
  }
  if (!opcoes.length) return null;
  jogo.portal.aberto = { motivo: 'ponte', opcoes, dia: jogo.dia };
  return jogo.portal.aberto;
}

export function viajar(jogo, indice) {
  const p = jogo.portal.aberto;
  if (!p || !p.opcoes[indice]) return null;
  const destino = p.opcoes[indice];
  registrarMundo(jogo, destino);
  jogo.portal.aberto = null;
  return destino;
}

export function fecharPortal(jogo) {
  jogo.portal.aberto = null;
}
