// Constantes e contas das regras do jogo. Explicação de cada número em docs/design.md.

export const VERSAO_JOGO = '0.52.0';
export const FORMATO_PARTIDA = 'wcrpg-partida/1';

export const MAX_ATIVOS = 4; // membros que lutam, com o contractor
export const TIER_CONTRACTOR_PADRAO = 2;
export const VERSAO_DO_FORMATO = 9; // 2: lugares, períodos, flags e campanhas por mundo; 3: contrato e entregas; 4: morte; 5: bindings; 6: salário; 7: relações; 8: stronghold; 9: memória e diretor

// O dia tem três períodos. Explorar, seguir a história e ir a outro lugar gastam um período;
// depois da noite, vem um dia novo.
export const PERIODOS = ['manha', 'tarde', 'noite'];
export const NOME_DO_PERIODO = { manha: 'manhã', tarde: 'tarde', noite: 'noite' };
export const NO_PERIODO = { manha: 'de manhã', tarde: 'à tarde', noite: 'à noite' };
export const NIVEL_MAXIMO = 10;
export const BONUS_POR_NIVEL = 0.05;
export const VARIACAO_PESSOAL = 0.15;
export const PESO_ESPECIFICA = 3; // multiplica o peso de situação que depende da build
export const OFERTAS_DE_MISSAO = 9; // até nove no app (servicos-e-missoes.md#missões)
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

// ---------------------------------------------------------------------------
// O contrato (docs/design.md#o-contrato): cláusulas de Intensity que mudam o jogo e os serviços
// da Company. As cláusulas vêm do efeito `clausula` das opções de Intensity (dados/efeitos/opcoes.json).

export const CONTRATO_PADRAO = {
  entrega: 0, // dias até a compra chegar: Same-Day 0, Neither Rain 1, Snail Mail 7
  entregaDePessoa: 'normal', // 'yeet': subject comprado chega solto no mundo (Snail Mail sem Dominion, Submissive and Yeetable)
  exploracao: 'adiada', // 'aberta' (Open), 'adiada' (Delayed), 'limitada' (Limited)
  vinculo: 'padrao', // 'followers' (Only Followers), 'sem-lealdade' (No Loyalty), 'sem-binding' (No Bindings)
  defesas: 'padrao', // 'resistencia' (Resistance Only), 'nenhuma' (No Defenses)
  temposInteressantes: false, // Interesting Times: mundo novo tem o maior DR já visitado
  dinheiroManda: false, // Cash Still Rules: o budget inicial gasto vira empréstimo, juros de 20%
  jurosSemIsencao: false, // Interest Enforced
  dialogo: false, // Dialogue Randomizer
  morte: 'padrao', // 'hustle', 'peril', 'hardcore' (Death)
  garantia: 'padrao', // 'tijolo' (Brick and Mortar), 'desligada' (Disabled Warranty)
  variancia: 'perto', // World Variance: 'fiel' (Pinpoint Lock), 'perto' (Close Enough), 'longe' (Wild Shot), 'caos' (Spray and Pray)
  encontros: 'chance', // Contractor Encounters: 'protegido' (Is There Anybody Out There?), 'chance' (So You're Telling Me...), 'nah' (Nah, I'd Win)
  dimensoes: 'distante', // Dimensional Resonance: 'distante' (So Far Away), 'perto' (Closer Than They Appear), 'portais' (Brave New Worlds), 'kansas' (Not in Kansas Anymore)
};
export const CHAVES_DE_CLAUSULA = {
  entrega: [0, 1, 7],
  entregaDePessoa: ['normal', 'yeet'],
  exploracao: ['aberta', 'adiada', 'limitada'],
  vinculo: ['padrao', 'followers', 'sem-lealdade', 'sem-binding'],
  defesas: ['padrao', 'resistencia', 'nenhuma'],
  temposInteressantes: [true, false],
  dinheiroManda: [true, false],
  jurosSemIsencao: [true, false],
  dialogo: [true, false],
  morte: ['padrao', 'hustle', 'peril', 'hardcore'],
  garantia: ['padrao', 'tijolo', 'desligada'],
  variancia: ['fiel', 'perto', 'longe', 'caos'],
  dimensoes: ['distante', 'perto', 'portais', 'kansas'],
  encontros: ['protegido', 'chance', 'nah'],
};
// Cada nível de General Binding Rules inclui o anterior.
export function vinculoAoMenos(contrato, nivel) {
  const ordem = CHAVES_DE_CLAUSULA.vinculo;
  return ordem.indexOf(contrato.vinculo) >= ordem.indexOf(nivel);
}

