// Motor de cálculo do Waifu Catalog Builder.
// Puro: recebe o estado da build e os dados, devolve o resultado. Sem DOM, sem rede, sem relógio.
// Roda em Node (testes) e dentro da página (montada por ferramentas/montar.mjs).
// Contrato dos dados: docs/esquema-de-dados.md. Formato do texto: docs/formato-da-build.md.

export const VERSAO_BUILDER = '1.1.0';

// Ordem fixa dos blocos de opção no texto (blocos 2 a 13 do formato).
export const BLOCOS = [
  { categoria: 'intensity', titulo: 'Intensity' },
  { categoria: 'origens', titulo: 'Origin' },
  { categoria: 'heritages', titulo: 'Heritage' },
  { categoria: 'bindings', titulo: 'Bindings' },
  { categoria: 'lures', titulo: 'Lures' },
  { categoria: 'outros-controles', titulo: 'Other Controls' },
  { categoria: 'sanctuaries-e-strongholds', titulo: 'Sanctuaries & Strongholds' },
  { categoria: 'talents', titulo: 'Talents' },
  { categoria: 'defenses', titulo: 'Defenses' },
  { categoria: 'outros-perks', titulo: 'Other Perks' },
  { categoria: 'servicos-e-missoes', titulo: 'Company Services' },
];

// Regras especiais conhecidas pelo motor. `implementada: false` faz o app e o texto avisarem.
// Todo id usado em `regraEspecial` nos dados precisa estar aqui e em docs/regras-especiais.md.
export const REGRAS_ESPECIAIS = {
  'defense-rebates': {
    implementada: true,
    titulo: 'Defense Rebates',
    aviso: 'o Builder não calcula o desconto de Defenses por traços da origem do séquito.',
  },
  'desconto-por-arquetipo': {
    implementada: true,
    titulo: 'Desconto por arquétipo',
    aviso: 'o Builder não calcula o desconto de heritage por arquétipo compartilhado.',
  },
  'custo-textual': {
    implementada: false,
    titulo: 'Custo descrito em texto',
    aviso: 'o custo desta opção depende de uma regra que o Builder não calcula; informe o custo à mão.',
  },
  'diferenca-de-tier': {
    implementada: true,
    titulo: 'Diferença de tier (Power Swap)',
    aviso: 'o Builder não calcula o preço pela diferença de tier; informe o custo à mão.',
  },
  'divisao-captura-venda': {
    implementada: true,
    titulo: 'Divisão entre captura e venda',
    aviso: 'o Builder calcula o ganho e a venda de cada companion pela divisão padrão; com esta cláusula, informe os valores à mão.',
  },
  'requisito-textual': {
    implementada: false,
    titulo: 'Requisito descrito em texto',
    aviso: 'o requisito desta opção é uma condição que o Builder não verifica.',
  },
};

export function regraImplementada(id) {
  const r = REGRAS_ESPECIAIS[id];
  return !!(r && r.implementada);
}

// ---------------------------------------------------------------------------
// Texto

