// Constantes e contas das regras do jogo. Explicação de cada número em docs/design.md.

export const VERSAO_JOGO = '0.3.0';
export const FORMATO_PARTIDA = 'wcrpg-partida/1';

export const MAX_ATIVOS = 4; // membros que lutam, com o contractor
export const TIER_CONTRACTOR_PADRAO = 2;
export const VERSAO_DO_FORMATO = 2; // 2: lugares, períodos, flags e campanhas por mundo

// O dia tem três períodos. Explorar, seguir a história e ir a outro lugar gastam um período;
// depois da noite, vem um dia novo.
export const PERIODOS = ['manha', 'tarde', 'noite'];
export const NOME_DO_PERIODO = { manha: 'manhã', tarde: 'tarde', noite: 'noite' };
export const NO_PERIODO = { manha: 'de manhã', tarde: 'à tarde', noite: 'à noite' };
export const NIVEL_MAXIMO = 10;
export const BONUS_POR_NIVEL = 0.05;
export const VARIACAO_PESSOAL = 0.15;
export const PESO_ESPECIFICA = 3; // multiplica o peso de situação que depende da build
export const OFERTAS_DE_MISSAO = 3;
export const PROGRESSO_DO_PORTAL = 100; // Exit Stage Left: barra cheia
export const PROGRESSO_POR_EXPLORACAO = 10;
export const MAX_DIARIO = 400;

export const TIER_IMAGINARIO = { X: 11, Y: 12, Z: 13 };

// Tier como número de 1 a 13 (X, Y e Z são 11, 12 e 13).
export function tierComoNumero(t) {
  if (t == null || t === '') return 1;
  const s = String(t).trim().toUpperCase();
  if (TIER_IMAGINARIO[s]) return TIER_IMAGINARIO[s];
  const n = parseInt(s, 10);
  if (!Number.isFinite(n)) return 1;
  return Math.min(13, Math.max(1, n));
}

export function tierComoTexto(n) {
  if (n >= 13) return 'Z';
  if (n === 12) return 'Y';
  if (n === 11) return 'X';
  return String(n);
}

// Atributos base de um tier (sem variação, nível nem efeitos).
export function atributosDoTier(tier) {
  const t = tierComoNumero(tier);
  const p = Math.pow(1.5, t - 1);
  return {
    pvMax: Math.round(30 * p),
    ataque: Math.round(8 * p),
    defesa: Math.round(4 * p),
    velocidade: 10 + 2 * t,
    vontade: 10 + 3 * t,
  };
}

export const ATRIBUTOS = {
  pvMax: 'Vida',
  ataque: 'Ataque',
  defesa: 'Defesa',
  velocidade: 'Velocidade',
  vontade: 'Vontade',
};

// Experiência para passar do nível n para o n+1: 50, 150, 300, 500… (nível 10 pede cerca de
// oito mil no total, uns dois meses de jogo).
export function experienciaParaSubir(n) {
  return 25 * n * (n + 1);
}

// Testes: base 'tier' usa o tier do melhor membro ativo; base fixa usa o número.
export const TIPOS_DE_TESTE = {
  fisico: { nome: 'Físico', base: 'tier' },
  combate: { nome: 'Combate', base: 'tier' },
  mistico: { nome: 'Místico', base: 'tier' },
  exploracao: { nome: 'Exploração', base: 'tier' },
  social: { nome: 'Social', base: 3, quem: 'contractor' },
  furtivo: { nome: 'Furtivo', base: 3 },
  tecnico: { nome: 'Técnico', base: 3 },
  mental: { nome: 'Mental', base: 3 },
  administrativo: { nome: 'Administrativo', base: 3, quem: 'contractor' },
};

export function chanceDoTeste(valor, dificuldade) {
  const c = 0.5 + 0.15 * (valor - dificuldade);
  return Math.min(0.95, Math.max(0.05, c));
}

// Captura em combate (docs/design.md#captura).
export function chanceDeCaptura({ bonusDoMeio, pvAtual, pvMax, tierAlvo, tierContractor, vontadeAlvo }) {
  const ferida = 1 - Math.max(0, pvAtual) / Math.max(1, pvMax);
  const c = bonusDoMeio / 100 + 0.6 * ferida - 0.05 * (tierAlvo - tierContractor) - vontadeAlvo / 400;
  return Math.min(0.95, Math.max(0, c));
}

// Missões: teto de recompensa por escopo (o documento dá esses tetos como diretriz).
export const TETO_DE_MISSAO = { quick: 100, standard: 500, grand: Infinity };
export const ESCOPOS = ['quick', 'standard', 'grand'];