// Empréstimo (servicos-e-missoes.md#empréstimo): juros a cada 30 dias, aviso 7 dias antes.
export const JUROS_DO_EMPRESTIMO = 0.125;
export const JUROS_COM_DINHEIRO_MANDA = 0.2;
export const PERIODO_DE_JUROS = 30;
export const AVISO_DE_JUROS = 7;
// Castigo da missão obrigatória da dívida que falha: o documento não dá o valor; o RPG usa 10%
// da dívida, no mínimo 10 créditos.
export const CASTIGO_DA_OBRIGATORIA = 0.1;
export const CASTIGO_MINIMO = 10;

// Devolução (servicos-e-missoes.md#reembolso-e-devolução).
export const CATEGORIAS_DEVOLVIVEIS = ['bindings', 'lures', 'outros-controles', 'sanctuaries-e-strongholds', 'talents', 'defenses', 'outros-perks'];
export const TAXA_DE_DEVOLUCAO = 0.8;
export const PRAZO_DE_DEVOLUCAO_CHEIA = 14; // dias (336 horas)

// Recompra de Intensity (negociacoes-intensity.md#intensity-buybacks): depois de 180 dias,
// 500 créditos por ponto, mais 500 por ponto já recomprado.
export const DIAS_PARA_RECOMPRA = 180;
export const PRECO_DO_PONTO_DE_RECOMPRA = 500;
export function precoDaRecompra(pontos, jaRecomprados) {
  let total = 0;
  for (let i = 1; i <= pontos; i++) total += PRECO_DO_PONTO_DE_RECOMPRA * (jaRecomprados + i);
  return total;
}

// Dialogue Randomizer: castigo nos testes sociais de quem não é do mundo.
export const CASTIGO_DO_DIALOGO = 2;

// ---------------------------------------------------------------------------
// Morte e garantia (docs/design.md#morte-e-garantia)

// Numa luta marcada como letal perdida, cada um que caiu morre com esta chance (escolha do RPG).
export const CHANCE_DE_MORTE = 0.35;
// Numa luta de verdade sem marca (emboscada, monstro, vilão), a chance é menor.
export const CHANCE_DE_MORTE_COMUM = 0.2;
// Fatality Defense: a alma fica como espírito "até se forçar a ressuscitar depois de um tempo";
// o RPG usa 7 dias.
export const DIAS_COMO_ESPIRITO = 7;
// Prazo do R.I.P., em períodos (manhã, tarde, noite ≈ 8 horas cada): 72 h, 24 h e 1 h.
export const PRAZO_DO_RIP = { padrao: 9, hustle: 3, peril: 0 };
// Warranty Plan: 90 dias; Express Delivery: 72 horas (48 horas no limite das reduções).
export const GARANTIA_PADRAO = 90;
export const GARANTIA_EXPRESSA = 3;
export const GARANTIA_MINIMA = 2;

// ---------------------------------------------------------------------------
// Bindings em jogo (docs/design.md#bindings)

export const METODOS_DE_CAPTURA = ['imediato', 'selo', 'manto', 'joia'];
export const PERIODOS_DO_SELO = 9; // 72 horas: o selo leva esse tempo para chegar ao efeito total
export const DIAS_DA_JOIA = 7; // uma semana com a joia
export const DIAS_DA_JOIA_VENCIDA = 3; // quem perdeu a vontade de resistir (vencido na luta)
export const COMPLIANCES_PARA_CAPTURA = 5;
// Art of Enslavement: 3 (azul), 5 (cobre), 7 (prata), 9 (ouro), 11 (imaginário).
export function custoDaAmarracao(tier) {
  const t = String(tier).toUpperCase();
  if (['X', 'Y', 'Z'].includes(t)) return 11;
  const n = Number(t) || 1;
  return n <= 3 ? 3 : n <= 6 ? 5 : n <= 9 ? 7 : 9;
}
// Demoted: a captura cai para tier 4 e volta um tier a cada 2 níveis (3 sem skill framework).
export const TIER_DO_REBAIXADO = 4;
// Treino: experiência por período treinado, dobrada em lugar de treino.
export function experienciaDoTreino(dr) {
  return 5 + (Number(dr) || 1);
}
export const TAGS_DE_TREINO = ['treino', 'academia', 'guilda'];

// ---------------------------------------------------------------------------
// Missões oficiais (servicos-e-missoes.md#missões; docs/design.md#missões)

