// A casa: o demiplane do contractor (Pocket Apartment e o que cresce dele), um lugar a mais em
// todo mundo, com portais perto dos lugares importantes. Puro: sem DOM.
// Regras em sanctuaries-e-strongholds/demiplane.md e sanctuary.md; como o RPG aplica, em
// docs/design.md#a-casa.
import { efeitosDoGrupo } from './grupo.js';
import { comodosDoStronghold } from './stronghold.js';

export const LUGAR_DA_CASA = 'casa';

// Os cômodos que a build tem: Set de 'apartamento', 'dojo', 'mansao', 'praia', 'portais', 'santuario'.
export function comodosDaCasa(jogo, dados) {
  const s = new Set();
  for (const { efeito: ef } of efeitosDoGrupo(jogo, dados).lista) if (ef.tipo === 'casa') s.add(ef.comodo);
  return s;
}

// O lugar "casa" para o mapa, ou null se a build não tem apartamento.
export function lugarDaCasa(jogo, dados) {
  const c = comodosDaCasa(jogo, dados);
  if (!c.has('apartamento')) return null;
  const nome = c.has('mansao') ? 'A mansão' : c.has('dojo') ? 'A casa' : 'O apartamento';
  const partes = [];
  if (c.has('mansao')) partes.push('Uma mansão no demiplane, com áreas de treino e oficinas');
  else if (c.has('dojo')) partes.push('Uma casa grande no demiplane, com um cômodo livre virado dojo');
  else partes.push('Um apartamento de 75 m² fora de qualquer mundo, com dois quartos e uma cozinha pequena');
  if (c.has('praia')) partes.push('em volta, uma ilha tropical com clima perfeito');
  if (c.has('portais')) partes.push('e uma sala de portais para todo mundo já visitado');
  const tags = ['seguro', 'casa'];
  if (c.has('dojo') || c.has('mansao')) tags.push('treino');
  return {
    id: LUGAR_DA_CASA,
    nome,
    descricao: partes.join(', ') + '. O portal mais próximo abre perto de onde o grupo estiver.',
    tags,
    calmo: 'Nada acontece em casa: o séquito descansa, conversa e põe a vida em ordem.',
    casa: true,
  };
}

// Quanto a noite em casa cura: com Sanctuary, tudo; com Life's A Beach, um pouco mais.
export function curaDaNoiteEmCasa(jogo, dados, curaPadrao) {
  const c = comodosDaCasa(jogo, dados);
  if (c.has('santuario')) return 100;
  return Math.min(100, curaPadrao + (c.has('praia') ? 20 : 0) + (comodosDoStronghold(jogo).has('enfermaria') ? 30 : 0));
}

// ---------------------------------------------------------------------------
// Melhorias da casa (dados/casa.json), compradas com créditos e guardadas em jogo.casa.melhorias.

function melhoriasDosDados(dados) {
  return (dados.jogo && dados.jogo.casa && dados.jogo.casa.melhorias) || [];
}

export function melhoriasDaCasa(jogo, dados) {
  const c = comodosDaCasa(jogo, dados);
  const feitas = (jogo.casa && jogo.casa.melhorias) || [];
  return melhoriasDosDados(dados).map((m) => ({ ...m, feita: feitas.includes(m.id), disponivel: c.has(m.requer) || (m.requer === 'dojo' && c.has('mansao')) }));
}

export function registrarMelhoria(jogo, id) {
  jogo.casa = jogo.casa || { melhorias: [] };
  if (!jogo.casa.melhorias.includes(id)) jogo.casa.melhorias.push(id);
}

// O que as melhorias feitas fazem numa noite em casa, somado.
export function efeitoDaNoiteEmCasa(jogo, dados) {
  const total = {};
  for (const m of melhoriasDaCasa(jogo, dados)) {
    if (!m.feita || !m.disponivel) continue;
    for (const [k, v] of Object.entries(m.noite || {})) total[k] = (total[k] || 0) + v;
  }
  return total;
}

