// PvP e Eye Orbs (servicos-e-missoes.md#eye-orbs). Puro: sem DOM.
// Como o RPG aplica, em docs/design.md#pvp-e-eye-orbs.
//
// Os outros contractors são gerados: um codinome de dados/pvp.json e um séquito do banco cujo valor
// (a soma do preço de tier de cada um, o "PvP Asset Value") fica perto do valor do grupo.
//   Green Eye Orb: ir ao clube (um período, uma vez por dia), levar até três do grupo, conhecer gente.
//   Blue Eye Orb: duelo amistoso com quem o grupo já conheceu.
//   Red Eye Orb: invadir o mundo de outro contractor (uma vez a cada 7 dias); o valor dos dois lados
//     não pode passar 25% um do outro. Vencer rende espólio. Depois, 7 dias de risco de contra-invasão.
//   White Eye Orb: chamados de ajuda aparecem ao acaso; 20 chamados com 90% de vitórias viram Gold,
//     e quem é Gold não pode mais recusar.
import { personagensDaObra, listaDeMundos } from './leitura.js';
import { sortearDaLista, sortearInteiro, passouNaChance } from './sorte.js';
import { trocarMarcadores } from './textos.js';

const EO = 'servicos-e-missoes/';
export const DIAS_ENTRE_INVASOES = 7;
export const DIAS_DE_CONTRA_INVASAO = 7;
export const CHANCE_DE_CONTRA_INVASAO = 0.25; // por dia, na janela
export const CHANCE_DE_CHAMADO = 0.15; // por dia, com White Eye Orb
export const MARGEM_DO_PVP = 0.25;
export const CHAMADOS_PARA_GOLD = 20;
export const MAX_CONHECIDOS_PVP = 10;
// Contractor Encounters (Intensity): encontro por acaso explorando, e (Nah, I'd Win) invasão sem aviso.
export const CHANCE_DE_ENCONTRO = 0.02; // por exploração fora de lugar seguro
export const CHANCE_DE_ENCONTRO_HOSTIL = 0.5; // só com Nah, I'd Win
export const CHANCE_DE_INVASAO_SEM_ORBE = 0.02; // por dia, só com Nah, I'd Win

export function estadoDoPvp(jogo) {
  if (!jogo.pvp) jogo.pvp = { conhecidos: [], ultimaInvasao: null, contraAte: null, contraPendente: null, chamado: null, chamados: 0, vitoriasEmChamados: 0, clubeNoDia: null };
  return jogo.pvp;
}

function textosDoPvp(dados) {
  return (dados.jogo && dados.jogo.pvp) || { codinomes: ['Outro contractor'] };
}

export function orbesDaBuild(posse) {
  const tem = (c) => ((posse || {})[EO + c + '-eye-orb'] || 0) > 0;
  return { verde: tem('green'), azul: tem('blue'), vermelho: tem('red'), branco: tem('white') };
}

function precoDoTierPvp(dados, tier) {
  const tabela = (dados.economia && dados.economia.precoPorTier && dados.economia.precoPorTier.tier) || {};
  return Number(tabela[String(tier)]) || 0;
}

// PvP Asset Value de quem luta (membros com tierNum).
export function valorDoGrupo(dados, membros) {
  return membros.reduce((s, m) => s + precoDoTierPvp(dados, m.tierNum), 0);
}

// Um contractor gerado: séquito de 2 a 4 pessoas do banco, de obras ao acaso, com valor perto do alvo.
export function gerarContractor(jogo, dados, valorAlvo) {
  const t = textosDoPvp(dados);
  const pvp = estadoDoPvp(jogo);
  const usados = new Set(pvp.conhecidos.map((c) => c.nome));
  const livres = t.codinomes.filter((n) => !usados.has(n));
  const nome = sortearDaLista(jogo.sorte, livres.length ? livres : t.codinomes);
  const mundos = listaDeMundos(dados);
  const n = sortearInteiro(jogo.sorte, 2, 4);
  const porPessoa = Math.max(1, valorAlvo / n);
  // O tier cujo preço fica mais perto do valor por pessoa.
  let tierBase = 1;
  for (let tr = 1; tr <= 10; tr++) if (Math.abs(precoDoTierPvp(dados, tr) - porPessoa) < Math.abs(precoDoTierPvp(dados, tierBase) - porPessoa)) tierBase = tr;
  const sequito = [];
  for (let tentativa = 0; tentativa < 40 && sequito.length < n; tentativa++) {
    const m = sortearDaLista(jogo.sorte, mundos);
    const lista = personagensDaObra(dados, m.mundo, { tierMin: tierBase, tierMax: tierBase });
    if (!lista.length) continue;
    const p = sortearDaLista(jogo.sorte, lista);
    if (sequito.some((x) => x.nome === p.nome)) continue;
    sequito.push({ nome: p.nome, obra: p.obra, tier: p.tier, tags: p.tags || [] });
  }
  const valor = sequito.reduce((s, p) => s + precoDoTierPvp(dados, p.tier), 0);
  return { id: 'c' + jogo.dia + '-' + sortearInteiro(jogo.sorte, 100, 999), nome, sequito, valor };
}