export const MAX_MISSOES_ATIVAS = 3; // aceita até três ao mesmo tempo (a obrigatória da dívida não conta)
export const RENOVACOES_POR_DIA = 3;
// Condições que o RPG sabe aplicar. Cada condição sorteada soma 20% à recompensa (até o teto).
export const CONDICOES_DE_MISSAO = {
  semRastro: 'Leave no trace: nada de captura no mundo da missão.',
  sozinho: 'If you want it done right, do it yourself: o contractor luta sozinho no mundo da missão.',
  semEnvolvimento: 'No personal involvement: o séquito luta sem o contractor no mundo da missão.',
  nerf: 'Nerf: todo o séquito fica limitado a tier 4 no mundo da missão.',
  forage: 'Forage: só quem é deste mundo luta (o contractor, também).',
};
export const BONUS_POR_CONDICAO = 20;
export const CHANCE_DE_CONDICAO = 0.35;
export const CHANCE_DE_ITEM = 0.4; // standard e grand: chance de a recompensa ser uma pessoa do mundo
export const TIER_DO_NERF = 4;

// ---------------------------------------------------------------------------
// Economia (docs/design.md#economia)

export const SALARIO_MENSAL = 10000; // dólares, convertidos para o dinheiro do mundo
export const PERIODO_DE_SALARIO = 30;
export const DOLARES_POR_CREDITO = 100; // só para o bônus de capturas do salário
export const MAX_EQUIPAMENTOS = 2;
// Escala das recompensas de missão pelo preço do tier do mundo (missoes.js, escalaDoMundo).
export const ESCALA_MINIMA = 0.5;
export const ESCALA_MAXIMA = 3;

// ---------------------------------------------------------------------------
// Relações (docs/design.md#relações)

export const DIMENSOES = ['amizade', 'confianca', 'respeito', 'lealdade', 'rivalidade', 'romance'];
export const NOME_DA_DIMENSAO = { amizade: 'Amizade', confianca: 'Confiança', respeito: 'Respeito', lealdade: 'Lealdade', rivalidade: 'Rivalidade', romance: 'Romance' };
// Toda binding dá lealdade e amizade (bindings/regras-gerais.md); o resto se conquista.
export const RELACAO_INICIAL = { amizade: 30, confianca: 40, respeito: 30, lealdade: 100, rivalidade: 0, romance: 0 };
export const LEALDADE_MINIMA_PARA_LUTAR = 40; // só pesa com No Loyalty
export const DIAS_ATE_SENTIR_FALTA = 7;
// Idade (idades.js): romance só para quem tem 18 anos ou mais em toda versão possível. Quem a
// obra mostra no colegial só conta depois de formada (19).
export const IDADE_ADULTA = 18;
export const IDADE_FORA_DO_COLEGIO = 19;
export const ESTADOS_DE_IDADE = ['maior', 'menor', 'desconhecida', 'depende-da-versao'];
export const NOME_DO_ESTADO_DE_IDADE = { maior: 'adulta', menor: 'menor de idade', desconhecida: 'idade desconhecida', 'depende-da-versao': 'depende da versão' };

// ---------------------------------------------------------------------------
// Reputação e calendário (docs/design.md#reputação-e-calendário)

export const DIAS_DA_SEMANA = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];
export const ESTACOES = ['primavera', 'verão', 'outono', 'inverno'];
export const DIAS_POR_ESTACAO = 30;
export const REPUTACAO_POR_VITORIA = -3; // vencer alguém da facção
export const REPUTACAO_POR_CAPTURA = -8; // capturar alguém da facção
export const REPUTACAO_DOS_RIVAIS = 0.5; // os rivais sentem o contrário, pela metade
export const PASSO_DO_BONUS_DE_REPUTACAO = 25; // +1 no teste social a cada 25 de reputação
export const BONUS_MAXIMO_DE_REPUTACAO = 4;

// ---------------------------------------------------------------------------
// Stronghold e Devotion (docs/design.md#stronghold)

export const DP_POR_CAMADA = 10;
export const DP_POR_GATEWAY = 5;
export const DIAS_DO_GATEWAY = 7; // mudança significativa: uma semana
// O que uma Layer da Citadel vira no jogo (o documento deixa o uso do espaço com o contractor).
export const COMODOS_DO_STRONGHOLD = {
  treino: { nome: 'Salão de treino', descricao: 'Treinar em casa rende o triplo.' },
  enfermaria: { nome: 'Enfermaria', descricao: 'A noite em casa cura 30% a mais.' },
  biblioteca: { nome: 'Biblioteca', descricao: '+1 nos testes místicos e mentais.' },
  oficina: { nome: 'Oficina', descricao: '+1 nos testes técnicos.' },
};