// ---------------------------------------------------------------------------
// Laws do Sanctuary (sanctuary.md#laws). No RPG, o Dominion é a casa: quem luta contra o grupo
// lá dentro comete Infraction, e a Consequence enfraquece. Cada Law cobre uma Jurisdiction, lida
// pelas tags de defesa do inimigo (dados/efeitos/tags.json).
export const LEIS_DA_CASA = {
  man: { nome: 'Laws of Man', tags: null, atributos: { ataque: 0.85 }, texto: 'cada golpe proibido dói como um osso quebrado' },
  jungle: { nome: 'Laws of the Jungle', tags: ['mt', 'hr'], atributos: { pvMax: 0.7, ataque: 0.7, defesa: 0.7 }, texto: 'as criaturas sentem a compulsão de obedecer' },
  science: { nome: 'Laws of Science', tags: ['sc', 'mc'], atributos: { ataque: 0.75, defesa: 0.75 }, texto: 'o equipamento proibido falha' },
  magic: { nome: 'Laws of Magic', tags: ['dr', 'cr', 'th', 'ur', 'hz', 'fm'], atributos: { ataque: 0.75 }, texto: 'a magia proibida custa o dobro' },
  cognition: { nome: 'Laws of Cognition', tags: ['ps', 'bj', 'ml', 'cl'], atributos: { ataque: 0.75, vontade: 0.75 }, texto: 'a psiônica proibida pesa' },
  reality: { nome: 'Laws of Reality', tags: null, atributos: { pvMax: 0.9, ataque: 0.9, defesa: 0.9, velocidade: 0.9 }, texto: 'a gravidade e o ar da casa trabalham contra quem invade' },
};

// As Laws da build: Set de chaves de LEIS_DA_CASA e 'tax'. Sem Sanctuary, nenhuma vale.
export function leisDaCasa(jogo, dados) {
  const s = new Set();
  if (!comodosDaCasa(jogo, dados).has('santuario')) return s;
  for (const { efeito: ef } of efeitosDoGrupo(jogo, dados).lista) if (ef.tipo === 'lei') s.add(ef.lei);
  return s;
}

function multiplicar(atr, fatores) {
  for (const [k, f] of Object.entries(fatores)) if (atr[k] != null) atr[k] = Math.max(1, Math.round(atr[k] * f));
}

// Inimigos que lutam contra o grupo dentro de casa. Muda os atributos das bases (antes do combate
// começar) e devolve as linhas para o registro. O Sanctuary sozinho já tira um tier de quem ataca
// (Infraction Extreme); cada Law soma a sua Consequence a quem cai na Jurisdiction dela.
export function aplicarLeisDaCasa(jogo, dados, inimigos) {
  if (!comodosDaCasa(jogo, dados).has('santuario') || !inimigos.length) return [];
  const leis = leisDaCasa(jogo, dados);
  const linhas = ['O Sanctuary pune quem ataca o grupo dentro dele: os invasores perdem um tier de força.'];
  for (const b of inimigos) {
    multiplicar(b.atributos, { pvMax: 1 / 1.5, ataque: 1 / 1.5, defesa: 1 / 1.5 });
    b.atributos.velocidade = Math.max(1, b.atributos.velocidade - 2);
    b.atributos.vontade = Math.max(1, b.atributos.vontade - 3);
  }
  for (const [id, lei] of Object.entries(LEIS_DA_CASA)) {
    if (!leis.has(id)) continue;
    const alvos = inimigos.filter((b) => !lei.tags || (b.tags || []).some((t) => lei.tags.includes(t)));
    if (!alvos.length) continue;
    for (const b of alvos) multiplicar(b.atributos, lei.atributos);
    linhas.push(lei.nome + ': ' + lei.texto + '.');
  }
  return linhas;
}

// Tax Laws: quem invadiu e perdeu dentro de casa paga a multa que a Law exige.
export function multaDaCasa(jogo, dados, dr) {
  return leisDaCasa(jogo, dados).has('tax') ? 5 * Math.max(1, dr) : 0;
}

// Laws of Reality aceleram o tempo dentro de casa: o treino lá rende o dobro.
export function treinoAceleradoEmCasa(jogo, dados) {
  return leisDaCasa(jogo, dados).has('reality');
}
