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
