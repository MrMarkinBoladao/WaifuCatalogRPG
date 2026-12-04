// Combate em equipe (docs/design.md#combate-em-equipe). Puro: sem DOM.
//
// Formação: escolhida no Séquito, vale para todas as lutas.
// Sinergia: duas que lutam juntas e se dão muito bem (laço de amizade 60+) batem mais forte; duas
//   rivais de verdade (rivalidade 60+) também, um pouco, porque uma não quer ficar atrás da outra.
// Ataque conjunto: duas com laço de amizade 40+ podem atacar juntas uma vez por luta.
import { lacoAtual } from './relacoes.js';

export const FORMACOES = {
  equilibrada: { nome: 'Equilibrada', descricao: 'Sem bônus nem penalidade.', ataque: 1, defesa: 1 },
  ofensiva: { nome: 'Ofensiva', descricao: '+15% de ataque, -15% de defesa para todo o grupo.', ataque: 1.15, defesa: 0.85 },
  defensiva: { nome: 'Defensiva', descricao: '+15% de defesa, -15% de ataque para todo o grupo.', ataque: 0.85, defesa: 1.15 },
  escolta: { nome: 'Escolta', descricao: 'O séquito cerca o contractor: +40% de defesa para o contractor, -10% de defesa para o resto.', ataque: 1, defesa: 0.9, defesaDoContractor: 1.4 },
};
export const AMIZADE_PARA_SINERGIA = 60;
export const RIVALIDADE_PARA_SINERGIA = 60;
export const BONUS_DE_SINERGIA = 0.1; // por par de amigas
export const BONUS_DE_RIVALIDADE = 0.05; // por par de rivais
export const TETO_DE_SINERGIA = 0.2; // por pessoa
export const AMIZADE_PARA_CONJUNTO = 40;
export const MULT_DO_CONJUNTO = 1.25; // cada uma, no ataque conjunto

export function formacaoDoJogo(jogo) {
  return (jogo.opcoes && FORMACOES[jogo.opcoes.formacao]) ? jogo.opcoes.formacao : 'equilibrada';
}

export function escolherFormacao(jogo, id) {
  if (!FORMACOES[id]) return false;
  if (!jogo.opcoes) jogo.opcoes = {};
  jogo.opcoes.formacao = id;
  return true;
}

// Pares de companions que lutam juntas, com o tipo de laço que conta em combate.
// membros: os que vão lutar (com chave, nome, obra, ehContractor).
export function paresDaEquipe(jogo, membros) {
  const cs = membros.filter((m) => !m.ehContractor && m.chave);
  const pares = [];
  for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
    const l = lacoAtual(jogo, cs[i], cs[j]);
    const tipos = [];
    if (l.amizade >= AMIZADE_PARA_SINERGIA) tipos.push('afinadas');
    else if (l.rivalidade >= RIVALIDADE_PARA_SINERGIA) tipos.push('rivais');
    if (l.amizade >= AMIZADE_PARA_CONJUNTO) tipos.push('conjunto');
    if (tipos.length) pares.push({ a: cs[i].chave, b: cs[j].chave, nomes: [cs[i].nome, cs[j].nome], tipos });
  }
  return pares;
}

// Aplica formação e sinergia aos combatentes do grupo (já criados) e diz quem pode atacar junto.
// Devolve { formacao, sinergias: [texto], parceiros: { idDoCombatente: [ids] } }.
export function aplicarEquipe(jogo, combatentes) {
  const f = FORMACOES[formacaoDoJogo(jogo)];
  const grupo = combatentes.filter((x) => x.lado === 'grupo');
  const porChave = Object.fromEntries(grupo.filter((x) => x.chave).map((x) => [x.chave, x]));
  const bonus = {};
  const sinergias = [];
  const parceiros = {};
  for (const p of paresDaEquipe(jogo, grupo)) {
    const a = porChave[p.a];
    const b = porChave[p.b];
    if (!a || !b) continue;
    if (p.tipos.includes('afinadas') || p.tipos.includes('rivais')) {
      const n = p.tipos.includes('afinadas') ? BONUS_DE_SINERGIA : BONUS_DE_RIVALIDADE;
      for (const x of [a, b]) bonus[x.id] = Math.min(TETO_DE_SINERGIA, (bonus[x.id] || 0) + n);
      sinergias.push(p.nomes.join(' e ') + (p.tipos.includes('afinadas') ? ': dupla afinada (+' : ': rivais que se empurram (+') + Math.round(n * 100) + '% de ataque)');
    }
    if (p.tipos.includes('conjunto')) {
      (parceiros[a.id] = parceiros[a.id] || []).push(b.id);
      (parceiros[b.id] = parceiros[b.id] || []).push(a.id);
    }
  }
  for (const x of grupo) {
    x.ataque = Math.round(x.ataque * f.ataque * (1 + (bonus[x.id] || 0)));
    x.defesa = Math.round(x.defesa * (x.ehContractor && f.defesaDoContractor ? f.defesaDoContractor : f.defesa));
  }
  return { formacao: formacaoDoJogo(jogo), sinergias, parceiros };
}
