// Stronghold e Devotion (sanctuaries-e-strongholds/stronghold.md). Puro: sem DOM.
// Como o RPG aplica, em docs/design.md#stronghold.
//   Devotion: companions dedicadas à Citadel (a casa) ficam lá, fora das lutas, e dão Devotion
//   Points: o preço oficial do tier delas. A dedicação leva 24 horas para valer.
//   O DP é um fundo: Layers (10 DP cada) viram cômodos com efeito; Gateways (5 DP cada) levam uma
//   semana para se formar e abrem caminho para mundos novos. Se o DP cai, o que passou do fundo
//   se desfaz (o mais novo primeiro).
//   Stronghold Commander: uma dedicada triplica o próprio DP, e o fundo se multiplica pelo tier
//   dela (4 a 6: x2; 7 a 9: x3; 10 ou imaginário: x4).
import { precoDoTier } from '../vendor/builder/fonte/motor.js';
import { resultadoDaBuild } from './leitura.js';
import { membrosDaPartida } from './grupo.js';
import { DP_POR_CAMADA, DP_POR_GATEWAY, DIAS_DO_GATEWAY, COMODOS_DO_STRONGHOLD } from './regras.js';

export function estadoDoStronghold(jogo) {
  if (!jogo.stronghold) jogo.stronghold = {};
  const s = jogo.stronghold;
  if (!s.dedicados) s.dedicados = {}; // chave -> dia em que passa a valer
  if (!Array.isArray(s.camadas)) s.camadas = [];
  if (!Array.isArray(s.gateways)) s.gateways = []; // { pronto: dia, usado }
  if (s.comandante === undefined) s.comandante = null;
  return s;
}

export function temStronghold(jogo, dados) {
  return ((resultadoDaBuild(jogo, dados).posse || {})['sanctuaries-e-strongholds/stronghold'] || 0) > 0;
}

function temComandante(jogo, dados) {
  return ((resultadoDaBuild(jogo, dados).posse || {})['sanctuaries-e-strongholds/stronghold-commander'] || 0) > 0;
}

// DP de um membro: o preço oficial do tier dele, pelo motor do Builder (tier imaginário vale
// como tier 10, já que o preço dele é em IMG).
function dpDoTier(dados, tierNum) {
  const p = precoDoTier(dados.economia, tierNum > 10 ? 10 : tierNum);
  return (p && p.creditos) || 0;
}

function multiplicadorDoComandante(tierNum) {
  if (tierNum >= 10) return 4;
  if (tierNum >= 7) return 3;
  if (tierNum >= 4) return 2;
  return 1;
}

// O fundo de Devotion Points: quem já vale, quanto cada uma dá, e o total.
export function devotionPoints(jogo, dados) {
  const s = estadoDoStronghold(jogo);
  const membros = membrosDaPartida(jogo, dados);
  const linhas = [];
  let total = 0;
  let mult = 1;
  for (const [chave, desde] of Object.entries(s.dedicados)) {
    const m = membros.find((x) => x.chave === chave);
    if (!m || desde > jogo.dia) continue;
    let dp = dpDoTier(dados, m.tierNum);
    if (s.comandante === chave && temComandante(jogo, dados)) {
      dp *= 3;
      mult = multiplicadorDoComandante(m.tierNum);
    }
    linhas.push({ chave, nome: m.nome, dp });
    total += dp;
  }
  const usado = s.camadas.length * DP_POR_CAMADA + s.gateways.filter((g) => !g.usado).length * DP_POR_GATEWAY;
  return { linhas, base: total, total: total * mult, multiplicador: mult, usado, livre: total * mult - usado };
}

// Dedicar (ou tirar) alguém: vale no dia seguinte; quem está dedicado não luta.
export function dedicar(jogo, dados, chave, sim) {
  if (!temStronghold(jogo, dados)) return { ok: false, motivo: 'A Devotion pede o Stronghold.' };
  const s = estadoDoStronghold(jogo);
  const m = membrosDaPartida(jogo, dados).find((x) => x.chave === chave && !x.ehContractor);
  if (!m) return { ok: false, motivo: 'Só companions se dedicam.' };
  if (sim) s.dedicados[chave] = jogo.dia + 1;
  else {
    delete s.dedicados[chave];
    if (s.comandante === chave) s.comandante = null;
  }
  const msgs = sim ? [m.nome + ' vai para a Citadel e passa a cuidar dela. A Devotion vale a partir de amanhã.'] : [m.nome + ' deixa a Citadel e volta para o séquito.'];
  return { ok: true, mensagens: msgs.concat(acertarFundo(jogo, dados)) };
}

