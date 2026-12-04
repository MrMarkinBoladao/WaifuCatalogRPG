// Other Perks com peça própria no jogo (outros-perks/*.md). Puro: sem DOM.
// Como o RPG aplica, em docs/design.md#other-perks:
//   Power Swap: troca o tier de um membro (ou do contractor) pelo do dono do poder; o motor do
//     Builder cobra a diferença. O tier novo fica em jogo.membros[chave].tierSwap.
//   Added Potential: cada compra é uma habilidade local adormecida; 5 treinos a despertam (+5% de
//     ataque no contractor, por habilidade desperta).
//   Meta Shift: uma vez por semana em cada mundo, um sacrifício de material de ficção desfaz a
//     diferença do cânone que mais atrapalha (ou, sem nenhuma, deixa os preços 10% menores).
//   Blank Slate: o portal pode levar a um paralelo intocado de um mundo visitado (história, flags,
//     diferenças e lugares descobertos zerados).
//   Target Tracker: o app mostra onde estão agora os conhecidos do mundo que têm rotina.
//   Bifurcation: membros com forma alternativa (tags Dragon ou Polymorph) ganham a ação Duas formas;
//     a compra vale para um membro por vez, e dez compras valem para todos.
import { resultadoDaBuild } from './leitura.js';
import { rotinaDe, chaveDoMundo } from './mundo.js';
import { normalizarNome } from '../vendor/builder/fonte/motor.js';

export const TREINOS_DO_POTENCIAL = 5;
export const BONUS_DO_POTENCIAL = 5; // % de ataque por habilidade desperta
export const DIAS_DO_META_SHIFT = 7;
export const TAGS_DE_FORMA_ALTERNATIVA = ['dg', 'pl'];

function quantasDaOpcao(jogo, dados, id) {
  return (resultadoDaBuild(jogo, dados).posse || {})[id] || 0;
}

// --- Power Swap -------------------------------------------------------------

export function tierDoPowerSwap(jogo, chave) {
  const est = jogo.membros && jogo.membros[chave];
  return est && est.tierSwap ? est.tierSwap : null;
}

// --- Added Potential --------------------------------------------------------

export function estadoDoPotencial(jogo, dados) {
  const compradas = quantasDaOpcao(jogo, dados, 'outros-perks/added-potential');
  const p = (jogo.potencial = jogo.potencial || { treinos: 0 });
  const despertas = Math.min(compradas, Math.floor(p.treinos / TREINOS_DO_POTENCIAL));
  return { compradas, treinos: p.treinos, despertas, faltam: compradas > despertas ? TREINOS_DO_POTENCIAL - (p.treinos % TREINOS_DO_POTENCIAL) : 0 };
}

// Um treino a mais. Devolve a mensagem quando uma habilidade desperta.
export function treinarPotencial(jogo, dados) {
  const antes = estadoDoPotencial(jogo, dados);
  if (antes.compradas <= antes.despertas) return [];
  jogo.potencial.treinos++;
  const depois = estadoDoPotencial(jogo, dados);
  return depois.despertas > antes.despertas ? ['Added Potential: a habilidade local adormecida desperta, depois de muito treino (+' + BONUS_DO_POTENCIAL + '% de ataque).'] : [];
}

// --- Meta Shift -------------------------------------------------------------

// A diferença do cânone que mais atrapalha: preços altos, inimigos fortes, reputação negativa.
function pesoDaVariacao(d) {
  if (d.tipo === 'precos') return d.fator > 1 ? d.fator - 1 : 0;
  if (d.tipo === 'inimigos') return d.fator > 1 ? d.fator - 1 : 0;
  if (d.tipo === 'reputacao') return d.valor < 0 ? -d.valor / 100 : 0;
  return 0;
}

export function podeMetaShift(jogo, dados, local) {
  if (quantasDaOpcao(jogo, dados, 'outros-perks/meta-shift') <= 0) return { pode: false, motivo: 'Isso pede Meta Shift.' };
  const ultimo = ((jogo.metaShift || {})[chaveDoMundo(local)]) || null;
  if (ultimo != null && jogo.dia - ultimo < DIAS_DO_META_SHIFT) return { pode: false, motivo: 'O mundo ainda está absorvendo o último sacrifício (volta no dia ' + (ultimo + DIAS_DO_META_SHIFT) + ').' };
  return { pode: true };
}