export function normalizarNome(s) {
  return String(s == null ? '' : s)
    .replace(/[’‘`´]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function teto(x) {
  // Todo preço de compra é arredondado para cima. Evita ruído de ponto flutuante (ex.: 20*0.6 = 12.000000000000002).
  return Math.ceil(Math.round(x * 1e6) / 1e6);
}

function sinal(n) {
  return n >= 0 ? '+' + n : String(n);
}

// ---------------------------------------------------------------------------
// Índice dos dados

export function indexarDados(dados) {
  if (dados && dados.__indice) return dados.__indice;
  const porId = new Map();
  const porCategoria = new Map();
  const porNome = new Map(); // categoria -> Map(nome normalizado -> opcao)
  const ordem = new Map(); // id -> posição global (ordem do documento)
  let pos = 0;
  const cats = dados.categorias || {};
  for (const cat of Object.keys(cats)) {
    const lista = cats[cat].opcoes || [];
    porCategoria.set(cat, lista);
    const m = new Map();
    for (const op of lista) {
      porId.set(op.id, op);
      ordem.set(op.id, pos++);
      const chave = normalizarNome(op.nome);
      if (!m.has(chave)) m.set(chave, op);
    }
    porNome.set(cat, m);
  }
  const indice = { porId, porCategoria, porNome, ordem };
  try {
    Object.defineProperty(dados, '__indice', { value: indice, enumerable: false });
  } catch (e) {
    /* objeto congelado: sem cache */
  }
  return indice;
}

// ---------------------------------------------------------------------------
// Economia

export function intensityDaConta(soma, economia) {
  const base = (economia && economia.intensity && economia.intensity.base) ?? 1;
  const conta = base + soma;
  const minimo = (economia && economia.intensity && economia.intensity.minimo) ?? 0;
  const teto = (economia && economia.intensity && economia.intensity.tetoParaBudget) ?? 10;
  return { base, conta, valida: conta >= minimo, efetiva: Math.min(teto, Math.max(minimo, conta)) };
}

function linhaDaTabela(tabela, intensity) {
  if (!tabela) return null;
  const p = tabela.porIntensity || tabela;
  return p[String(intensity)] || null;
}

export function budgetInicial(economia, intensityEfetiva, dr) {
  const linha = linhaDaTabela(economia.budgetInicial, intensityEfetiva);
  if (!linha) return null;
  const v = linha[dr - 1];
  return typeof v === 'number' ? v : null;
}

export function limiteEmprestimoInicial(economia, intensityEfetiva) {
  const e = economia.emprestimo;
  if (!e) return null;
  const linha = e.limiteBuildInicial || {};
  const v = linha[String(intensityEfetiva)];
  return typeof v === 'number' ? v : null;
}

export function ehTierImaginario(t) {
  return t === 'X' || t === 'Y' || t === 'Z';
}

export function normalizarTier(t) {
  if (t == null) return null;
  const s = String(t).trim().toUpperCase();
  if (s === 'X' || s === 'Y' || s === 'Z') return s;
  const n = Number(s);
  return Number.isInteger(n) && n >= 1 && n <= 10 ? n : null;
}

// Power Swap: preço do tier novo (do dono original do poder) menos o do tier da pessoa no passo 1a.
// Em quem já está no séquito soma 20% do preço do tier antigo. Em quem não foi comprado ('outra'),
// não devolve crédito: o resultado negativo vira 0. swap = { de, para, situacao: 'nova'|'comprada'|'outra' }.
export const SITUACOES_SWAP = ['nova', 'comprada', 'outra'];
export function custoPowerSwap(economia, swap) {
  if (!swap) return { ok: false, motivo: 'informe o tier antigo e o tier novo' };
  const de = normalizarTier(swap.de);
  const para = normalizarTier(swap.para);
  if (de == null || para == null) return { ok: false, motivo: 'informe o tier antigo e o tier novo' };
  if (ehTierImaginario(de) || ehTierImaginario(para)) return { ok: false, motivo: 'tier imaginário: o Builder não calcula, informe o custo à mão' };
  const situacao = SITUACOES_SWAP.includes(swap.situacao) ? swap.situacao : 'nova';
  const pDe = precoDoTier(economia, de).creditos;
  const pPara = precoDoTier(economia, para).creditos;
  let v = pPara - pDe;
  if (situacao !== 'nova') v += Math.round(pDe * 0.2);
  if (situacao === 'outra' && v < 0) v = 0;
  return { ok: true, creditos: v, de, para, situacao };
}

// Preço de compra de um tier: { creditos, img } (um dos dois é 0).
export function precoDoTier(economia, tier) {
  const t = normalizarTier(tier);
  if (t == null) return null;
  if (ehTierImaginario(t)) {
    const v = economia.tiersImaginarios && economia.tiersImaginarios.img && economia.tiersImaginarios.img[t];
    return typeof v === 'number' ? { creditos: 0, img: v } : null;
  }
  const v = economia.precoPorTier && economia.precoPorTier.tier && economia.precoPorTier.tier[String(t)];
  return typeof v === 'number' ? { creditos: v, img: 0 } : null;
}

// Divisão do pagamento (categoria Payment de Negotiations): a parte do total que vem na captura.
// O total de captura mais venda é 16% × Intensity do preço do tier (a planilha oficial usa a mesma conta).
export const DIVISAO_PAGAMENTO = {
  'intensity/100-0': 1,
  'intensity/75-25': 0.75,
  'intensity/50-50': 0.5,
  'intensity/25-75': 0.25,
  'intensity/0-100': 0,
};
export const PARTE_CAPTURA_PADRAO = 0.25;

// Pagamento de captura ou venda: { creditos, img }. `quando` = 'captura' | 'venda'.
// parteCaptura: a divisão escolhida em Payment; sem ela (ou 25%), valem as tabelas do documento.
export function pagamento(economia, quando, tier, intensityEfetiva, figurante, parteCaptura) {
  const t = normalizarTier(tier);
  if (t == null) return null;
  if (parteCaptura != null && parteCaptura !== PARTE_CAPTURA_PADRAO && !ehTierImaginario(t)) {
    const preco = precoDoTier(economia, t);
    if (!preco) return null;
    const total = preco.creditos * 0.16 * intensityEfetiva;
    if (quando === 'captura') {
      let v = Math.floor(total * parteCaptura + 1e-9);
      if (figurante) v = Math.min(v, Math.floor(preco.creditos * 0.05 + 1e-9));
      return { creditos: v, img: 0 };
    }
    if (figurante) return { creditos: 0, img: 0 };
    return { creditos: Math.floor(total * (1 - parteCaptura) + 1e-9), img: 0 };
  }
  if (ehTierImaginario(t)) {
    const tab = economia.tiersImaginarios && economia.tiersImaginarios[quando];
    const linha = tab && (tab.porIntensity || tab)[String(intensityEfetiva)];
    const cel = linha && linha[t];
    if (!cel) return null;
    const par = figurante && quando === 'captura' && cel.figurante ? cel.figurante : cel;
    return { creditos: par.creditos || 0, img: par.img || 0 };
  }
  if (quando === 'captura') {
    const tab = figurante ? economia.captura && economia.captura.figurante : economia.captura && economia.captura.regular;
    const linha = linhaDaTabela(tab, intensityEfetiva);
    const v = linha && linha[t - 1];
    return typeof v === 'number' ? { creditos: v, img: 0 } : null;
  }
  if (figurante) return { creditos: 0, img: 0 }; // figurante não tem valor de venda
  const linha = linhaDaTabela(economia.venda, intensityEfetiva);
  const v = linha && linha[t - 1];
  return typeof v === 'number' ? { creditos: v, img: 0 } : null;
}

// ---------------------------------------------------------------------------
// Custo de uma opção

// Preço de lista da k-ésima compra (k começa em 1). Devolve { creditos, img, ok, motivo }.
export function precoDaCompra(op, k, escolhas) {
  const c = op.custo || { tipo: 'gratis' };
  const moeda = c.moeda === 'IMG' ? 'img' : 'creditos';
  const out = (v) => ({ ok: true, creditos: moeda === 'creditos' ? v : 0, img: moeda === 'img' ? v : 0 });
  switch (c.tipo) {
    case 'gratis':
      return out(0);
    case 'fixo':
      return out(c.valor);
    case 'sequencia':
    case 'porCompra': {
      const vs = c.valores || [];
      if (k <= vs.length) return out(vs[k - 1]);
      if (c.depois && typeof c.depois.incremento === 'number' && vs.length > 0) {
        return out(vs[vs.length - 1] + c.depois.incremento * (k - vs.length));
      }
      return { ok: false, creditos: 0, img: 0, motivo: 'além da última compra possível' };
    }
    case 'porEscolha': {
      const lista = (op.escolha && op.escolha.opcoes) || [];
      let soma = 0;
      for (const e of escolhas || []) {
        const alt = lista.find((a) => normalizarNome(a.valor) === normalizarNome(e));
        if (alt && typeof alt.custo === 'number') soma += alt.custo;
      }
      return out(soma);
    }
    default:
      return { ok: false, creditos: 0, img: 0, motivo: 'custo não calculável: ' + c.tipo, manual: true };
  }
}

// ---------------------------------------------------------------------------
// Requisitos

export function descreverRequisito(r, indice) {
  if (!r) return '';
  if (r.id) {
    const o = indice.porId.get(r.id);
    return o ? o.nome : r.id;
  }
  if (r.todos) return r.todos.map((x) => descreverRequisito(x, indice)).join(' e ');
  if (r.qualquerDe) return r.qualquerDe.map((x) => descreverRequisito(x, indice)).join(' ou ');
  if (r.grupo) return (r.minimo || 1) + ' do grupo ' + r.grupo;
  if (r.compras) {
    const o = indice.porId.get(r.compras.id);
    return (o ? o.nome : r.compras.id) + ' comprado ' + r.compras.minimo + ' vezes';
  }
  if (r.origem) return 'origem ' + r.origem;
  if (r.intensity) {
    const a = r.intensity;
    return 'Intensity ' + (a.min != null ? 'mínima ' + a.min : '') + (a.max != null ? ' máxima ' + a.max : '');
  }
  if (r.nao) return 'não ter (' + descreverRequisito(r.nao, indice) + ')';
  if (r.declarado) return r.declarado;
  return '?';
}

// Avalia a expressão. `ctx` = { contagem: Map id->n, intensity, origemSlug, grupos(opcao)->.., declarados: Set }
// `declarado` decide o valor das folhas { declarado }.
function dispensado(ctx, proprio, id) {
  const d = ctx.dispensas && ctx.dispensas.get(proprio);
  return !!(d && d.has(id));
}

function avaliar(r, ctx, indice, proprio, declarado) {
  if (!r) return true;
  if (r.id) return (ctx.contagem.get(r.id) || 0) >= 1 || dispensado(ctx, proprio, r.id);
  if (r.todos) return r.todos.every((x) => avaliar(x, ctx, indice, proprio, declarado));
  if (r.qualquerDe) return r.qualquerDe.some((x) => avaliar(x, ctx, indice, proprio, declarado));
  if (r.grupo) {
    let n = 0;
    for (const [id, q] of ctx.contagem) {
      if (q < 1) continue;
      if (r.exceto === 'self' && id === proprio) continue;
      const o = indice.porId.get(id);
      if (o && o.grupo === r.grupo) n += 1;
    }
    return n >= (r.minimo || 1);
  }
  if (r.compras) return (ctx.contagem.get(r.compras.id) || 0) >= r.compras.minimo || dispensado(ctx, proprio, r.compras.id);
  if (r.origem) return ctx.origemSlug === r.origem;
  if (r.intensity) {
    const a = r.intensity;
    return (a.min == null || ctx.intensity >= a.min) && (a.max == null || ctx.intensity <= a.max);
  }
  if (r.nao) return !avaliar(r.nao, ctx, indice, proprio, declarado);
  if (r.declarado) return declarado;
  return false;
}

function temDeclarado(r) {
  if (!r) return false;
  if (r.declarado) return true;
  if (r.todos) return r.todos.some(temDeclarado);
  if (r.qualquerDe) return r.qualquerDe.some(temDeclarado);
  if (r.nao) return temDeclarado(r.nao);
  return false;
}

function textosDeclarados(r, acc) {
  if (!r) return acc;
  if (r.declarado) acc.push(r.declarado);
  if (r.todos) r.todos.forEach((x) => textosDeclarados(x, acc));
  if (r.qualquerDe) r.qualquerDe.forEach((x) => textosDeclarados(x, acc));
  if (r.nao) textosDeclarados(r.nao, acc);
  return acc;
}

// Efeitos de regra das opções de Intensity que mexem em requisitos e exclusões de grupo.
// `libera-grupo-exclusivo` (grupo): o grupo deixa de excluir (Ancestral Diversity e as raízes de Heritage).
// `dispensa-requisito` (requisito, em): o requisito de `em` pelo id `requisito` vale como atendido (Nomad e Pocket Apartment).
export function efeitosDeRegra(idsIntensity, indice) {
  const liberados = new Set();
  const dispensas = new Map();
  for (const id of idsIntensity) {
    const op = indice.porId.get(id);
    if (!op) continue;
    for (const ef of op.efeitos || []) {
      if (ef.tipo !== 'regra') continue;
      if (ef.id === 'libera-grupo-exclusivo') liberados.add(ef.grupo);
      if (ef.id === 'dispensa-requisito') {
        for (const em of ef.em || []) {
          if (!dispensas.has(em)) dispensas.set(em, new Set());
          dispensas.get(em).add(ef.requisito);
        }
      }
    }
  }
  return { liberados, dispensas };
}

// Diz se uma opção que ainda não está na build teria o requisito atendido com a posse atual.
// Devolve { ok, falta } em que `falta` descreve o que falta (texto para a interface).
export function requisitoAtendido(op, resultado, dados) {
  if (!op.requisitos) return { ok: true, falta: '' };
  const ix = indexarDados(dados);
  const contagem = new Map(Object.entries(resultado.posse || {}));
  const idsIntensity = Object.keys(resultado.posse || {}).filter((id) => id.startsWith('intensity/'));
  const { dispensas } = efeitosDeRegra(idsIntensity, ix);
  const ctx = { contagem, intensity: resultado.resumo.intensityConta, origemSlug: resultado.origemSlug, dispensas };
  if (avaliar(op.requisitos, ctx, ix, op.id, false)) return { ok: true, falta: '' };
  if (temDeclarado(op.requisitos) && avaliar(op.requisitos, ctx, ix, op.id, true)) {
    return { ok: true, falta: '', declarado: textosDeclarados(op.requisitos, []) };
  }
  return { ok: false, falta: descreverRequisito(op.requisitos, ix) };
}

// ---------------------------------------------------------------------------
// Estado

export function estadoVazio() {
  return {
    contractor: '',
    mundo: '',
    condicao: '',
    dr: 1,
    emprestimo: 0,
    intensity: [],
    origem: null, // { id, escolha }
    compras: [], // { id, escolha, quantidade, descontoManual, custoManual, declaracoes, rebates: [nomes] }
    companions: [],
    arquetipos: [], // arquétipos de heritage com que a origem combina: Dragon, Lunarian, Machina, Theos
    tierContractor: '', // tier do contractor no passo 1a, para o desconto por arquétipo (Possess e Substitute usam o da origem)
    // Caderno (depois do chargen)
    chargenEncerrado: false,
    // { nome, local, escopo, categoria, situacao, creditos, img, itens, outras } — só as concluídas pagam.
    // itens: [{ tipo: 'perk', id, escolha, recusado }] ou [{ tipo: 'companion', nome, obra, tier, papel, estado, recusado }]
    missoes: [],
    emprestimos: [], // { descricao, valor } — empréstimo depois do chargen (valor > 0) ou pagamento da dívida (valor < 0)
    ajustes: [], // { descricao, valor } — créditos ganhos ou gastos fora do catálogo (Specific credit modifiers)
    mundosVisitados: [], // { mundo, condicao, dr } — mundos novos depois do inicial; o último é o mundo atual
    tagsPessoas: {}, // nome normalizado -> { nome, mais: [siglas], menos: [siglas] } — tags marcadas ou tiradas à mão
    pvp: null, // { contractor, fora: {chave: true}, tiers: {chave: tier}, rides } — ver pvp.js
  };
}

// Recompensas em item das missões concluídas e aceitas (não recusadas): perks de graça e companions de graça.
// "Missão: <nome>" é o gratis-de da linha. Item recusado vira 80% do preço em créditos, no bloco Mission Rewards.
export const PREFIXO_MISSAO = 'Missão: ';
export function recompensasDeMissoes(estado) {
  const perks = [];
  const companions = [];
  for (const m of (estado && estado.missoes) || []) {
    const nome = m && String(m.nome || '').trim();
    if (!nome || (m.situacao || 'concluida') !== 'concluida') continue;
    for (const it of m.itens || []) {
      if (!it || it.recusado) continue;
      if (it.tipo === 'perk' && it.id) perks.push({ id: it.id, escolha: it.escolha || '', missao: nome });
      else if (it.tipo === 'companion' && String(it.nome || '').trim()) {
        companions.push({ nome: String(it.nome).trim(), obra: it.obra || '', tier: it.tier, entrada: 'gratis', papel: it.papel || 'companion', estado: it.estado || 'no séquito', gratisDe: PREFIXO_MISSAO + nome, daMissao: nome });
      }
    }
  }
  return { perks, companions };
}

// Situação de cada membro do séquito. Só quem está no séquito dá Defense Rebates.
export const ESTADOS_COMPANION = ['no séquito', 'vendida', 'morta', 'exilada', 'trocada'];
export const ESCOPOS_MISSAO = ['quick', 'standard', 'grand'];
export const SITUACOES_MISSAO = ['concluida', 'andamento', 'falhou'];
export const CATEGORIAS_MISSAO = ['Interventions', 'Diversions', 'Retrievals', 'Incursions', 'Mantling', 'Challenge Runs', 'Contractor Requests', 'Other'];
// Limite de empréstimo: +100 por mundo novo visitado, até 5.000 (Company Services, Empréstimo).
export const LIMITE_EMPRESTIMO_MAXIMO = 5000;
export const LIMITE_POR_MUNDO = 100;
const MOTIVO_SEM_REBATE = {
  vendida: 'vendida: o desconto se perde',
  morta: 'morta: perdeu-se do séquito',
  exilada: 'exilada: fora do séquito',
  trocada: 'trocada com outro contractor',
};

export const ARQUETIPOS = ['Dragon', 'Lunarian', 'Machina', 'Theos'];
const ARQUETIPO_DO_GRUPO = { 'heritages-dragon': 'Dragon', 'heritages-lunarian': 'Lunarian', 'heritages-machina': 'Machina', 'heritages-theos': 'Theos' };

function lista(x) {
  if (x == null || x === '') return [];
  return Array.isArray(x) ? x.map(String) : [String(x)];
}

// ---------------------------------------------------------------------------
// Cálculo principal

// Perks de compra que se marcam na própria companion (Other Perks, Global Perks). O percentual negativo é acréscimo.
export const PERKS_DE_COMPRA = {
  yeet: { id: 'outros-perks/yeet', nome: 'Yeet', percentual: 40 },
  'slightly-used': { id: 'outros-perks/slightly-used', nome: 'Slightly Used', percentual: 30 },
  yoink: { id: 'outros-perks/yoink', nome: 'Yoink', percentual: -20 },
  'yoink-gratis': { id: 'outros-perks/yoink', nome: 'Yoink (grátis, mundo natal)', percentual: -20, gratis: true },
};

// Tags marcadas ou tiradas à mão em Pessoas e tags; entradas vazias saem.
export function limparTagsPessoas(t) {
  const out = {};
  if (!t || typeof t !== 'object') return out;
  const sig = (l) => [...new Set((Array.isArray(l) ? l : []).map((x) => String(x).trim()).filter((x) => /^[a-z]{2}$/.test(x)))];
  for (const [k, v] of Object.entries(t)) {
    if (!v || typeof v !== 'object') continue;
    const mais = sig(v.mais);
    const menos = sig(v.menos).filter((x) => !mais.includes(x));
    const nome = String(v.nome || '').trim();
    if (!nome || (!mais.length && !menos.length)) continue;
    out[normalizarNome(nome) || k] = { nome, mais, menos };
  }
  return out;
}

// Linha de ajuste da troca de IMG por créditos (1 IMG = creditosPorImg, sem volta).
export function trocaDeImg(dados, quantidade, descricao = 'Troca de IMG por créditos') {
  const n = Math.max(0, Math.trunc(Number(quantidade) || 0));
  const cambio = (dados.economia.tiersImaginarios && dados.economia.tiersImaginarios.creditosPorImg) || 1000;
  return { descricao, valor: n * cambio, img: -n, troca: true };
}

export function calcular(estadoBruto, dados) {
  const ix = indexarDados(dados);
  const deMissoes = recompensasDeMissoes(estadoBruto);
  const estado = deMissoes.companions.length ? { ...estadoBruto, companions: (estadoBruto.companions || []).concat(deMissoes.companions) } : estadoBruto;
  const eco = dados.economia;
  const avisos = []; // { etiqueta, texto }
  const aviso = (etiqueta, texto) => avisos.push({ etiqueta, texto });

  for (const d of estado.desconhecidas || []) {
    aviso('ERRO', 'Opção desconhecida em ' + d.bloco + ': ' + d.texto + '. O Builder não adivinha o nome mais parecido.');
  }

  // --- Intensity
  const intensityLinhas = [];
  let soma = 0;
  const efeitosRegra = []; // { op, efeito }
  let efeitoBudget = 0;
  let efeitoLimite = 0;
  const idsIntensity = [];
  for (const id of estado.intensity || []) {
    const op = ix.porId.get(id);
    if (!op) {
      aviso('ERRO', 'Opção de Intensity desconhecida: ' + id + '.');
      continue;
    }
    if (idsIntensity.includes(id)) continue;
    idsIntensity.push(id);
    let valor = 0;
    for (const ef of op.efeitos || []) {
      if (ef.tipo === 'intensity') valor += ef.valor;
      else if (ef.tipo === 'budget') efeitoBudget += ef.valor;
      else if (ef.tipo === 'limiteEmprestimo') efeitoLimite += ef.valor;
      else if (ef.tipo === 'regra') efeitosRegra.push({ op, efeito: ef });
    }
    soma += valor;
    intensityLinhas.push({ id, nome: op.nome, valor, op });
  }
  intensityLinhas.sort((a, b) => ix.ordem.get(a.id) - ix.ordem.get(b.id));
  const it = intensityDaConta(soma, eco);
  if (!it.valida) {
    aviso(
      'ERRO',
      'Intensity abaixo de 0 (conta ' + it.conta + '): escolha mais opções que somem até a conta chegar a 0 ou mais.'
    );
  }
  const intensity = it.efetiva;


  // --- Budget e empréstimo
  const dr = Number.isInteger(estado.dr) ? estado.dr : parseInt(estado.dr, 10);
  let budget = null;
  if (!(dr >= 1 && dr <= 10)) aviso('ERRO', 'DR fora da faixa de 1 a 10.');
  else {
    budget = budgetInicial(eco, intensity, dr);
    if (budget == null) aviso('ERRO', 'Sem valor de budget para Intensity ' + intensity + ' e DR ' + dr + ' nos dados.');
  }
  if (budget != null) budget += efeitoBudget;
  const limiteBase = limiteEmprestimoInicial(eco, intensity);
  const limite = limiteBase == null ? null : limiteBase + efeitoLimite;
  const emprestimo = Math.max(0, Math.trunc(Number(estado.emprestimo) || 0));
  if (limite != null && emprestimo > limite) {
    aviso('ERRO', 'Empréstimo na criação (' + emprestimo + ') acima do limite da build inicial (' + limite + ').');
  }

  // --- Posse: compras explícitas + origem
  const contagem = new Map();
  const cont = (id, n) => contagem.set(id, (contagem.get(id) || 0) + n);
  for (const l of intensityLinhas) cont(l.id, 1);
  const comprasValidas = [];
  for (const c of estado.compras || []) {
    const op = ix.porId.get(c.id);
    if (!op) {
      aviso('ERRO', 'Opção desconhecida: ' + c.id + '.');
      continue;
    }
    const q = Math.max(1, Math.trunc(Number(c.quantidade) || 1));
    comprasValidas.push({ c, op, q });
  }
  let origemOp = null;
  let origemSlug = null;
  if (estado.origem && estado.origem.id) {
    origemOp = ix.porId.get(estado.origem.id);
    if (!origemOp) aviso('ERRO', 'Origem desconhecida: ' + estado.origem.id + '.');
    else {
      origemSlug = origemOp.id.split('/')[1];
      cont(origemOp.id, 1);
    }
  }

  // contagem das compras explícitas por opção (para brindes duplicados e requisitos)
  const explicitas = new Map();
  for (const { op, q, c } of comprasValidas) {
    const escolhas = lista(c.escolha);
    const n = op.escolha && op.escolha.multipla ? Math.max(1, escolhas.length) : q;
    explicitas.set(op.id, (explicitas.get(op.id) || 0) + n);
  }

  // --- Brindes
  // Cada compra explícita pode dar opções de graça. Brinde ignora requisito. Se o contractor já tem o perk
  // (compra explícita ou brinde anterior), o brinde vira desconto na compra que o deu.
  const gifts = []; // { op (gifted), de (gifter op), q }
  const descontoDeBrinde = new Map(); // chave da compra -> [{ valor, de }]
  const posse = new Map(explicitas); // contagem explícita + brindes aceitos
  for (const [id, n] of explicitas) cont(id, n);

  const ordenadas = comprasValidas.slice().sort((a, b) => ix.ordem.get(a.op.id) - ix.ordem.get(b.op.id));
  for (const { c, op, q } of ordenadas) {
    const lista_ = [];
    for (const g of op.gratis || []) lista_.push(g);
    const escolhas = lista(c.escolha);
    if (op.escolha && Array.isArray(op.escolha.opcoes)) {
      for (const e of escolhas) {
        const alt = op.escolha.opcoes.find((a) => normalizarNome(a.valor) === normalizarNome(e));
        if (alt && Array.isArray(alt.gratis)) for (const g of alt.gratis) lista_.push(g);
      }
    }
    for (const g of lista_) {
      const alvo = ix.porId.get(g.id);
      if (!alvo) {
        aviso('ERRO', 'Brinde de ' + op.nome + ' aponta para opção desconhecida: ' + g.id + '.');
        continue;
      }
      const copias = (g.quantidade || 1) * (op.escolha && op.escolha.multipla ? 1 : q);
      for (let i = 0; i < copias; i++) {
        const jaTem = posse.get(alvo.id) || 0;
        // O documento só dá desconto se o perk foi comprado antes do brinde. Um perk repetível (ex.: estágios
        // de uma Defense) que só veio de brindes recebe a cópia grátis normalmente, até o limite de repetição.
        const maxAlvo = alvo.repeticao ? (alvo.repeticao.max === undefined ? 1 : alvo.repeticao.max) : 1;
        const cabeMais = maxAlvo === null || jaTem < maxAlvo;
        const compradoAntes = (explicitas.get(alvo.id) || 0) >= 1;
        if (jaTem >= 1 && (compradoAntes || !cabeMais)) {
          // brinde duplicado: desconto igual ao valor do perk grátis, na compra que o deu
          const preco = precoDaCompra(alvo, jaTem + 1, []);
          const valor = preco.ok ? preco.creditos : 0;
          const chave = c;
          if (!descontoDeBrinde.has(chave)) descontoDeBrinde.set(chave, []);
          descontoDeBrinde.get(chave).push({ valor, de: alvo.nome });
        } else {
          gifts.push({ op: alvo, de: op, c });
          posse.set(alvo.id, jaTem + 1);
          cont(alvo.id, 1);
        }
      }
    }
  }

  // --- Perks recebidos de missão: de graça, como brinde. Recompensa de missão pula requisitos, menos perk de
  // Heritage (Mantling: "Heritage perks rewarded by Missions cannot bypass requirements").
  const perksDeMissao = [];
  for (const pm of deMissoes.perks) {
    const alvo = ix.porId.get(pm.id);
    if (!alvo) { aviso('ERRO', 'Recompensa da missão ' + pm.missao + ' aponta para opção desconhecida: ' + pm.id + '.'); continue; }
    gifts.push({ op: alvo, de: { nome: PREFIXO_MISSAO + pm.missao }, escolha: pm.escolha ? [pm.escolha] : [] });
    posse.set(alvo.id, (posse.get(alvo.id) || 0) + 1);
    cont(alvo.id, 1);
    perksDeMissao.push({ op: alvo, missao: pm.missao });
  }

  // --- Requisitos, exclusões e limites das compras explícitas
  const { liberados, dispensas } = efeitosDeRegra(idsIntensity, ix);
  const ctx = { contagem, intensity: it.conta, origemSlug, dispensas };
  const ctxIntensity = { ...ctx, intensity: it.conta };
  for (const { op, missao } of perksDeMissao) {
    if (!op.requisitos || avaliar(op.requisitos, ctxIntensity, ix, op.id, true)) continue;
    if (op.categoria === 'heritages') aviso('ERRO', 'Requisito não atendido: ' + op.nome + ' (recompensa da missão ' + missao + ') exige ' + descreverRequisito(op.requisitos, ix) + '. Perk de Heritage ganho em missão não pula requisito.');
    else aviso('AVISO', op.nome + ' veio da missão ' + missao + ' sem o requisito (' + descreverRequisito(op.requisitos, ix) + '): recompensa de missão pula requisitos.');
  }
  for (const l of intensityLinhas) {
    if (l.op.requisitos && !avaliar(l.op.requisitos, ctxIntensity, ix, l.op.id, false)) {
      aviso('ERRO', 'Requisito não atendido: ' + l.op.nome + ' exige ' + descreverRequisito(l.op.requisitos, ix) + '.');
    }
  }
  for (const { c, op, q } of ordenadas) {
    if (op.requisitos) {
      const ok = avaliar(op.requisitos, ctxIntensity, ix, op.id, false);
      if (!ok) {
        if (temDeclarado(op.requisitos) && avaliar(op.requisitos, ctxIntensity, ix, op.id, true)) {
          for (const t of textosDeclarados(op.requisitos, [])) {
            aviso('AVISO', 'Requisito declarado, que o Builder não verifica: ' + t + '. Afeta: ' + op.nome + '.');
          }
        } else {
          aviso(
            'ERRO',
            'Requisito não atendido: ' + op.nome + ' exige ' + descreverRequisito(op.requisitos, ix) + '.'
          );
        }
      }
    }
    const max = op.repeticao ? (op.repeticao.max === undefined ? 1 : op.repeticao.max) : 1;
    const total = explicitas.get(op.id) || 0;
    if (max !== null && total > max && !(op.escolha && op.escolha.multipla)) {
      aviso('ERRO', op.nome + ' comprado ' + total + ' vezes; o máximo é ' + max + '.');
    }
    if (op.soNaCriacao) {
      /* a build é só o estado de criação: nada a avisar */
    }
  }
  const vistos = new Set();
  const opsCompradas = [];
  for (const { op } of ordenadas) {
    if (!vistos.has(op.id)) {
      vistos.add(op.id);
      opsCompradas.push(op);
    }
  }
  if (origemOp) opsCompradas.push(origemOp);
  for (const g of gifts) if (!vistos.has(g.op.id)) opsCompradas.push(g.op);
  // exclusões entre opções de Intensity e entre estas e as compras (Nomad, Twilight Zone, No Templates etc.)
  checarExclusoes([...intensityLinhas.map((l) => l.op), ...opsCompradas], ix, aviso, liberados);

  // opções de Intensity que bloqueiam categorias
  for (const { op: opInt, efeito } of efeitosRegra) {
    if (efeito.id === 'bloqueia-categoria') {
      const excecoes = efeito.exceto || [];
      for (const o of opsCompradas) {
        if (o.categoria === efeito.categoria && !excecoes.includes(o.id)) {
          aviso('ERRO', opInt.nome + ' bloqueia ' + efeito.categoria + ', mas a build tem ' + o.nome + '.');
        }
      }
    }
  }

  // --- Linhas de opção
  // montar por categoria, em ordem do documento
  const linhasPorCat = new Map();
  const empurra = (cat, linha) => {
    if (!linhasPorCat.has(cat)) linhasPorCat.set(cat, []);
    linhasPorCat.get(cat).push(linha);
  };
  const naoConfirmadas = new Map(); // nome -> true
  const regrasUsadas = new Map(); // id regra -> Set(nomes)
  const usaRegra = (id, nome) => {
    if (!regrasUsadas.has(id)) regrasUsadas.set(id, new Set());
    regrasUsadas.get(id).add(nome);
  };

  function linhaDeCompra(op, c, q) {
    const escolhas = lista(c.escolha);
    const multipla = !!(op.escolha && op.escolha.multipla);
    const nCompras = multipla ? 1 : q;
    const inicio = (op.__iniciais && op.__iniciais) || 0;
    let lista_ = 0;
    let img = 0;
    let fatal = null;
    let manual = false;
    const base = precosAnteriores.get(op.id) || 0;
    for (let k = 1; k <= nCompras; k++) {
      const p = precoDaCompra(op, base + k, escolhas);
      if (!p.ok) {
        if (p.manual) manual = true;
        else fatal = p.motivo;
        break;
      }
      lista_ += p.creditos;
      img += p.img;
    }
    precosAnteriores.set(op.id, base + nCompras);
    return { lista: lista_, img, fatal, manual, escolhas, q: nCompras };
  }
  const precosAnteriores = new Map();

  // Origem
  if (origemOp) {
    const c = { id: origemOp.id, escolha: estado.origem.escolha, quantidade: 1 };
    let custoCred = 0;
    let custoImg = 0;
    let rotuloEscolha = lista(estado.origem.escolha);
    const linha = { tipo: 'opcao', nome: origemOp.nome, escolha: rotuloEscolha, quantidade: 1, op: origemOp, categoria: 'origens' };
    if (origemOp.custo && origemOp.custo.tipo === 'precoDoTier') {
      const m = /^(.*?),\s*tier\s+([0-9]+|[xyzXYZ])\s*$/.exec(rotuloEscolha[0] || '');
      if (!m) {
        aviso('ERRO', origemOp.nome + ': informe o nome e o tier da companion, no formato "Nome, tier N".');
      } else {
        const p = precoDoTier(eco, m[2]);
        if (!p) aviso('ERRO', origemOp.nome + ': tier inválido (' + m[2] + ').');
        else {
          custoCred = p.creditos;
          custoImg = p.img;
          linha.companion = { nome: m[1].trim(), tier: normalizarTier(m[2]) };
          if (!(eco.precoPorTier && eco.precoPorTier.verificado)) naoConfirmadas.set('precoPorTier', true);
        }
      }
    } else {
      const p = precoDaCompra(origemOp, 1, rotuloEscolha);
      if (p.ok) {
        custoCred = p.creditos;
        custoImg = p.img;
      } else if (p.manual) {
        custoCred = Math.trunc(Number(estado.origem.custoManual) || 0);
        linha.manual = true;
        usaRegra(origemOp.regraEspecial || 'custo-textual', origemOp.nome);
      }
    }
    linha.lista = custoCred;
    linha.custo = custoCred;
    linha.custoImg = custoImg;
    if (origemOp.regraEspecial && !regraImplementada(origemOp.regraEspecial)) usaRegra(origemOp.regraEspecial, origemOp.nome);
    if (origemOp.verificado === false) naoConfirmadas.set(origemOp.nome, true);
    empurra('origens', linha);
  }

  // Desconto por arquétipo: o preço do tier do contractor no passo 1a abate as heritages do arquétipo da origem,
  // na ordem do documento, com teto de 80% por perk, até acabar. Drop-In e Walk-In só com Power Swap.
  const arquetipos = lista(estado.arquetipos).filter((a) => ARQUETIPOS.includes(a));
  let poolArquetipo = 0;
  let motivoSemArquetipo = '';
  {
    const linhaOrigem = (linhasPorCat.get('origens') || [])[0];
    const tierInformado = estado.tierContractor !== undefined && estado.tierContractor !== '' && estado.tierContractor !== null ? normalizarTier(estado.tierContractor) : null;
    const tierC = tierInformado != null ? tierInformado : linhaOrigem && linhaOrigem.companion ? linhaOrigem.companion.tier : null;
    const temPowerSwap = (contagem.get('outros-perks/power-swap') || 0) > 0;
    if (!origemOp) motivoSemArquetipo = 'sem origem';
    else if (['drop-in', 'walk-in'].includes(origemSlug) && !temPowerSwap) motivoSemArquetipo = origemOp.nome + ' sem Power Swap não tem desconto por arquétipo';
    else if (!arquetipos.length) motivoSemArquetipo = 'nenhum arquétipo informado';
    else if (tierC == null) motivoSemArquetipo = 'tier do contractor não informado';
    else {
      const p = precoDoTier(eco, tierC);
      if (!p) motivoSemArquetipo = 'tier do contractor inválido';
      else if (ehTierImaginario(tierC) && !temPowerSwap) motivoSemArquetipo = 'tier imaginário só conta com Power Swap';
      else poolArquetipo = ehTierImaginario(tierC) ? p.img * (eco.creditosPorImg || 1000) : p.creditos;
    }
  }
  const poolArquetipoInicial = poolArquetipo;

  // Defense Rebates: cada pessoa com o traço da Defense dá o preço do tier dela no passo 1a, com teto de 40% de uma compra
  // da Defense; a soma do que uma pessoa dá não passa do preço do tier dela (menos Yeet e Slightly Used na compra dela).
  const rebatesDesligados = idsIntensity.includes('intensity/defense-rebates-disabled');
  const idDivisao = idsIntensity.find((id) => id in DIVISAO_PAGAMENTO);
  const parteCaptura = idDivisao ? DIVISAO_PAGAMENTO[idDivisao] : null;
  const saldoDeRebate = new Map(); // nome normalizado -> créditos que a pessoa ainda pode dar
  const pessoasDeRebate = new Map(); // nome normalizado -> { nome, valor } ou { nome, motivo }
  {
    const linhaOrigem = (linhasPorCat.get('origens') || [])[0];
    const tierInf = estado.tierContractor !== undefined && estado.tierContractor !== '' && estado.tierContractor !== null ? normalizarTier(estado.tierContractor) : null;
    const tierC = tierInf != null ? tierInf : linhaOrigem && linhaOrigem.companion ? linhaOrigem.companion.tier : null;
    const pc = tierC != null ? precoDoTier(eco, tierC) : null;
    if (origemSlug === 'walk-in') pessoasDeRebate.set('contractor', { nome: 'contractor', motivo: 'Walk-In não dá desconto de Defense' });
    else if (!pc || ehTierImaginario(tierC)) pessoasDeRebate.set('contractor', { nome: 'contractor', motivo: 'informe o tier do contractor na aba Origin' });
    else pessoasDeRebate.set('contractor', { nome: 'contractor', valor: pc.creditos });
    for (const cp of estado.companions || []) {
      const chave = normalizarNome(cp.nome);
      const tc = normalizarTier(cp.tier);
      const p = tc != null ? precoDoTier(eco, tc) : null;
      if ((cp.papel || 'companion') === 'figurante') pessoasDeRebate.set(chave, { nome: cp.nome, motivo: 'figurante não dá desconto de Defense' });
      else if (MOTIVO_SEM_REBATE[cp.estado]) pessoasDeRebate.set(chave, { nome: cp.nome, motivo: MOTIVO_SEM_REBATE[cp.estado] });
      else if (!p || ehTierImaginario(tc)) pessoasDeRebate.set(chave, { nome: cp.nome, motivo: 'tier imaginário ou inválido' });
      else {
        const perk = cp.entrada === 'compra' ? PERKS_DE_COMPRA[cp.perk] : null;
        const direto = perk && perk.percentual > 0 ? Math.floor((p.creditos * perk.percentual) / 100) : 0;
        pessoasDeRebate.set(chave, { nome: cp.nome, valor: Math.max(0, p.creditos - direto) });
      }
    }
    for (const [k, v] of pessoasDeRebate) if (v.valor != null) saldoDeRebate.set(k, v.valor);
  }
  const semDireitoArquetipo = !origemOp || motivoSemArquetipo.includes('sem Power Swap');
  const heritagesSemArquetipo = [];

  // Intensity: linhas próprias
  // Compras explícitas, na ordem do documento
  for (const { c, op, q } of ordenadas) {
    const r = linhaDeCompra(op, c, q);
    const linha = {
      tipo: 'opcao',
      nome: op.nome,
      escolha: r.escolhas,
      quantidade: r.q > 1 ? r.q : 1,
      op,
      categoria: op.categoria,
      lista: r.lista,
      custoImg: r.img,
    };
    // Pessoas que o usuário desmarcou de propósito no Defense Rebate (a interface marca as outras pelas tags).
    if (Array.isArray(c.rebatesTirados) && c.rebatesTirados.length) linha.semRebate = c.rebatesTirados.slice();
    if (r.fatal) aviso('ERRO', op.nome + ': ' + r.fatal + '.');
    // regras especiais
    const itens = []; // { real, motivo }
    if (op.regraEspecial && !regraImplementada(op.regraEspecial)) usaRegra(op.regraEspecial, op.nome);
    if (op.custo && op.custo.tipo === 'diferencaDeTier') {
      const ps = custoPowerSwap(eco, c.swap);
      if (ps.ok) {
        r.manual = false;
        linha.lista = ps.creditos * r.q;
        linha.swap = { de: ps.de, para: ps.para, situacao: ps.situacao };
      } else {
        aviso('AVISO', op.nome + ': ' + ps.motivo + (c.swap ? '.' : ' para o Builder calcular; por enquanto vale o custo informado à mão (' + (Math.trunc(Number(c.custoManual) || 0)) + ').'));
      }
    }
    if (r.manual) {
      linha.manual = true;
      linha.lista = Math.trunc(Number(c.custoManual) || 0);
      usaRegra(op.regraEspecial || 'custo-textual', op.nome);
    }
    // descontos de condição declarada
    const decl = new Set(lista(c.declaracoes));
    for (const d of op.descontos || []) {
      if (d.tipo === 'condicao') {
        if (decl.has(d.id)) itens.push({ real: (linha.lista * d.percentual) / 100, motivo: 'condição declarada: ' + d.id });
      } else if (d.tipo === 'porArquetipo') {
        /* calculado abaixo, depois dos outros descontos, para respeitar o teto de 80% */
      } else if (d.tipo === 'porMembro') {
        const nomes = [...new Set(lista(c.rebates).map((n) => normalizarNome(n)))];
        if (nomes.length && rebatesDesligados) {
          aviso('AVISO', op.nome + ': Defense Rebates Disabled desliga os descontos de Defense; os marcados não foram aplicados.');
          continue;
        }
        const umaCompra = linha.lista / Math.max(1, r.q);
        const tetoPessoa = Math.floor((umaCompra * (d.percentual || 40)) / 100);
        let usado = 0;
        for (const n of nomes) {
          const pessoa = pessoasDeRebate.get(n);
          if (!pessoa) { aviso('ERRO', op.nome + ': desconto de Defense de ' + n + ', que não está na build.'); continue; }
          if (pessoa.valor == null) { aviso('AVISO', op.nome + ': ' + pessoa.nome + ' não deu desconto (' + pessoa.motivo + ').'); continue; }
          const v = Math.min(tetoPessoa, saldoDeRebate.get(n) || 0, Math.max(0, linha.lista - usado));
          if (v <= 0) continue;
          saldoDeRebate.set(n, (saldoDeRebate.get(n) || 0) - v);
          usado += v;
          itens.push({ real: v, motivo: 'rebate: ' + pessoa.nome });
        }
      } else {
        usaRegra('custo-textual', op.nome);
      }
    }
    if (typeof c.descontoManual === 'number' && c.descontoManual > 0) {
      itens.push({ real: c.descontoManual, motivo: 'informado pelo usuário' });
    }
    // brinde duplicado
    for (const d of descontoDeBrinde.get(c) || []) {
      itens.push({ real: d.valor, motivo: 'brinde duplicado de ' + d.de });
    }
    // teto de 80% (exceto Talents e Defenses)
    const semTeto = (eco.tetoDescontos && eco.tetoDescontos.semTeto) || ['talents', 'defenses'];
    const tetoPct = (eco.tetoDescontos && eco.tetoDescontos.percentual) || 80;
    // desconto por arquétipo: o que ainda cabe sob o teto, até acabar o valor do tier
    if ((op.descontos || []).some((d) => d.tipo === 'porArquetipo') && linha.lista > 0) {
      const arq = ARQUETIPO_DO_GRUPO[op.grupo];
      if (arq && arquetipos.includes(arq) && poolArquetipo > 0) {
        const jaTem = itens.reduce((a, i) => a + i.real, 0);
        const cabe = Math.max(0, Math.floor((linha.lista * tetoPct) / 100 - jaTem));
        const usa = Math.min(poolArquetipo, cabe);
        if (usa > 0) {
          itens.push({ real: usa, motivo: 'arquétipo ' + arq });
          poolArquetipo -= usa;
        }
      } else if (arq && poolArquetipoInicial === 0 && !semDireitoArquetipo) {
        heritagesSemArquetipo.push(op.nome);
      }
    }
    let total = itens.reduce((a, i) => a + i.real, 0);
    if (linha.lista < 0) {
      // Power Swap que baixa o tier devolve crédito: custo negativo, sem desconto.
      linha.custo = linha.lista;
      linha.desconto = 0;
      linha.descontos = [];
      empurra(op.categoria, linha);
      continue;
    }
    if (!semTeto.includes(op.categoria)) {
      const max = (linha.lista * tetoPct) / 100;
      if (total > max + 1e-9) {
        aviso('AVISO', 'Descontos de ' + op.nome + ' passam de ' + tetoPct + '% do preço de lista; o motor limitou a ' + tetoPct + '%.');
        total = max;
      }
    }
    if (total > linha.lista) total = linha.lista;
    const custo = Math.max(0, teto(linha.lista - total));
    linha.custo = custo;
    linha.desconto = linha.lista - custo;
    linha.descontos = distribuirDesconto(itens, linha.desconto);
    if (op.verificado === false) naoConfirmadas.set(op.nome, true);
    empurra(op.categoria, linha);
  }
  if (heritagesSemArquetipo.length && poolArquetipoInicial === 0) {
    aviso('AVISO', 'Desconto por arquétipo não aplicado (' + motivoSemArquetipo + '). Se a origem combina com o arquétipo de uma heritage, informe na aba Origin os arquétipos e o tier do contractor. Afeta: ' + heritagesSemArquetipo.join(', ') + '.');
  }

  // Brindes
  for (const g of gifts) {
    const linha = {
      tipo: 'opcao',
      nome: g.op.nome,
      escolha: g.escolha || [],
      quantidade: 1,
      op: g.op,
      categoria: g.op.categoria,
      lista: 0,
      custo: 0,
      custoImg: 0,
      gratisDe: g.de.nome,
    };
    if (g.op.verificado === false) naoConfirmadas.set(g.op.nome, true);
    empurra(g.op.categoria, linha);
  }

  // ordenar linhas de cada categoria pela ordem do documento (brindes e compras na mesma ordem)
  for (const [, ls] of linhasPorCat) {
    ls.sort((a, b) => {
      if (a.categoria === 'origens' && b.categoria === 'origens') return 0;
      const d = ix.ordem.get(a.op.id) - ix.ordem.get(b.op.id);
      if (d !== 0) return d;
      // compra antes do brinde da mesma opção
      return (a.gratisDe ? 1 : 0) - (b.gratisDe ? 1 : 0);
    });
  }

  // --- Companions
  const companions = [];
  for (const cp of estado.companions || []) {
    const t = normalizarTier(cp.tier);
    const linha = {
      tipo: 'companion',
      nome: cp.nome,
      obra: cp.obra || '-',
      tier: t,
      entrada: cp.entrada || 'compra',
      papel: cp.papel || 'companion',
      de: cp.de || '',
      estado: cp.estado || 'no séquito',
      custo: 0,
      custoImg: 0,
      ganho: 0,
      ganhoImg: 0,
      venda: 0,
      vendaImg: 0,
      desconto: 0,
      lista: 0,
      gratisDe: cp.gratisDe || '',
      perk: cp.perk || '',
    };
    if (t == null) {
      aviso('ERRO', 'Companion ' + cp.nome + ': tier inválido (' + cp.tier + ').');
      companions.push(linha);
      continue;
    }
    const figurante = linha.papel === 'figurante';
    const p = precoDoTier(eco, t);
    if (linha.entrada === 'compra') {
      if (!p) aviso('ERRO', 'Companion ' + cp.nome + ': sem preço para o tier ' + t + '.');
      else {
        linha.lista = p.creditos;
        linha.listaImg = p.img;
        let cred = p.creditos;
        let img = p.img;
        if ((linha.papel === 'familiar' || linha.papel === 'follower') && linha.de) {
          const mestre = (estado.companions || []).find((x) => normalizarNome(x.nome) === normalizarNome(linha.de));
          if (mestre) {
            const desc = Math.floor(cred / 2);
            cred = cred - desc;
            linha.desconto = desc;
            linha.descontos = [{ valor: desc, motivo: '50% do mestre ' + linha.de }];
          } else {
            aviso('AVISO', 'Companion ' + cp.nome + ': mestre ' + linha.de + ' não está na build; sem desconto de 50%.');
          }
        }
        const perk = PERKS_DE_COMPRA[linha.perk];
        if (linha.perk && !perk) aviso('ERRO', 'Companion ' + cp.nome + ': perk de compra desconhecido (' + linha.perk + ').');
        else if (perk && ehTierImaginario(t)) {
          aviso('AVISO', 'Companion ' + cp.nome + ': ' + perk.nome + ' não foi aplicado, porque o tier ' + t + ' é pago em IMG; confira à mão.');
        } else if (perk) {
          const base = p.creditos;
          if (perk.percentual < 0) {
            // Yoink: acréscimo sobre o preço do tier, com mínimo de 1 (ou de graça para quem começa no mundo natal da pessoa)
            const extra = perk.gratis ? 0 : Math.max(1, Math.floor((base * -perk.percentual) / 100));
            cred += extra;
            if (extra) linha.acrescimos = [{ valor: extra, motivo: perk.nome + ', +' + -perk.percentual + '%' }];
          } else {
            const desc = Math.min(cred, Math.floor((base * perk.percentual) / 100));
            cred -= desc;
            linha.desconto += desc;
            linha.descontos = (linha.descontos || []).concat([{ valor: desc, motivo: perk.nome + ', ' + perk.percentual + '%' }]);
          }
        }
        linha.custo = cred;
        linha.custoImg = img;
        if (!ehTierImaginario(t) && !(eco.precoPorTier && eco.precoPorTier.verificado)) naoConfirmadas.set('precoPorTier', true);
      }
    } else if (linha.entrada === 'captura') {
      const pg = pagamento(eco, 'captura', t, intensity, figurante, parteCaptura);
      if (!pg) aviso('ERRO', 'Companion ' + cp.nome + ': sem valor de captura para o tier ' + t + '.');
      else {
        linha.ganho = pg.creditos;
        linha.ganhoImg = pg.img;
      }
    } else if (['gratis', 'origem', 'yeet'].includes(linha.entrada)) {
      /* custo 0 */
    } else {
      aviso('ERRO', 'Companion ' + cp.nome + ': entrada desconhecida (' + linha.entrada + ').');
    }
    if (linha.estado === 'vendida') {
      const pg = pagamento(eco, 'venda', t, intensity, figurante, parteCaptura);
      if (!pg) aviso('ERRO', 'Companion ' + cp.nome + ': sem valor de venda para o tier ' + t + '.');
      else {
        linha.venda = pg.creditos;
        linha.vendaImg = pg.img;
      }
    }
    if ((linha.entrada === 'captura' || linha.estado === 'vendida') && ehTierImaginario(t) && parteCaptura != null && parteCaptura !== PARTE_CAPTURA_PADRAO) {
      aviso('AVISO', 'Companion ' + cp.nome + ': tier imaginário usa as tabelas de IMG do documento; a divisão de Payment não foi aplicada.');
    }
    if (linha.entrada === 'captura' || linha.estado === 'vendida') {
      for (const idIt of idsIntensity) {
        const opIt = ix.porId.get(idIt);
        if (opIt && opIt.regraEspecial && !regraImplementada(opIt.regraEspecial)) usaRegra(opIt.regraEspecial, opIt.nome);
      }
      if (!ehTierImaginario(t) && !(eco.precoPorTier && eco.precoPorTier.verificado)) {
        // as tabelas de captura e venda são do documento; só a compra depende do preço por tier
      }
    }
    companions.push(linha);
  }

  // --- Saldo corrente
  let saldo = (budget == null ? 0 : budget) + emprestimo;
  let gastos = 0;
  let ganhos = 0;
  let imgGastos = 0;
  let imgGanhos = 0;
  const blocos = [];
  for (const b of BLOCOS) {
    if (b.categoria === 'intensity') continue;
    const ls = linhasPorCat.get(b.categoria) || [];
    if (ls.length === 0) continue;
    let sub = 0;
    for (const l of ls) {
      saldo -= l.custo;
      gastos += l.custo;
      sub += l.custo;
      imgGastos += l.custoImg || 0;
      l.saldo = saldo;
    }
    blocos.push({ categoria: b.categoria, titulo: b.titulo, linhas: ls, subtotal: { gastos: sub, ganhos: 0 } });
  }
  if (companions.length) {
    let sg = 0;
    let sn = 0;
    for (const l of companions) {
      const custo = l.custo;
      const ganho = l.ganho + l.venda;
      saldo = saldo - custo + ganho;
      sg += custo;
      sn += ganho;
      gastos += custo;
      ganhos += ganho;
      imgGastos += l.custoImg || 0;
      imgGanhos += (l.ganhoImg || 0) + (l.vendaImg || 0);
      l.saldo = saldo;
    }
    blocos.push({ categoria: 'companions', titulo: 'Companions', linhas: companions, subtotal: { gastos: sg, ganhos: sn } });
  }
  // Recompensas de missões (créditos e IMG; o resto fica escrito)
  const missoes = (estado.missoes || []).filter((m) => m && String(m.nome || '').trim());
  if (missoes.length) {
    let sn = 0;
    const ls = missoes.map((m) => {
      const situacao = SITUACOES_MISSAO.includes(m.situacao) ? m.situacao : 'concluida';
      const paga = situacao === 'concluida';
      // Itens da recompensa. Recusar um item do catálogo dá 80% do preço de lista dele em créditos (ou IMG).
      const itens = [];
      let recusaCred = 0;
      let recusaImg = 0;
      for (const it of m.itens || []) {
        if (!it) continue;
        const item = { tipo: it.tipo, recusado: !!it.recusado, valor: 0, valorImg: 0 };
        let preco = null;
        if (it.tipo === 'perk') {
          const op = ix.porId.get(it.id);
          item.nome = op ? op.nome : String(it.id || '');
          item.id = it.id;
          item.escolha = it.escolha || '';
          if (op) { const p = precoDaCompra(op, 1, it.escolha ? [it.escolha] : []); if (p.ok) preco = p; }
        } else if (it.tipo === 'companion') {
          if (!String(it.nome || '').trim()) continue;
          item.nome = String(it.nome).trim();
          item.obra = it.obra || '';
          item.tier = normalizarTier(it.tier);
          item.papel = it.papel || 'companion';
          item.estado = it.estado || 'no séquito';
          if (item.tier != null) preco = precoDoTier(eco, item.tier);
        } else continue;
        if (item.recusado && preco) {
          item.valor = Math.floor(((preco.creditos || 0) * 80) / 100 + 1e-9);
          item.valorImg = Math.floor(((preco.img || 0) * 80) / 100 + 1e-9);
          if (paga) { recusaCred += item.valor; recusaImg += item.valorImg; }
        }
        itens.push(item);
      }
      const ganho = paga ? Math.max(0, Math.trunc(Number(m.creditos) || 0)) + recusaCred : 0;
      const img = paga ? Math.max(0, Math.trunc(Number(m.img) || 0)) + recusaImg : 0;
      saldo += ganho;
      ganhos += ganho;
      sn += ganho;
      imgGanhos += img;
      return {
        tipo: 'missao', nome: String(m.nome).trim(), local: String(m.local || '').trim(),
        escopo: ESCOPOS_MISSAO.includes(m.escopo) ? m.escopo : '', categoria: String(m.categoria || '').trim(), situacao,
        recompensa: Math.max(0, Math.trunc(Number(m.creditos) || 0)), recompensaImg: Math.max(0, Math.trunc(Number(m.img) || 0)),
        ganho, ganhoImg: img, itens, outras: String(m.outras || '').trim(), saldo,
      };
    });
    blocos.push({ categoria: 'missoes', titulo: 'Mission Rewards', linhas: ls, subtotal: { gastos: 0, ganhos: sn } });
  }
  // Empréstimos e pagamentos depois do chargen
  const emprestimos = (estado.emprestimos || []).filter((a) => a && Math.trunc(Number(a.valor) || 0) !== 0);
  let devedor = emprestimo;
  if (emprestimos.length) {
    const ls = emprestimos.map((a) => {
      const v = Math.trunc(Number(a.valor));
      saldo += v;
      devedor += v;
      return { tipo: 'emprestimo', nome: String(a.descricao || '').trim() || (v > 0 ? 'Loan' : 'Loan payment'), valor: v, saldo, devedor };
    });
    blocos.push({ categoria: 'emprestimos', titulo: 'Loans', linhas: ls, subtotal: { gastos: 0, ganhos: 0 } });
  }
  const mundosVisitados = (estado.mundosVisitados || []).filter((m) => m && String(m.mundo || '').trim());
  const limiteAtual = limite == null ? null : Math.min(LIMITE_EMPRESTIMO_MAXIMO, Math.max(limite, limite + LIMITE_POR_MUNDO * mundosVisitados.length));
  if (devedor < 0) aviso('AVISO', 'Os pagamentos passam do que foi emprestado (saldo devedor ' + devedor + ').');
  if (limiteAtual != null && devedor > limiteAtual) aviso('AVISO', 'Saldo devedor (' + devedor + ') acima do limite de empréstimo (' + limiteAtual + '): o excesso de juros vira dívida.');

  // Ajustes de crédito (e de IMG) fora do catálogo. `img` > 0 é IMG ganho, < 0 é IMG gasto.
  // Troca de IMG (regras-basicas.md#tiers-imaginários): depois da build inicial, IMG que sobra pode
  // virar créditos pelo câmbio (1 IMG = 1000), sem volta. A linha leva `troca: true`, valor e img.
  const cambioImg = (eco.tiersImaginarios && eco.tiersImaginarios.creditosPorImg) || 1000;
  const ajustes = (estado.ajustes || []).filter((a) => a && String(a.descricao || '').trim() && (Math.trunc(Number(a.valor) || 0) !== 0 || Math.trunc(Number(a.img) || 0) !== 0));
  let temTrocaDeImg = false;
  if (ajustes.length) {
    let sg = 0;
    let sn = 0;
    const ls = ajustes.map((a) => {
      const v = Math.trunc(Number(a.valor) || 0);
      const im = Math.trunc(Number(a.img) || 0);
      saldo += v;
      if (v > 0) { ganhos += v; sn += v; } else { gastos -= v; sg -= v; }
      if (im > 0) imgGanhos += im;
      else imgGastos -= im;
      const nome = String(a.descricao).trim();
      const l = { tipo: 'ajuste', nome, valor: v, saldo };
      if (im) l.img = im;
      if (a.troca) {
        l.troca = true;
        temTrocaDeImg = true;
        if (!(im < 0) || v !== -im * cambioImg) aviso('ERRO', 'Troca de IMG "' + nome + '": cada IMG vale ' + cambioImg + ' créditos (' + -im + ' IMG dariam ' + -im * cambioImg + ').');
        if (!estado.chargenEncerrado) aviso('ERRO', 'Troca de IMG "' + nome + '": a troca só vale depois da build inicial (marque "Chargen encerrado" no Caderno).');
      }
      return l;
    });
    blocos.push({ categoria: 'ajustes', titulo: 'Specific credit modifiers', linhas: ls, subtotal: { gastos: sg, ganhos: sn } });
  }
  // Caderno: o que só vale na criação, e o que só existe depois dela
  if (!estado.chargenEncerrado) {
    if (missoes.length) aviso('AVISO', 'Missões não existem durante a criação: marque "Chargen encerrado" no Caderno antes de lançar missões.');
    if (emprestimos.length) aviso('AVISO', 'Empréstimo depois do chargen lançado com o chargen ainda aberto: na criação, use o campo Empréstimo na criação.');
  } else if (estado.foto && typeof estado.foto === 'object') {
    const f = estado.foto;
    const mudou = [];
    const conj = (x) => JSON.stringify([...new Set(x || [])].sort());
    if (conj(f.intensity) !== conj(estado.intensity)) mudou.push('Intensity');
    if (JSON.stringify(f.origem || null) !== JSON.stringify(estado.origem || null)) mudou.push('origem');
    if ((f.emprestimo || 0) !== (estado.emprestimo || 0)) mudou.push('empréstimo na criação');
    if (String(f.mundo || '') !== String(estado.mundo || '') || (f.dr || 1) !== (estado.dr || 1)) mudou.push('mundo inicial');
    if (mudou.length) aviso('AVISO', 'Mudou depois do chargen, e só vale na criação: ' + mudou.join(', ') + '. Desfaça ou refaça a foto do chargen no Caderno.');
  }
  if (temTrocaDeImg && imgGanhos - imgGastos < 0) aviso('ERRO', 'Saldo de IMG negativo (' + (imgGanhos - imgGastos) + '): a troca usa mais IMG do que há.');
  const dividas = saldo < 0;
  if (dividas) aviso('ERRO', 'Saldo final negativo (' + saldo + '): com dívida não há compras.');

  // --- Avisos derivados
  if (naoConfirmadas.has('precoPorTier')) {
    const afetados = [];
    for (const l of companions) if (l.entrada === 'compra' && !ehTierImaginario(l.tier)) afetados.push(l.nome);
    const orig = (linhasPorCat.get('origens') || []).find((l) => l.companion);
    if (orig) afetados.unshift(orig.companion.nome);
    const aviso_ = (eco.precoPorTier && eco.precoPorTier.aviso) || '';
    const lista_ = eco.precoPorTier && eco.precoPorTier.tier ? Object.values(eco.precoPorTier.tier).join(', ') : '';
    avisos.push({
      etiqueta: 'NÃO CONFIRMADO',
      texto:
        'Preço por tier (' + lista_ + '): a tabela do documento é uma imagem e não vem no texto exportado.' +
        (afetados.length ? ' Afeta: ' + afetados.join(', ') + '.' : ''),
    });
    naoConfirmadas.delete('precoPorTier');
    void aviso_;
  }
  for (const nome of naoConfirmadas.keys()) {
    avisos.push({
      etiqueta: 'NÃO CONFIRMADO',
      texto: nome + ': custo ou requisito vieram da referência sem conferência no documento (ver docs/pendencias-de-dados.md).',
    });
  }
  for (const [id, nomes] of regrasUsadas) {
    const r = REGRAS_ESPECIAIS[id];
    if (!r) {
      avisos.push({ etiqueta: 'NÃO IMPLEMENTADA', texto: id + ': regra desconhecida do motor. Afeta: ' + [...nomes].join(', ') + '.' });
    } else if (!r.implementada) {
      avisos.push({ etiqueta: 'NÃO IMPLEMENTADA', texto: r.titulo + ': ' + r.aviso + ' Afeta: ' + [...nomes].join(', ') + '.' });
    }
  }
  // ordem fixa das etiquetas
  const ordemEtiqueta = { ERRO: 0, 'NÃO CONFIRMADO': 1, 'NÃO IMPLEMENTADA': 2, AVISO: 3 };
  avisos.forEach((a, i) => (a.__i = i));
  avisos.sort((a, b) => ordemEtiqueta[a.etiqueta] - ordemEtiqueta[b.etiqueta] || a.__i - b.__i);
  avisos.forEach((a) => delete a.__i);

  const posseObj = {};
  for (const [id, n] of contagem) if (n > 0) posseObj[id] = n;
  return {
    posse: posseObj,
    origemSlug,
    resumo: {
      contractor: estado.contractor || '',
      mundo: estado.mundo || '',
      condicao: estado.condicao || '',
      dr,
      intensity,
      intensityConta: it.conta,
      budgetInicial: budget,
      emprestimo,
      limiteEmprestimo: limite,
      arquetipos,
      tierContractor: estado.tierContractor === undefined || estado.tierContractor === null ? '' : String(estado.tierContractor),
      chargenEncerrado: !!estado.chargenEncerrado,
      mundosVisitados: mundosVisitados.map((m) => ({ mundo: String(m.mundo).trim(), condicao: String(m.condicao || '').trim(), dr: Number.isInteger(m.dr) ? m.dr : null })),
      limiteEmprestimoAtual: limiteAtual,
      saldoDevedor: devedor,
      descontoArquetipo: { total: poolArquetipoInicial, sobra: poolArquetipo },
      tagsPessoas: limparTagsPessoas(estado.tagsPessoas),
      pvp: estado.pvp && typeof estado.pvp === 'object' ? estado.pvp : null,
    },
    intensity: { linhas: intensityLinhas, soma, conta: it.conta, base: it.base, valida: it.valida },
    blocos,
    conferencia: {
      budgetInicial: budget == null ? 0 : budget,
      emprestimo: devedor,
      ganhos,
      gastos,
      saldoFinal: saldo,
      divida: dividas,
      img: { gastos: imgGastos, ganhos: imgGanhos, saldo: imgGanhos - imgGastos },
    },
    avisos,
  };
}

// Reparte o desconto inteiro entre os itens (cada item entra com o piso do seu valor real;
// a sobra vai para o primeiro, e um corte do teto sai dos últimos).
export function distribuirDesconto(itens, totalInteiro) {
  const ints = itens.map((i) => ({ valor: Math.floor(i.real + 1e-9), motivo: i.motivo }));
  let soma = ints.reduce((a, i) => a + i.valor, 0);
  if (soma < totalInteiro && ints.length) {
    ints[0].valor += totalInteiro - soma;
    soma = totalInteiro;
  }
  for (let k = ints.length - 1; k >= 0 && soma > totalInteiro; k--) {
    const tira = Math.min(ints[k].valor, soma - totalInteiro);
    ints[k].valor -= tira;
    soma -= tira;
  }
  return ints.filter((i) => i.valor > 0);
}

function checarExclusoes(ops, ix, aviso, liberados = new Set()) {
  const ids = new Set(ops.map((o) => o.id));
  const grupos = new Map();
  const vistos = new Set();
  for (const o of ops) {
    for (const x of o.exclusoes || []) {
      if (ids.has(x)) {
        const par = [o.id, x].sort().join('|');
        if (vistos.has(par)) continue;
        vistos.add(par);
        const outro = ix.porId.get(x);
        aviso('ERRO', o.nome + ' e ' + (outro ? outro.nome : x) + ' não podem estar na mesma build.');
      }
    }
    if (o.grupoExclusivo && !liberados.has(o.grupoExclusivo)) {
      if (!grupos.has(o.grupoExclusivo)) grupos.set(o.grupoExclusivo, []);
      grupos.get(o.grupoExclusivo).push(o);
    }
  }
  for (const [g, os] of grupos) {
    if (os.length > 1) aviso('ERRO', os.map((o) => o.nome).join(' e ') + ' se excluem (grupo ' + g + '); só uma pode estar na build.');
  }
}