// Os dois lados ficam dentro da margem (o maior não passa do menor em mais de 25%)?
export function dentroDaMargem(a, b) {
  const maior = Math.max(a, b);
  const menor = Math.min(a, b);
  return menor > 0 && maior <= menor * (1 + MARGEM_DO_PVP);
}

// O séquito do rival como inimigos do combate (não se captura gente de outro contractor).
export function inimigosDoRival(rival) {
  return rival.sequito.map((p) => ({ nome: p.nome, tier: p.tier, tags: p.tags }));
}

export function textoDoRival(texto, rival) {
  return trocarMarcadores(texto, { rival: rival.nome, sequito: rival.sequito.map((p) => p.nome + ' (' + p.obra + ')').join(', ') });
}

export function lembrarContractor(jogo, rival) {
  const pvp = estadoDoPvp(jogo);
  if (pvp.conhecidos.some((c) => c.id === rival.id)) return;
  pvp.conhecidos.push(rival);
  if (pvp.conhecidos.length > MAX_CONHECIDOS_PVP) pvp.conhecidos.shift();
}

export function ehGold(pvp) {
  return pvp.chamados >= CHAMADOS_PARA_GOLD && pvp.vitoriasEmChamados / pvp.chamados >= 0.9;
}

// Encontro por acaso explorando: null, 'amigavel' ou 'hostil'.
export function sortearEncontro(jogo, modo, lugar) {
  if (modo !== 'chance' && modo !== 'nah') return null;
  if (!lugar || (lugar.tags || []).includes('seguro') || lugar.casa) return null;
  if (!passouNaChance(jogo.sorte, CHANCE_DE_ENCONTRO)) return null;
  return modo === 'nah' && passouNaChance(jogo.sorte, CHANCE_DE_ENCONTRO_HOSTIL) ? 'hostil' : 'amigavel';
}

// No começo de cada dia: chamado de ajuda (White) e contra-invasão (depois de um Red).
// gerar: (valorAlvo) => rival. Devolve mensagens.
export function conferirPvpNoDia(jogo, orbes, gerar, valorDoSequito, dados, encontros) {
  const pvp = estadoDoPvp(jogo);
  const t = textosDoPvp(dados);
  const msgs = [];
  if (pvp.chamado && pvp.chamado.dia < jogo.dia) pvp.chamado = null; // chamado não atendido some no dia seguinte
  if (orbes.branco && !pvp.chamado && passouNaChance(jogo.sorte, CHANCE_DE_CHAMADO)) {
    const rival = gerar(valorDoSequito);
    pvp.chamado = { dia: jogo.dia, quem: rival.nome, invasor: gerar(valorDoSequito) };
    msgs.push(trocarMarcadores(t.chamado.aviso, { rival: rival.nome }));
  }
  if (pvp.contraAte != null && jogo.dia <= pvp.contraAte && !pvp.contraPendente && passouNaChance(jogo.sorte, CHANCE_DE_CONTRA_INVASAO)) {
    pvp.contraPendente = gerar(valorDoSequito);
    pvp.contraAte = null;
    msgs.push(textoDoRival(t.contraInvasao.aviso, pvp.contraPendente));
  } else if (encontros === 'nah' && !pvp.contraPendente && passouNaChance(jogo.sorte, CHANCE_DE_INVASAO_SEM_ORBE)) {
    pvp.contraPendente = Object.assign(gerar(valorDoSequito), { semAviso: true });
    msgs.push(textoDoRival(t.semAviso.aviso, pvp.contraPendente));
  }
  return msgs;
}

// Espólio de uma invasão vencida: 15% do valor do séquito invadido, no mínimo 10 créditos.
export function espolioDaInvasao(rival) {
  return Math.max(10, Math.round(rival.valor * 0.15));
}

// Pagamento de um chamado vencido: 10% do valor do invasor, no mínimo 5.
export function pagamentoDoChamado(invasor) {
  return Math.max(5, Math.round(invasor.valor * 0.1));
}