// Faz o sacrifício. desfazerReputacao(faccao, valor): quem chama acerta a reputação.
export function sacrificarMaterial(jogo, dados, local, desfazerReputacao) {
  const p = podeMetaShift(jogo, dados, local);
  if (!p.pode) return { ok: false, motivo: p.motivo };
  const k = chaveDoMundo(local);
  jogo.metaShift = jogo.metaShift || {};
  jogo.metaShift[k] = jogo.dia;
  jogo.variacoes = jogo.variacoes || {};
  const lista = jogo.variacoes[k] || (jogo.variacoes[k] = []);
  let pior = -1;
  lista.forEach((d, i) => {
    if (pesoDaVariacao(d) > 0 && (pior < 0 || pesoDaVariacao(d) > pesoDaVariacao(lista[pior]))) pior = i;
  });
  if (pior >= 0) {
    const [d] = lista.splice(pior, 1);
    if (d.tipo === 'reputacao' && desfazerReputacao) desfazerReputacao(d.faccao, -d.valor);
    return { ok: true, mensagens: ['O material de ficção queima no app, e o mundo se reescreve: ' + (d.texto || 'uma diferença do cânone') + ' Isso deixa de ser verdade.'] };
  }
  lista.push({ tipo: 'precos', fator: 0.9, texto: 'Um sacrifício de Meta Shift deixou as coisas um pouco mais baratas aqui.' });
  return { ok: true, mensagens: ['O material de ficção queima no app. Sem nada para desfazer, o mundo fica um pouco mais generoso: preços 10% menores.'] };
}

// --- Blank Slate ------------------------------------------------------------

export function temBlankSlate(jogo, dados) {
  return quantasDaOpcao(jogo, dados, 'outros-perks/blank-slate') > 0;
}

// Um paralelo intocado: zera o que a partida guardou sobre aquele mundo.
export function zerarMundo(jogo, local) {
  const k = chaveDoMundo(local);
  for (const campo of ['flags', 'variacoes', 'descobertos', 'lugares', 'reputacao', 'metaShift']) {
    if (jogo[campo] && jogo[campo][k] !== undefined) delete jogo[campo][k];
  }
  jogo.paralelos = jogo.paralelos || {};
  jogo.paralelos[k] = (jogo.paralelos[k] || 0) + 1;
}

// --- Target Tracker ---------------------------------------------------------

// Conhecidos do mundo atual com rotina: onde estão agora. lugares: id -> nome.
export function rastrearConhecidos(jogo, dados, mapa, periodo, ehDaObra) {
  if (quantasDaOpcao(jogo, dados, 'outros-perks/target-tracker') <= 0) return null;
  const out = [];
  for (const r of Object.values(jogo.relacoes || {})) {
    if (r.capturada || !ehDaObra(r.obra)) continue;
    const rot = rotinaDe(mapa, r.nome);
    const id = rot && rot[periodo];
    const lugar = id ? (mapa.lugares || []).find((l) => l.id === id) : null;
    out.push({ nome: r.nome, lugar: lugar ? lugar.nome : null });
  }
  return out.sort((a, b) => normalizarNome(a.nome).localeCompare(normalizarNome(b.nome)));
}

// --- Bifurcation ------------------------------------------------------------

// Quem ganha a ação Duas formas: os membros com forma alternativa, na ordem do séquito, um por
// compra (dez compras: todos).
export function membrosBifurcados(jogo, dados, membros) {
  const n = quantasDaOpcao(jogo, dados, 'outros-perks/bifurcation');
  if (n <= 0) return new Set();
  const aptos = membros.filter((m) => (m.tags || []).some((t) => TAGS_DE_FORMA_ALTERNATIVA.includes(t)));
  return new Set((n >= 10 ? aptos : aptos.slice(0, n)).map((m) => m.chave));
}
