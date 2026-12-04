// Reputação por facção e calendário do mundo. Puro: sem DOM. Como funciona:
// docs/design.md#reputação-e-calendário; formato das facções e dos eventos em docs/mundos.md.
import { normalizarNome } from '../vendor/builder/fonte/motor.js';
import { chaveDoMundo } from './mundo.js';
import { avaliarCondicao } from './condicoes.js';
import {
  DIAS_DA_SEMANA, ESTACOES, DIAS_POR_ESTACAO, REPUTACAO_POR_VITORIA, REPUTACAO_POR_CAPTURA, REPUTACAO_DOS_RIVAIS,
  PASSO_DO_BONUS_DE_REPUTACAO, BONUS_MAXIMO_DE_REPUTACAO,
} from './regras.js';

// ---------------------------------------------------------------------------
// Calendário: o dia 1 é uma segunda-feira, no começo da primavera; estações de 30 dias.

export function calendario(dia) {
  const d = Math.max(1, dia);
  return {
    semana: DIAS_DA_SEMANA[(d - 1) % 7],
    numeroDaSemana: ((d - 1) % 7) + 1,
    estacao: ESTACOES[Math.floor((d - 1) / DIAS_POR_ESTACAO) % ESTACOES.length],
  };
}

// Aniversário ("MM-DD", a data real da obra) no calendário do jogo, que comprime o ano em quatro
// estações de 30 dias: março a maio é primavera, junho a agosto verão, setembro a novembro outono,
// dezembro a fevereiro inverno; dentro da estação, a data cai no dia proporcional (1 a 30).
export function diaDoAniversario(mmdd) {
  const [m, d] = String(mmdd || '').split('-').map(Number);
  if (!m || !d) return null;
  const est = Math.floor(((m + 9) % 12) / 3); // mar=0 ... fev=3
  const mesNaEstacao = (m + 9) % 3; // 0, 1, 2
  const diaNaEstacao = Math.min(DIAS_POR_ESTACAO, Math.max(1, Math.ceil(((mesNaEstacao * 31 + d) / 93) * DIAS_POR_ESTACAO)));
  return { estacao: ESTACOES[est], indice: est * DIAS_POR_ESTACAO + diaNaEstacao };
}

export function ehAniversario(mmdd, dia) {
  const a = diaDoAniversario(mmdd);
  if (!a) return false;
  const ano = DIAS_POR_ESTACAO * ESTACOES.length;
  return ((Math.max(1, dia) - 1) % ano) + 1 === a.indice;
}

// Evento do mapa ativo no dia: { semana: 1..7 } (1 = segunda) ou { cada, deslocamento, duracao }.
function eventoNoDia(ev, dia) {
  const d = ev.dias || {};
  if (d.semana) return calendario(dia).numeroDaSemana === d.semana;
  if (d.cada) {
    const desl = d.deslocamento || 0;
    if (dia < desl) return false;
    return (dia - desl) % d.cada < (d.duracao || 1);
  }
  return false;
}

// ctx (opcional): o evento com `quando` só vale se a condição valer (um festival que só existe
// depois de um arco da história).
export function eventosHoje(mapa, dia, ctx = null) {
  return ((mapa && mapa.eventos) || []).filter((ev) => eventoNoDia(ev, dia) && (!ev.quando || (ctx && avaliarCondicao(ev.quando, ctx))));
}

// ---------------------------------------------------------------------------
// Facções do mundo e reputação (de -100 a 100, começa em 0).

export function faccoesDoMundo(mapa) {
  return (mapa && mapa.faccoes) || {};
}

// De que facções a pessoa é: pelo grupo do mapa, pelo `sub` do banco ou por nome.
export function faccoesDe(pessoa, mapa) {
  if (!pessoa) return [];
  const out = [];
  const n = normalizarNome(pessoa.nome);
  const grupos = (mapa && mapa.personagens && mapa.personagens.grupos) || {};
  for (const [id, f] of Object.entries(faccoesDoMundo(mapa))) {
    const porGrupo = f.grupo && (grupos[f.grupo] || []).some((x) => normalizarNome(x) === n);
    const subs = f.sub ? (Array.isArray(f.sub) ? f.sub : [f.sub]).map(normalizarNome) : [];
    const porSub = subs.length && subs.includes(normalizarNome(pessoa.sub || ''));
    const porNome = (f.nomes || []).some((x) => normalizarNome(x) === n);
    if (porGrupo || porSub || porNome) out.push(id);
  }
  return out;
}

function tabelaDeReputacao(jogo, local) {
  jogo.reputacao = jogo.reputacao || {};
  const k = chaveDoMundo(local);
  if (!jogo.reputacao[k]) jogo.reputacao[k] = {};
  return jogo.reputacao[k];
}

export function reputacaoCom(jogo, local, faccao) {
  return tabelaDeReputacao(jogo, local)[faccao] || 0;
}

// Muda a reputação com uma facção; os rivais dela sentem o contrário, mais fraco.
export function mudarReputacao(jogo, local, mapa, faccao, valor, { comRivais = true } = {}) {
  const t = tabelaDeReputacao(jogo, local);
  const f = faccoesDoMundo(mapa)[faccao];
  if (!f || !valor) return [];
  t[faccao] = Math.max(-100, Math.min(100, (t[faccao] || 0) + valor));
  const msgs = ['Reputação com ' + f.nome + ': ' + (valor > 0 ? '+' : '') + valor + ' (' + t[faccao] + ').'];
  if (comRivais) {
    for (const r of f.rivais || []) {
      const rv = Math.round(-valor * REPUTACAO_DOS_RIVAIS);
      if (rv) mudarReputacao(jogo, local, mapa, r, rv, { comRivais: false });
    }
  }
  return msgs;
}

// Vencer ou capturar alguém de uma facção.
export function depoisDeVencerPessoas(ctx, pessoas, { captura = false } = {}) {
  const msgs = [];
  for (const p of pessoas) {
    for (const f of faccoesDe(p, ctx.mapa)) msgs.push(...mudarReputacao(ctx.jogo, ctx.local, ctx.mapa, f, captura ? REPUTACAO_POR_CAPTURA : REPUTACAO_POR_VITORIA));
  }
  return msgs;
}

// Teste social contra alguém de uma facção: a reputação conta (de -4 a +4).
export function bonusDeReputacao(ctx, tipo) {
  if (tipo !== 'social' || !ctx.alvo) return 0;
  let b = 0;
  for (const f of faccoesDe(ctx.alvo, ctx.mapa)) b += Math.trunc(reputacaoCom(ctx.jogo, ctx.local, f) / PASSO_DO_BONUS_DE_REPUTACAO);
  return Math.max(-BONUS_MAXIMO_DE_REPUTACAO, Math.min(BONUS_MAXIMO_DE_REPUTACAO, b));
}

// Para a tela.
export function resumoDaReputacao(jogo, local, mapa) {
  return Object.entries(faccoesDoMundo(mapa)).map(([id, f]) => ({ id, nome: f.nome, valor: reputacaoCom(jogo, local, id) }));
}
