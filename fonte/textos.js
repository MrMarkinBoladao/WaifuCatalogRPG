// Marcadores no texto das situações e missões: {contractor}, {alvo}, {mundo}…
// Lista completa em docs/situacoes.md#marcadores. Marcador desconhecido fica como está,
// e o validador avisa.
import { avaliarCondicao } from './condicoes.js';
import { NO_PERIODO } from './regras.js';

export const MARCADORES = [
  'contractor', 'mundo', 'condicao', 'dr', 'dia', 'lugar', 'periodo',
  'alvo', 'alvo.obra', 'alvo.tier',
  'membro', 'companion', 'companion.obra', 'companion2', 'companion2.obra', 'valor',
];

export function trocarMarcadores(texto, vars) {
  return String(texto == null ? '' : texto).replace(/\{([a-z]+2?(?:\.[a-z]+)?)\}/g, (inteiro, nome) => {
    const v = vars[nome];
    return v == null || v === '' ? inteiro : String(v);
  });
}

// Texto de situação: string ou lista de parágrafos. Um parágrafo pode ser condicional,
// { "quando": {…}, "texto": "…" }: só aparece se a condição valer (é assim que o texto lembra
// o que já aconteceu). Sem contexto, parágrafo condicional não aparece.
// Fala de personagem (cena no estilo visual novel): { "fala": "alvo" | "companion" | "contractor" |
// "<nome>", "texto": "..." }. Nas cenas (opcao `falas`), vira MARCA_DE_FALA + nome + MARCA_DE_FALA +
// texto, e a interface desenha o balão; fora delas, vira "Nome: “texto”".
export const MARCA_DE_FALA = '\u2063';

export function quemFala(fala, vars) {
  if (fala === 'alvo') return vars.alvo || '';
  if (fala === 'companion') return vars.companion || '';
  if (fala === 'companion2') return vars.companion2 || '';
  if (fala === 'contractor') return vars.contractor || '';
  return trocarMarcadores(fala, vars);
}

export function separarFala(p) {
  if (typeof p !== 'string' || !p.startsWith(MARCA_DE_FALA)) return null;
  const [, quem, texto] = p.split(MARCA_DE_FALA);
  return { quem, texto };
}

export function textoLegivel(p) {
  const f = separarFala(p);
  return f ? f.quem + ': “' + f.texto + '”' : p;
}

export function paragrafos(texto, vars, ctx = null, { falas = false } = {}) {
  const lista = Array.isArray(texto) ? texto : texto == null ? [] : [texto];
  const out = [];
  for (const p of lista) {
    if (p && typeof p === 'object') {
      if (p.quando && (!ctx || !avaliarCondicao(p.quando, ctx))) continue;
      if (!p.quando && !p.fala && !ctx) continue;
      const t = trocarMarcadores(p.texto, vars);
      if (p.fala) {
        const quem = quemFala(p.fala, vars);
        if (!quem || !t.trim()) continue;
        out.push(falas ? MARCA_DE_FALA + quem + MARCA_DE_FALA + t : quem + ': “' + t + '”');
      } else out.push(t);
    } else out.push(trocarMarcadores(p, vars));
  }
  return out.filter((p) => p.trim() !== '');
}

// Variáveis de texto a partir do contexto do jogo.
export function variaveisDoTexto(ctx, extra = {}) {
  const contractor = ctx.membros.find((m) => m.ehContractor);
  const comp = ctx.membros.filter((m) => !m.ehContractor && m.ativo);
  const companion = ctx.companion || (comp.length ? comp[ctx.jogo.dia % comp.length] : null);
  const v = {
    contractor: contractor ? contractor.nome : 'Contractor',
    mundo: ctx.local.mundo,
    condicao: ctx.local.condicao,
    dr: ctx.local.dr,
    dia: ctx.jogo.dia,
    companion: companion ? companion.nome : '',
    'companion.obra': companion ? companion.obra : '',
    companion2: ctx.companion2 ? ctx.companion2.nome : '',
    'companion2.obra': ctx.companion2 ? ctx.companion2.obra : '',
    lugar: ctx.lugar ? ctx.lugar.nome : '',
    periodo: ctx.periodo ? NO_PERIODO[ctx.periodo] : '',
  };
  if (ctx.alvo) {
    v.alvo = ctx.alvo.nome;
    v['alvo.obra'] = ctx.alvo.obra;
    v['alvo.tier'] = ctx.alvo.tier;
  }
  return Object.assign(v, extra);
}

// ---------------------------------------------------------------------------
// Expressões numéricas nos dados: "10 + dr*6", "alvo.tier * 3", "intensity*2".
// Só números, + - * / e parênteses, e as variáveis do contexto. Nada de eval.

export function calcularExpressao(expr, vars) {
  if (typeof expr === 'number') return expr;
  const s = String(expr);
  let i = 0;
  const espaco = () => {
    while (i < s.length && /\s/.test(s[i])) i++;
  };
  const fator = () => {
    espaco();
    if (s[i] === '(') {
      i++;
      const v = soma();
      espaco();
      if (s[i] !== ')') throw new Error('Expressão sem ")": ' + s);
      i++;
      return v;
    }
    if (s[i] === '-') {
      i++;
      return -fator();
    }
    const mn = /^[0-9]+(?:\.[0-9]+)?/.exec(s.slice(i));
    if (mn) {
      i += mn[0].length;
      return Number(mn[0]);
    }
    const mv = /^[a-z]+(?:\.[a-z]+)?/i.exec(s.slice(i));
    if (mv) {
      i += mv[0].length;
      if (!(mv[0] in vars)) throw new Error('Variável desconhecida na expressão: ' + mv[0]);
      return Number(vars[mv[0]]) || 0;
    }
    throw new Error('Expressão inválida: ' + s);
  };
  const produto = () => {
    let v = fator();
    for (;;) {
      espaco();
      if (s[i] === '*') { i++; v *= fator(); } else if (s[i] === '/') { i++; v /= fator(); } else return v;
    }
  };
  const soma = () => {
    let v = produto();
    for (;;) {
      espaco();
      if (s[i] === '+') { i++; v += produto(); } else if (s[i] === '-') { i++; v -= produto(); } else return v;
    }
  };
  const v = soma();
  espaco();
  if (i < s.length) throw new Error('Expressão inválida: ' + s);
  return v;
}

export const VARIAVEIS_DE_EXPRESSAO = ['dr', 'intensity', 'dia', 'tier', 'alvo.tier', 'nivel'];