export function nomearComandante(jogo, dados, chave) {
  if (!temComandante(jogo, dados)) return { ok: false, motivo: 'Isso pede o Stronghold Commander.' };
  const s = estadoDoStronghold(jogo);
  if (!s.dedicados[chave]) return { ok: false, motivo: 'O Commander tem de estar dedicado ao Stronghold.' };
  s.comandante = chave;
  return { ok: true };
}

// Uma Layer nova vira um cômodo.
export function construirCamada(jogo, dados, comodo) {
  if (!COMODOS_DO_STRONGHOLD[comodo]) return { ok: false, motivo: 'Cômodo desconhecido.' };
  const f = devotionPoints(jogo, dados);
  if (f.livre < DP_POR_CAMADA) return { ok: false, motivo: 'Faltam Devotion Points (uma Layer custa ' + DP_POR_CAMADA + ').' };
  estadoDoStronghold(jogo).camadas.push(comodo);
  return { ok: true, mensagens: ['Uma Layer nova se escava na Citadel: ' + COMODOS_DO_STRONGHOLD[comodo].nome + '.'] };
}

// Um Gateway leva uma semana para se formar; pronto, abre caminho para um mundo novo.
export function construirGateway(jogo, dados) {
  const f = devotionPoints(jogo, dados);
  if (f.livre < DP_POR_GATEWAY) return { ok: false, motivo: 'Faltam Devotion Points (um Gateway custa ' + DP_POR_GATEWAY + ').' };
  const pronto = jogo.dia + DIAS_DO_GATEWAY;
  estadoDoStronghold(jogo).gateways.push({ pronto, usado: false });
  return { ok: true, mensagens: ['Um Gateway começa a se formar na Citadel. Fica pronto no dia ' + pronto + '.'] };
}

export function gatewayPronto(jogo) {
  return estadoDoStronghold(jogo).gateways.find((g) => !g.usado && g.pronto <= jogo.dia) || null;
}

export function usarGateway(jogo) {
  const g = gatewayPronto(jogo);
  if (g) g.usado = true;
  return g;
}

// Se o fundo caiu (alguém saiu, foi vendida ou morreu), o que passou do fundo se desfaz.
export function acertarFundo(jogo, dados) {
  const s = estadoDoStronghold(jogo);
  const membros = new Set(membrosDaPartida(jogo, dados).map((m) => m.chave));
  for (const k of Object.keys(s.dedicados)) if (!membros.has(k)) delete s.dedicados[k];
  if (s.comandante && !s.dedicados[s.comandante]) s.comandante = null;
  const msgs = [];
  let f = devotionPoints(jogo, dados);
  while (f.livre < 0 && (s.camadas.length || s.gateways.some((g) => !g.usado))) {
    const gi = s.gateways.map((g, i) => (!g.usado ? i : -1)).filter((i) => i >= 0).pop();
    if (gi != null && gi >= 0) {
      s.gateways.splice(gi, 1);
      msgs.push('Sem Devotion para sustentar, um Gateway em formação se desfaz.');
    } else {
      const c = s.camadas.pop();
      msgs.push('Sem Devotion para sustentar, a Layer do ' + COMODOS_DO_STRONGHOLD[c].nome.toLowerCase() + ' desaba.');
    }
    f = devotionPoints(jogo, dados);
  }
  return msgs;
}

// Efeito dos cômodos na casa (casa.js e jogo.js perguntam por aqui).
export function comodosDoStronghold(jogo) {
  return new Set(estadoDoStronghold(jogo).camadas);
}

export function resumoDoStronghold(jogo, dados) {
  if (!temStronghold(jogo, dados)) return null;
  const s = estadoDoStronghold(jogo);
  const f = devotionPoints(jogo, dados);
  return {
    ...f,
    dedicados: { ...s.dedicados },
    comandante: s.comandante,
    podeComandante: temComandante(jogo, dados),
    camadas: s.camadas.map((c) => ({ id: c, ...COMODOS_DO_STRONGHOLD[c] })),
    gateways: s.gateways.filter((g) => !g.usado),
    comodos: COMODOS_DO_STRONGHOLD,
  };
}
