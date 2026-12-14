// Interpretador de ações em texto livre (docs/interpretador.md).
//
// O jogador escreve o que quer fazer ("vou me esconder e ouvir a conversa", "ir pro mercado",
// "atacar o maior") e este módulo devolve interpretações ordenadas por confiança. Ele NÃO executa
// nada: quem chama mostra o que vai acontecer e pede confirmação. Módulo puro: sem DOM, sem rede.
// O léxico (sinônimos, gírias, contrações, modelos de improviso) mora em dados/interpretador.json.
//
// PROVEDORES. O interpretador local (offline, por léxico) é o padrão e o ÚNICO que vem no jogo.
// Nenhum provedor remoto vem no jogo: este arquivo não tem código de rede nem chave de API, e não
// existe LLM conectada. A lista de provedores existe só para que um provedor futuro possa ser
// plugado com registrarProvedor({ id, nome, local, interpretar(texto, contexto) }). Um provedor que
// não seja o padrão só é consultado quando o jogador o liga explicitamente (opção `permitidos` de
// interpretarComProvedores); recebe só o texto e uma cópia do contexto simples (nunca a build); e o
// que ele devolve é conferido contra o contexto (conferirInterpretacao) antes de chegar à tela. Se
// ele falhar ou não entender, vale o resultado local.
import { TIPOS_DE_TESTE } from './regras.js';

// Ações que uma interpretação pode propor (quem executa é a interface).
export const ACOES_DO_INTERPRETADOR = ['explorar', 'ir', 'descansar', 'treinar', 'seguirHistoria', 'conversar', 'abrir', 'escolha', 'combate', 'improvisar', 'resumo', 'ajuda'];

// Telas que `abrir` aceita, com o nome que aparece na explicação.
export const TELAS_DO_INTERPRETADOR = {
  diario: 'o diário',
  mapa: 'o mapa',
  sequito: 'o séquito',
  missoes: 'as missões',
  inventario: 'o inventário',
  enciclopedia: 'a enciclopédia',
  configuracoes: 'as configurações',
  resumo: 'o resumo',
};

// Ações básicas do combate (fonte/combate.js) mais o automático (combateAutomatico em jogo.js).
const COMBATE_BASICO_DO_INTERPRETADOR = {
  atacar: { nome: 'Atacar', alvo: true },
  defender: { nome: 'Defender', alvo: false },
  fugir: { nome: 'Fugir', alvo: false, irreversivel: true },
  capturar: { nome: 'Capturar', alvo: true, irreversivel: true },
  conjunto: { nome: 'Ataque conjunto', alvo: true },
  automatico: { nome: 'Lutar no automático', alvo: false },
};

// Efeitos que um improviso pode ter (só no sucesso; a falha não tem efeito). Todos pequenos e
// nenhum irreversível. Quem executa o improviso aplica o efeito.
export const EFEITOS_DE_IMPROVISO = {
  xp: 'inteiro de 1 a 10: experiência para quem tentou (ou para os ativos).',
  creditos: '"dr", "dr/2" ou inteiro de 1 a 10: créditos, como o efeito `creditos` das situações.',
  curar: 'inteiro de 5 a 25: cura essa porcentagem da vida máxima de todos.',
  afinidadeLocal: 'inteiro de 1 a 3: boa vontade das pessoas do lugar (por exemplo, reputação com a facção do lugar; sem facção, nada).',
  relacao: '{ "quem": "companion", e uma de amizade, confianca ou respeito de 1 a 3 }: como o efeito `relacao` das situações, para quem tentou.',
  pista: 'true: uma linha no diário com a descoberta (o texto do sucesso); o jogo pode usá-la como dica do lugar.',
};

const CONTRACOES_DO_INTERPRETADOR = {
  pra: 'para',
  pro: 'para o',
  pros: 'para os',
  pras: 'para as',
  prum: 'para um',
  pruma: 'para uma',
  vc: 'voce',
  q: 'que',
  pq: 'porque',
  tb: 'tambem',
  tbm: 'tambem',
  n: 'nao',
  naum: 'nao',
  eh: 'e',
  ta: 'esta',
  to: 'estou',
  dps: 'depois',
  agr: 'agora',
  hj: 'hoje',
  bora: 'vamos',
  vamo: 'vamos',
};

const PLACEHOLDERS_DE_IMPROVISO = ['companion', 'contractor', 'lugar'];
const DIMENSOES_DE_IMPROVISO = ['amizade', 'confianca', 'respeito'];
const LIMIAR_DE_ENTENDIMENTO = 0.35;
const DISTANCIA_DE_AMBIGUIDADE = 0.08;
const MAXIMO_DE_OPCOES = 5;

// ---------------------------------------------------------------------------
// Normalização

// Minúsculas, sem acento, sem pontuação, contrações comuns expandidas ("pra" → "para").
export function normalizarTextoLivre(texto, contracoes = CONTRACOES_DO_INTERPRETADOR) {
  const s = String(texto == null ? '' : texto)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  if (!s) return '';
  const mapa = contracoes || {};
  return s
    .split(' ')
    .map((t) => (Object.prototype.hasOwnProperty.call(mapa, t) ? mapa[t] : t))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Distância de edição (com transposição), parando cedo acima do limite.
function distanciaLivre(a, b, limite = 2) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > limite) return limite + 1;
  const m = a.length;
  const n = b.length;
  let antes = null;
  let ant = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    let menor = i;
    for (let j = 1; j <= n; j++) {
      const custo = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(ant[j] + 1, cur[j - 1] + 1, ant[j - 1] + custo);
      if (antes && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, antes[j - 2] + 1);
      cur.push(v);
      if (v < menor) menor = v;
    }
    if (menor > limite) return limite + 1;
    antes = ant;
    ant = cur;
  }
  return ant[n];
}

// ---------------------------------------------------------------------------
// Léxico

// "palavra", "radical*", "expressão com espaço", qualquer uma com "^peso" no fim.
function entradaDoLexico(bruta, contracoes) {
  let s = String(bruta == null ? '' : bruta).trim();
  let peso = null;
  const m = s.match(/\^(\d+(?:\.\d+)?)$/);
  if (m) {
    peso = Number(m[1]);
    s = s.slice(0, m.index);
  }
  let prefixo = false;
  if (s.endsWith('*')) {
    prefixo = true;
    s = s.slice(0, -1);
  }
  const texto = normalizarTextoLivre(s, contracoes);
  if (!texto) return null;
  const partes = texto.split(' ');
  if (peso === null) peso = partes.length > 1 ? Math.min(1.75, 1 + 0.25 * (partes.length - 1)) : 1;
  return { bruta: String(bruta), texto, partes, prefixo: prefixo && partes.length === 1, peso };
}

const LEXICOS_COMPILADOS = new WeakMap();

function dadosDoInterpretadorEm(dados) {
  if (dados && dados.jogo && dados.jogo.interpretador) return dados.jogo.interpretador;
  if (dados && dados.interpretador && dados.interpretador.intencoes) return dados.interpretador;
  return dados;
}

function lexicoDoInterpretador(dados) {
  const d = dadosDoInterpretadorEm(dados);
  if (!d || typeof d !== 'object' || !d.intencoes) throw new Error('Faltam os dados do interpretador (dados/interpretador.json).');
  const pronto = LEXICOS_COMPILADOS.get(d);
  if (pronto) return pronto;
  const contracoes = { ...CONTRACOES_DO_INTERPRETADOR, ...(d.contracoes || {}) };
  const lista = (l) => (Array.isArray(l) ? l : []).map((x) => entradaDoLexico(x, contracoes)).filter(Boolean);
  const grupo = (o) => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, lista(v)]));
  const vazias = new Set();
  for (const v of d.vazias || []) for (const t of normalizarTextoLivre(v, contracoes).split(' ')) if (t) vazias.add(t);
  const lx = {
    dados: d,
    contracoes,
    vazias,
    intencoes: Object.entries(d.intencoes || {}).map(([id, v]) => ({ id, acao: v.acao, tela: v.tela || null, entradas: lista(v.palavras) })),
    verbosDeAbrir: lista(d.verbosDeAbrir),
    pedidos: lista(d.pedidos),
    assunto: (d.assunto || []).map((x) => normalizarTextoLivre(x, contracoes)).filter(Boolean),
    testes: grupo(d.testes),
    combate: grupo(d.combate),
    abordagens: grupo(d.abordagens),
    tempo: grupo(d.tempo),
    alvos: grupo(d.alvos),
    lugaresPorTag: grupo(d.lugaresPorTag),
    ordinais: Object.entries(d.ordinais || {}).map(([k, n]) => ({ entrada: entradaDoLexico(k, contracoes), n })).filter((x) => x.entrada),
    marcadoresDeOpcao: new Set((d.marcadoresDeOpcao || []).map((x) => normalizarTextoLivre(x, contracoes)).filter(Boolean)),
    improvisos: (d.improvisos || []).map((m) => ({ modelo: m, palavras: lista(m.palavras) })),
  };
  LEXICOS_COMPILADOS.set(d, lx);
  return lx;
}

// Quanto uma entrada do léxico casa com o texto analisado (0 se não casa).
function casarEntradaLivre(e, an) {
  if (e.partes.length > 1) {
    if ((' ' + an.normalizado + ' ').includes(' ' + e.texto + ' ')) {
      for (const p of e.partes) an.reconhecidos.add(p);
      return e.peso;
    }
    return 0;
  }
  const w = e.texto;
  if (e.prefixo) {
    const t = an.tokens.find((x) => x.startsWith(w));
    if (t) {
      an.reconhecidos.add(t);
      return e.peso;
    }
    return 0;
  }
  if (an.conjunto.has(w)) {
    an.reconhecidos.add(w);
    return e.peso;
  }
  if (w.length >= 6) {
    // Erro de digitação: troca ou inversão de letra; letra a mais ou a menos só em palavra longa.
    const t = an.tokens.find((x) => x.length >= 5 && x[0] === w[0] && (x.length === w.length || w.length >= 8) && distanciaLivre(x, w, 1) <= 1);
    if (t) {
      an.reconhecidos.add(t);
      return e.peso * 0.8;
    }
  }
  return 0;
}

function pontuarEntradasLivre(entradas, an, teto = 3) {
  let s = 0;
  for (const e of entradas) s += casarEntradaLivre(e, an);
  return Math.min(teto, s);
}

function pontuarGrupoLivre(grupo, an) {
  const out = {};
  for (const [k, entradas] of Object.entries(grupo)) out[k] = pontuarEntradasLivre(entradas, an);
  return out;
}

// ---------------------------------------------------------------------------
// Análise do texto

function analisarTextoLivre(texto, lx) {
  const normalizado = normalizarTextoLivre(texto, lx.contracoes);
  const tokens = normalizado ? normalizado.split(' ') : [];
  const an = { texto: String(texto == null ? '' : texto), normalizado, tokens, conjunto: new Set(tokens), reconhecidos: new Set() };
  an.significativos = tokens.filter((t) => t.length >= 2 && !lx.vazias.has(t));
  an.intencoes = {};
  for (const it of lx.intencoes) an.intencoes[it.id] = pontuarEntradasLivre(it.entradas, an);
  an.abrirVerbo = pontuarEntradasLivre(lx.verbosDeAbrir, an);
  an.pedido = pontuarEntradasLivre(lx.pedidos, an) > 0;
  an.testes = pontuarGrupoLivre(lx.testes, an);
  an.combate = pontuarGrupoLivre(lx.combate, an);
  an.abordagens = pontuarGrupoLivre(lx.abordagens, an);
  an.tagsCitadas = pontuarGrupoLivre(lx.lugaresPorTag, an);
  an.extremos = pontuarGrupoLivre(lx.alvos, an);
  const tempos = pontuarGrupoLivre(lx.tempo, an);
  an.tempo = Object.keys(lx.tempo).find((k) => tempos[k] > 0) || null;
  an.posicao = posicaoNoTextoLivre(an, lx);
  return an;
}

// "opção 2", "a segunda", "2", "o último": a posição citada, com quanto dá para confiar nela.
function posicaoNoTextoLivre(an, lx) {
  const t = an.tokens;
  for (let i = 0; i < t.length; i++) {
    let n = null;
    if (/^\d{1,2}$/.test(t[i])) n = Number(t[i]);
    else {
      for (const o of lx.ordinais) {
        const e = o.entrada;
        if (e.prefixo ? t[i].startsWith(e.texto) : t[i] === e.texto) {
          n = o.n;
          break;
        }
      }
    }
    if (n === null || n === 0) continue;
    const anterior = i > 0 ? t[i - 1] : '';
    return { n, marcado: lx.marcadoresDeOpcao.has(anterior), artigo: ['a', 'o'].includes(anterior), curto: t.length <= 3 };
  }
  return null;
}

// Tokens de um nome (pessoa, lugar, inimigo) que servem para comparar.
function tokensDeNomeLivre(nome, lx) {
  return normalizarTextoLivre(nome, {})
    .split(' ')
    .filter((t) => t.length >= 3 && !lx.vazias.has(t));
}

// Quanto um token de nome aparece no texto: igual, começo do nome, plural, erro pequeno.
function casarTokenDeNomeLivre(tn, an, lx) {
  let melhor = 0;
  for (const t of an.tokens) {
    if (t === tn) return 1;
    if (t.length < 3 || lx.vazias.has(t)) continue;
    if (tn.length >= 5 && t.length >= 5 && t.slice(0, 5) === tn.slice(0, 5)) melhor = Math.max(melhor, 0.9);
    if (an.reconhecidos.has(t)) continue;
    if (tn.startsWith(t) && t.length >= Math.max(3, tn.length * 0.4)) melhor = Math.max(melhor, 0.8);
    else if (t.startsWith(tn) && tn.length >= 4) melhor = Math.max(melhor, 0.85);
    else if (tn.length >= 4 && t.length >= 4 && distanciaLivre(t, tn, 2) <= (tn.length >= 7 ? 2 : 1)) melhor = Math.max(melhor, 0.75);
  }
  return melhor;
}

function pontuarNomeLivre(nomes, an, lx) {
  let melhor = 0;
  for (const nome of nomes) {
    const tn = tokensDeNomeLivre(nome, lx);
    if (!tn.length) continue;
    const notas = tn.map((t) => casarTokenDeNomeLivre(t, an, lx));
    const max = Math.max(...notas);
    const todos = notas.every((x) => x >= 0.75) && tn.length > 1;
    melhor = Math.max(melhor, max + (todos ? 0.2 : 0));
  }
  return melhor;
}

// Pessoas do séquito citadas no texto, por nome ou apelido parcial.
function acharPessoasLivre(an, contexto, lx) {
  const out = [];
  for (const p of contexto.sequito || []) {
    if (!p || !p.chave || !p.nome) continue;
    const nota = pontuarNomeLivre([p.nome, ...(Array.isArray(p.apelidos) ? p.apelidos : [])], an, lx);
    if (nota >= 0.7) out.push({ pessoa: p, nota });
  }
  return out.sort((a, b) => b.nota - a.nota);
}

function acharPessoasAquiLivre(an, contexto, lx) {
  const out = [];
  for (const nome of contexto.pessoasAqui || []) {
    if (typeof nome !== 'string' || !nome) continue;
    const nota = pontuarNomeLivre([nome], an, lx);
    if (nota >= 0.75) out.push({ nome, nota });
  }
  return out.sort((a, b) => b.nota - a.nota);
}

// Lugares citados: pelo nome (tolerante a acento, artigo e erro pequeno), pelo id ou por uma tag
// ("ir pro mercado" acha o lugar com a tag mercado).
function acharLugaresLivre(an, contexto, lx) {
  const brutos = [];
  const tokensDeLugar = new Set();
  for (const l of contexto.lugares || []) {
    if (!l || !l.id) continue;
    let melhor = { frac: 0, casados: [] };
    for (const fonte of [tokensDeNomeLivre(l.nome || '', lx), String(l.id).split('-').filter((t) => t.length >= 3 && !lx.vazias.has(t))]) {
      if (!fonte.length) continue;
      let soma = 0;
      const casados = [];
      for (const t of fonte) {
        const n = casarTokenDeNomeLivre(t, an, lx);
        soma += n;
        if (n > 0) casados.push(t);
      }
      const frac = soma / fonte.length;
      if (frac > melhor.frac) melhor = { frac, casados };
    }
    for (const t of melhor.casados) tokensDeLugar.add(t);
    let tag = 0;
    for (const tg of l.tags || []) tag = Math.max(tag, Math.min(1, an.tagsCitadas[tg] || 0));
    brutos.push({ lugar: l, frac: melhor.frac, casados: melhor.casados, tag });
  }
  const out = [];
  for (const b of brutos) {
    let nome = b.frac >= 0.99 ? 1 : b.frac > 0 ? 0.45 + 0.4 * b.frac : 0;
    // Palavra de outro lugar que este não explica ("campos de axel" não é só "Axel").
    if (nome > 0) nome -= 0.4 * [...tokensDeLugar].filter((t) => !b.casados.includes(t)).length;
    const porTag = b.tag * 0.6;
    const nota = Math.max(nome, porTag) + (nome > 0 && porTag > 0 ? 0.1 : 0);
    if (nota > 0.2) out.push({ lugar: b.lugar, nota, porTag: nome <= 0 });
  }
  out.sort((a, b) => b.nota - a.nota);
  return out.length ? out.filter((x) => x.nota >= out[0].nota * 0.7) : out;
}

function assuntoDoTextoLivre(texto, lx) {
  const palavras = String(texto == null ? '' : texto).split(/\s+/).filter(Boolean);
  const norm = palavras.map((p) => normalizarTextoLivre(p, {}));
  for (const con of lx.assunto) {
    const partes = con.split(' ');
    for (let i = 0; i + partes.length <= norm.length; i++) {
      if (norm.slice(i, i + partes.length).join(' ') !== con) continue;
      const resto = palavras
        .slice(i + partes.length)
        .join(' ')
        .replace(/[.!?…;:,]+$/u, '')
        .trim();
      if (resto) return resto;
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Opções

function confiancaLivre(nota) {
  return Math.round(Math.min(0.97, Math.max(0, 1 - Math.pow(0.5, Math.max(0, nota)))) * 100) / 100;
}

function opcaoLivre(acao, params, rotulo, explicacao, nota, extra = {}) {
  return { acao, params: params || {}, rotulo, explicacao, nota, irreversivel: !!extra.irreversivel, ...(extra.indisponivel ? { indisponivel: true } : {}) };
}

function nomeDoLugarLivre(contexto) {
  const l = (contexto.lugares || []).find((x) => x && x.id === contexto.lugarAtual);
  return l ? l.nome : 'aqui';
}

function percentualLivre(chance) {
  if (typeof chance !== 'number' || !isFinite(chance)) return null;
  return Math.round(chance <= 1 ? chance * 100 : chance);
}

function explicacaoDaEscolhaLivre(e) {
  let s = 'Escolha: “' + e.texto + '”';
  if (e.teste) {
    const nome = e.teste.nome || (TIPOS_DE_TESTE[e.teste.tipo] || {}).nome || e.teste.tipo;
    const pct = percentualLivre(e.teste.chance);
    s += ' — teste ' + nome + (pct === null ? '' : ', ' + pct + '% de chance');
  }
  return s + '.';
}

// Intenções que valem em qualquer tela: abrir uma tela, resumo, ajuda.
function opcoesGlobaisLivre(an, contexto, lx) {
  const out = [];
  const verbo = Math.min(1, an.abrirVerbo) * 0.5;
  for (const it of lx.intencoes) {
    const s = an.intencoes[it.id] || 0;
    if (!s) continue;
    if (it.acao === 'abrir' && TELAS_DO_INTERPRETADOR[it.tela]) {
      out.push(opcaoLivre('abrir', { tela: it.tela }, 'Abrir ' + TELAS_DO_INTERPRETADOR[it.tela], 'Abre ' + TELAS_DO_INTERPRETADOR[it.tela] + '.', s + verbo));
    } else if (it.acao === 'resumo') {
      out.push(opcaoLivre('resumo', {}, 'Resumo', 'Mostra o resumo da partida: créditos, séquito e onde o grupo está.', s + verbo));
    } else if (it.acao === 'ajuda') {
      out.push(opcaoLivre('ajuda', {}, 'Ajuda', 'Abre a ajuda com exemplos do que dá para escrever.', s));
    }
  }
  // Missão citada pelo título: abre as missões já nela.
  for (const m of contexto.missoes || []) {
    if (!m || !m.id || !m.titulo) continue;
    const tn = tokensDeNomeLivre(m.titulo, lx);
    if (!tn.length) continue;
    const frac = tn.reduce((s, t) => s + casarTokenDeNomeLivre(t, an, lx), 0) / tn.length;
    if (frac < 0.6) continue;
    const s = frac + (an.intencoes['abrir-missoes'] || 0) * 0.5 + verbo;
    out.push(opcaoLivre('abrir', { tela: 'missoes', missao: m.id }, 'Ver a missão', 'Abre as missões em “' + m.titulo + '”.', s));
  }
  return out;
}

// Base: intenções conhecidas; sem nenhuma, um improviso.
function opcoesDaBaseLivre(an, contexto, lx) {
  const out = [];
  const I = an.intencoes;
  const lugarAqui = nomeDoLugarLivre(contexto);
  const lugares = acharLugaresLivre(an, contexto, lx);
  const pessoas = acharPessoasLivre(an, contexto, lx);
  const pessoasAqui = acharPessoasAquiLivre(an, contexto, lx).filter((x) => !pessoas.some((p) => normalizarTextoLivre(p.pessoa.nome, {}) === normalizarTextoLivre(x.nome, {})));
  const tipos = Object.entries(an.testes)
    .filter(([, s]) => s > 0)
    .sort((a, b) => b[1] - a[1]);
  const conhecidas = [];

  // Explorar
  if (I.explorar > 0) {
    const aqui = lugares.some((x) => x.lugar.id === contexto.lugarAtual) ? 0.3 : 0;
    conhecidas.push(opcaoLivre('explorar', {}, 'Explorar', 'Explorar ' + lugarAqui + ': o grupo procura o que está acontecendo por perto (gasta um período).', I.explorar + aqui));
  }

  // Ir
  const destinos = lugares.filter((x) => x.lugar.id !== contexto.lugarAtual).slice(0, 3);
  for (const d of destinos) {
    let s;
    if (I.ir > 0) s = 0.8 + 1.4 * d.nota;
    else s = (d.porTag ? 0.6 : 1) * d.nota;
    conhecidas.push(opcaoLivre('ir', { lugar: d.lugar.id }, 'Ir para ' + d.lugar.nome, 'Ir para ' + d.lugar.nome + ' (a viagem gasta um período).', s));
  }

  // Descansar
  let sd = I.descansar || 0;
  if (sd > 0 && an.tempo) sd += 0.4;
  if (!sd && an.tempo === 'amanha') sd = 0.7;
  if (sd > 0) {
    const aviso = an.tempo && an.tempo !== 'amanha' ? ' (o descanso sempre vai até a manhã seguinte)' : '';
    conhecidas.push(opcaoLivre('descansar', an.tempo ? { ate: an.tempo } : {}, 'Descansar até amanhã', 'Descansar em ' + lugarAqui + ' até a manhã seguinte e recuperar a vida de todos' + aviso + '.', sd));
  }

  // Treinar
  if (I.treinar > 0) conhecidas.push(opcaoLivre('treinar', {}, 'Treinar', 'O grupo passa um período treinando e ganha experiência.', I.treinar));

  // Seguir a história
  if (I.seguirHistoria > 0) {
    if (contexto.podeSeguirHistoria === false) {
      conhecidas.push(opcaoLivre('seguirHistoria', {}, 'Seguir a história', 'A história não continua aqui agora; talvez em outro lugar ou outra hora.', I.seguirHistoria * 0.6, { indisponivel: true }));
    } else {
      conhecidas.push(opcaoLivre('seguirHistoria', {}, 'Seguir a história', 'Seguir a história: começa o próximo capítulo, se ele acontece aqui e agora.', I.seguirHistoria));
    }
  }

  // Conversar
  const verboConversa = (I.conversar || 0) * (an.pedido ? 0.3 : 1);
  const assunto = assuntoDoTextoLivre(an.texto, lx);
  const pedidoDeTeste = an.pedido && tipos.length > 0;
  if (pessoas.length && !pedidoDeTeste) {
    for (const p of pessoas.slice(0, 2)) {
      const s = verboConversa > 0 ? verboConversa + 1.2 * p.nota + (assunto ? 0.2 : 0) : 0.7 * p.nota;
      const params = { chave: p.pessoa.chave };
      if (assunto) params.assunto = assunto;
      conhecidas.push(opcaoLivre('conversar', params, 'Conversar com ' + p.pessoa.nome, 'Conversar com ' + p.pessoa.nome + (assunto ? ' sobre “' + assunto + '”' : '') + '.', s));
    }
  } else if (verboConversa > 0 && !pessoasAqui.length && (!tipos.length || verboConversa >= tipos[0][1])) {
    const ativas = (contexto.sequito || []).filter((p) => p && p.chave && p.ativo !== false).slice(0, 3);
    for (const p of ativas) {
      const params = { chave: p.chave };
      if (assunto) params.assunto = assunto;
      conhecidas.push(opcaoLivre('conversar', params, 'Conversar com ' + p.nome, 'Conversar com ' + p.nome + (assunto ? ' sobre “' + assunto + '”' : '') + '.', verboConversa * 0.6));
    }
  }

  out.push(...conhecidas);
  const melhorConhecida = conhecidas.reduce((m, o) => Math.max(m, o.indisponivel ? 0 : o.nota), 0);

  // Destino que é o próprio lugar: o grupo já está lá.
  const jaAqui = lugares.some((x) => x.lugar.id === contexto.lugarAtual);
  if (I.ir > 0 && !destinos.length && jaAqui && !I.explorar) {
    out.push(opcaoLivre('explorar', {}, 'Explorar', 'O grupo já está em ' + lugarAqui + '; explorar por aqui (gasta um período).', 0.6 + I.ir));
  }
  // Ir sem destino: abrir o mapa para escolher.
  if (I.ir > 0 && !destinos.length && !jaAqui && !melhorConhecida && !tipos.length) {
    out.push(opcaoLivre('abrir', { tela: 'mapa' }, 'Abrir o mapa', 'Para onde? Abre o mapa para escolher o destino.', 0.9));
  }

  // Improviso: tentativa livre com o tipo de teste mais provável.
  const quem = pessoas.find((p) => p.pessoa.ativo !== false);
  const alguem = pessoasAqui[0] || null;
  if (!tipos.length && alguem && verboConversa > 0) tipos.push(['social', verboConversa]);
  if (tipos.length) {
    const topo = tipos[0][1];
    for (const [tipo, s] of tipos.slice(0, 2)) {
      if (s < topo * 0.6) break;
      let nota = 0.9 * s + (quem ? 0.2 : 0) + (alguem && tipo === 'social' ? 0.4 : 0);
      if (melhorConhecida >= s) nota *= 0.6;
      const m = escolherImprovisoLivre(lx, tipo, contexto, an);
      if (!m) continue;
      out.push(opcaoDeImprovisoLivre(m, tipo, quem && tipo !== 'social' && tipo !== 'administrativo' ? quem.pessoa : null, alguem && tipo === 'social' ? alguem.nome : null, an, contexto, nota));
    }
  }
  return out;
}

function escolherImprovisoLivre(lx, tipo, contexto, an) {
  const lugar = (contexto.lugares || []).find((x) => x && x.id === contexto.lugarAtual);
  const tags = (lugar && lugar.tags) || [];
  let melhor = null;
  for (const { modelo, palavras } of lx.improvisos) {
    if (modelo.tipo !== tipo) continue;
    const proprias = Array.isArray(modelo.tags) ? modelo.tags : [];
    const casa = proprias.some((t) => tags.includes(t));
    if (proprias.length && !casa) continue;
    const s = (casa ? 1 : 0.3) + Math.min(1.2, pontuarEntradasLivre(palavras, an, 3) * 0.4);
    if (!melhor || s > melhor.s) melhor = { modelo, s };
  }
  return melhor && melhor.modelo;
}

function preencherImprovisoLivre(texto, quem, contexto) {
  const vars = { companion: quem ? quem.nome : 'alguém do grupo', contractor: contexto.contractor || 'você', lugar: nomeDoLugarLivre(contexto) };
  return String(texto).replace(/\{(\w+)\}/g, (m, k) => (vars[k] === undefined ? m : vars[k]));
}

function opcaoDeImprovisoLivre(modelo, tipo, quem, pessoa, an, contexto, nota) {
  const nomeTipo = (TIPOS_DE_TESTE[tipo] || {}).nome || tipo;
  const params = { tipo, modelo: modelo.id };
  if (quem) params.companion = quem.chave;
  if (pessoa) params.pessoa = pessoa;
  const ab = Object.entries(an.abordagens)
    .filter(([, s]) => s > 0)
    .sort((a, b) => b[1] - a[1])[0];
  if (tipo === 'social' && ab) params.abordagem = ab[0];
  const tentativa = preencherImprovisoLivre(modelo.texto, quem, contexto).replace(/[.]$/, '');
  const quemTenta = TIPOS_DE_TESTE[tipo] && TIPOS_DE_TESTE[tipo].quem === 'contractor' ? 'você tenta' : quem ? quem.nome + ' tenta' : 'tenta quem for melhor nisso';
  return opcaoLivre('improvisar', params, modelo.nome + ' (' + nomeTipo + ')', 'Tentativa livre: ' + tentativa + ' — teste ' + nomeTipo + ', ' + quemTenta + '.', nota);
}

// Conceitos (classes de sinônimos) presentes num texto, para comparar com as escolhas da cena.
function conceitosLivre(an) {
  const c = {};
  for (const [k, s] of Object.entries(an.testes)) if (s > 0) c['t:' + k] = s;
  for (const [k, s] of Object.entries(an.combate)) if (s > 0 && k !== 'habilidade') c['c:' + k] = s;
  // Partir para o ataque é, numa cena, o mesmo conceito que um teste de combate.
  if (c['c:atacar']) c['t:combate'] = Math.max(c['t:combate'] || 0, c['c:atacar']);
  for (const [k, s] of Object.entries(an.abordagens)) if (s > 0) c['a:' + k] = s;
  for (const k of ['explorar', 'ir', 'descansar', 'conversar', 'treinar']) if (an.intencoes[k] > 0) c['i:' + k] = an.intencoes[k];
  return c;
}

function casarPalavrasLivre(tu, te) {
  let melhor = 0;
  for (const t of te) {
    if (t === tu) return 1;
    if (tu.length >= 5 && t.length >= 5 && tu.slice(0, 5) === t.slice(0, 5)) melhor = Math.max(melhor, 0.8);
    else if (Math.min(tu.length, t.length) >= 4 && (t.startsWith(tu) || tu.startsWith(t))) melhor = Math.max(melhor, 0.7);
    else if (tu.length >= 5 && t.length >= 5 && distanciaLivre(tu, t, 1) <= 1) melhor = Math.max(melhor, 0.7);
  }
  return melhor;
}

// Cena: compara a intenção com cada escolha que existe. Nunca inventa escolha.
function opcoesDaCenaLivre(an, contexto, lx) {
  const escolhas = (contexto.escolhas || []).filter((e) => e && Number.isInteger(e.indice) && typeof e.texto === 'string');
  const pessoas = acharPessoasLivre(an, contexto, lx);
  const meus = conceitosLivre(an);
  const sigUsuario = an.significativos.filter((t) => t.length >= 3);
  const notas = escolhas.map((e, pos) => {
    const ae = analisarTextoLivre(e.texto, lx);
    const sigEscolha = ae.significativos.filter((t) => t.length >= 3);
    let palavras = 0;
    for (const t of sigUsuario) palavras += casarPalavrasLivre(t, sigEscolha);
    palavras = Math.min(2.5, palavras);
    let conceitos = 0;
    const deles = conceitosLivre(ae);
    for (const [k, s] of Object.entries(deles)) if (meus[k]) conceitos += Math.min(1.5, meus[k], s);
    if (e.teste && e.teste.tipo) conceitos += Math.min(1.2, an.testes[e.teste.tipo] || 0);
    conceitos = Math.min(3, conceitos);
    let extra = 0;
    if (e.teste && e.teste.nome) {
      const nomeTeste = normalizarTextoLivre(e.teste.nome, {});
      for (const [ab, s] of Object.entries(an.abordagens)) if (s > 0 && nomeTeste.includes(ab)) extra += 1;
    }
    for (const p of pessoas) {
      const tn = tokensDeNomeLivre(p.pessoa.nome, lx);
      if (tn.some((t) => ae.conjunto.has(t))) extra += 1 * p.nota;
      const membro = e.teste && e.teste.membro ? (typeof e.teste.membro === 'string' ? e.teste.membro : e.teste.membro.nome) : null;
      if (membro && normalizarTextoLivre(membro, {}) === normalizarTextoLivre(p.pessoa.nome, {})) extra += 0.4;
    }
    // Negação: "não pagar" não é "pagar".
    const negaUsuario = an.conjunto.has('nao');
    const negaEscolha = ae.conjunto.has('nao');
    if (negaUsuario && negaEscolha) extra += 0.8;
    else if (negaUsuario !== negaEscolha) extra -= 0.5;
    const ps = an.posicao;
    if (ps && (ps.marcado || ps.curto)) {
      const alvo = ps.n === -1 ? escolhas.length - 1 : ps.n - 1;
      if (alvo === pos) extra += 3;
    }
    return { e, nota: palavras * 0.8 + conceitos + extra };
  });
  const out = notas.map(({ e, nota }) => opcaoLivre('escolha', { indice: e.indice }, e.texto, explicacaoDaEscolhaLivre(e), nota, { irreversivel: true }));
  return out;
}

// Combate: ação e alvo.
function alvoDoCombateLivre(an, contexto, lx) {
  const todos = (contexto.alvosDeCombate || []).filter((a) => a && Number.isInteger(a.indice) && a.nome);
  const vivos = todos.filter((a) => !(typeof a.pv === 'number' && a.pv <= 0));
  if (!vivos.length) return null;
  let melhor = null;
  for (const a of vivos) {
    const nomeN = normalizarTextoLivre(a.nome, {});
    let nota = (' ' + an.normalizado + ' ').includes(' ' + nomeN + ' ') ? 2 : pontuarNomeLivre([a.nome], an, lx);
    if (nota >= 0.75 && (!melhor || nota > melhor.nota)) melhor = { alvo: a, nota, motivo: 'nome' };
  }
  if (melhor) return melhor;
  const comPv = vivos.filter((a) => typeof a.pv === 'number');
  if (an.extremos.maior > 0 && comPv.length) return { alvo: comPv.reduce((m, a) => (a.pv > m.pv ? a : m)), nota: 1, motivo: 'maior' };
  if (an.extremos.menor > 0 && comPv.length) return { alvo: comPv.reduce((m, a) => (a.pv < m.pv ? a : m)), nota: 1, motivo: 'menor' };
  if (an.posicao) {
    const a = an.posicao.n === -1 ? todos[todos.length - 1] : todos[an.posicao.n - 1];
    if (a && vivos.includes(a)) return { alvo: a, nota: 0.8, motivo: 'posicao' };
  }
  if (vivos.length === 1) return { alvo: vivos[0], nota: 0, motivo: 'unico' };
  return null;
}

function opcoesDoCombateLivre(an, contexto, lx) {
  const out = [];
  const lista = Array.isArray(contexto.acoesDeCombate)
    ? contexto.acoesDeCombate.filter((a) => a && a.id)
    : ['atacar', 'defender', 'fugir'].map((id) => ({ id, nome: COMBATE_BASICO_DO_INTERPRETADOR[id].nome }));
  const alvo = alvoDoCombateLivre(an, contexto, lx);
  const comAlvo = (params, rotulo) => {
    if (!alvo) return rotulo;
    params.alvo = alvo.alvo.indice;
    return rotulo + ' ' + alvo.alvo.nome;
  };
  const bonusDoAlvo = alvo && alvo.motivo !== 'unico' ? 0.4 : 0;
  // Habilidades pelo nome
  let nomeDeHabilidade = 0;
  const habilidades = lista.filter((a) => !COMBATE_BASICO_DO_INTERPRETADOR[a.id]);
  const notasDeHabilidade = habilidades.map((a) => {
    const nota = pontuarNomeLivre([a.nome || a.id, String(a.id).replace(/-/g, ' ')], an, lx);
    return { a, nota: nota >= 0.75 ? nota : 0 };
  });
  for (const { a, nota } of notasDeHabilidade) {
    let s = 0;
    if (nota > 0) {
      s = 1.5 * nota + (an.combate.habilidade > 0 ? 0.5 : 0);
      nomeDeHabilidade = Math.max(nomeDeHabilidade, s);
    } else if (an.combate.habilidade > 0) s = 0.6 * an.combate.habilidade;
    if (s <= 0) continue;
    const params = { acao: a.id };
    const rotulo = comAlvo(params, a.nome || a.id);
    out.push(opcaoLivre('combate', params, rotulo, 'Combate: usar ' + (a.nome || a.id) + (alvo ? ' em ' + alvo.alvo.nome : '') + '.', s + bonusDoAlvo));
  }
  for (const a of lista) {
    const b = COMBATE_BASICO_DO_INTERPRETADOR[a.id];
    if (!b) continue;
    let s = an.combate[a.id] || 0;
    if (a.id === 'atacar' && nomeDeHabilidade > 0) s *= 0.5;
    if (a.id === 'atacar' && !s && alvo && alvo.motivo !== 'unico' && !Object.values(an.combate).some((x) => x > 0)) s = 0.5;
    if (!s) continue;
    const params = { acao: a.id };
    const rotulo = b.alvo ? comAlvo(params, a.nome || b.nome) : a.nome || b.nome;
    const explicacao = 'Combate: ' + (a.nome || b.nome).toLowerCase() + (b.alvo && alvo ? ' — alvo: ' + alvo.alvo.nome : '') + '.';
    out.push(opcaoLivre('combate', params, rotulo, explicacao, s + (b.alvo ? bonusDoAlvo : 0), { irreversivel: b.irreversivel }));
  }
  if (an.combate.automatico > 0) {
    out.push(opcaoLivre('combate', { acao: 'automatico' }, 'Lutar no automático', 'Combate: o grupo luta sozinho até o fim da luta.', an.combate.automatico));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Resultado

function chaveDaOpcaoLivre(o) {
  return o.acao + '|' + JSON.stringify(o.params || {});
}

function fecharResultadoLivre(base, candidatas, { naoEntendeu = false } = {}) {
  const vistas = new Set();
  const ordenadas = candidatas
    .map((o, i) => ({ o, i }))
    .filter(({ o }) => o.nota > 0 || naoEntendeu)
    .sort((a, b) => b.o.nota - a.o.nota || a.i - b.i)
    .map(({ o }) => o)
    .filter((o) => {
      const k = chaveDaOpcaoLivre(o);
      if (vistas.has(k)) return false;
      vistas.add(k);
      return true;
    });
  let opcoes = ordenadas.slice(0, MAXIMO_DE_OPCOES).map((o) => {
    const { nota, ...resto } = o;
    return { ...resto, confianca: confiancaLivre(nota) };
  });
  const entendido = !naoEntendeu && opcoes.length > 0 && opcoes[0].confianca >= LIMIAR_DE_ENTENDIMENTO && !opcoes[0].indisponivel;
  return { ...base, opcoes, ambiguo: ambiguidadeLivre(opcoes, entendido), entendido };
}

function ambiguidadeLivre(opcoes, entendido) {
  return !!(entendido && opcoes.length >= 2 && opcoes[1].confianca >= opcoes[0].confianca - DISTANCIA_DE_AMBIGUIDADE);
}

// interpretarTexto(texto, contexto, dadosDoInterpretador) → { texto, normalizado, opcoes, ambiguo, entendido }
// contexto: { tela: 'base'|'cena'|'combate', lugarAtual, lugares: [{ id, nome, tags }],
//   sequito: [{ chave, nome, ativo, tags, apelidos? }], pessoasAqui: [nome],
//   escolhas: [{ indice, texto, teste?: { tipo, nome, chance } }], acoesDeCombate: [{ id, nome }],
//   alvosDeCombate: [{ indice, nome, pv }], podeSeguirHistoria, missoes: [{ id, titulo }], contractor? }
// dadosDoInterpretador: o JSON de dados/interpretador.json (ou o objeto de dados inteiro, com jogo.interpretador).
export function interpretarTexto(texto, contexto, dadosDoInterpretador) {
  const lx = lexicoDoInterpretador(dadosDoInterpretador);
  const ctx = contexto && typeof contexto === 'object' ? contexto : {};
  const an = analisarTextoLivre(texto, lx);
  const base = { texto: an.texto, normalizado: an.normalizado };
  if (!an.tokens.length) return { ...base, opcoes: [], ambiguo: false, entendido: false };
  const tela = ctx.tela === 'cena' || ctx.tela === 'combate' ? ctx.tela : 'base';
  const globais = opcoesGlobaisLivre(an, ctx, lx);
  // Na cena e no combate, uma palavra de tela sem verbo ("não é problema do séquito") pesa menos.
  if (tela !== 'base' && !an.abrirVerbo) for (const o of globais) if (o.acao === 'abrir') o.nota *= 0.7;
  let resultado;
  if (tela === 'cena') {
    const daCena = opcoesDaCenaLivre(an, ctx, lx);
    const melhor = daCena.reduce((m, o) => Math.max(m, o.nota), 0);
    const melhorGlobal = globais.reduce((m, o) => Math.max(m, o.nota), 0);
    if (melhor < 0.7 && melhorGlobal < 0.7) {
      // Não entendeu: sugere as escolhas mais parecidas, sem inventar nenhuma.
      const sugestoes = daCena
        .map((o, i) => ({ o, i }))
        .sort((a, b) => b.o.nota - a.o.nota || a.i - b.i)
        .slice(0, 3)
        .map(({ o }) => ({ ...o, explicacao: 'Não entendi bem. Parecida: ' + o.explicacao.replace(/^Escolha: /, ''), nota: Math.min(0.4, o.nota * 0.4) }));
      resultado = fecharResultadoLivre(base, sugestoes.concat(globais), { naoEntendeu: true });
    } else resultado = fecharResultadoLivre(base, globais.concat(daCena.filter((o) => o.nota >= Math.max(0.5, melhor * 0.4))));
  } else if (tela === 'combate') {
    resultado = fecharResultadoLivre(base, globais.concat(opcoesDoCombateLivre(an, ctx, lx)));
  } else {
    resultado = fecharResultadoLivre(base, globais.concat(opcoesDaBaseLivre(an, ctx, lx)));
  }
  if (!resultado.entendido && !resultado.opcoes.some((o) => o.acao === 'ajuda')) {
    resultado.opcoes.push({ acao: 'ajuda', params: {}, rotulo: 'Ajuda', explicacao: 'Não entendi. A ajuda mostra exemplos do que dá para escrever.', confianca: 0.1, irreversivel: false });
    resultado.opcoes.sort((a, b) => b.confianca - a.confianca);
  }
  return resultado;
}

// ---------------------------------------------------------------------------
// Conferência: tira de um resultado (de qualquer provedor) o que não existe no contexto.

export function conferirInterpretacao(resultado, contexto, dadosDoInterpretador) {
  const ctx = contexto && typeof contexto === 'object' ? contexto : {};
  const d = dadosDoInterpretadorEm(dadosDoInterpretador) || {};
  const modelos = new Map((d.improvisos || []).map((m) => [m.id, m]));
  const tela = ctx.tela === 'cena' || ctx.tela === 'combate' ? ctx.tela : 'base';
  const escolhas = new Set((ctx.escolhas || []).map((e) => e && e.indice));
  const lugares = new Set((ctx.lugares || []).map((l) => l && l.id));
  const sequito = new Set((ctx.sequito || []).map((p) => p && p.chave));
  const pessoasAqui = new Set(ctx.pessoasAqui || []);
  const acoes = new Set(Array.isArray(ctx.acoesDeCombate) ? ctx.acoesDeCombate.map((a) => a && a.id) : ['atacar', 'defender', 'fugir']);
  const alvos = new Set((ctx.alvosDeCombate || []).map((a) => a && a.indice));
  const missoes = new Set((ctx.missoes || []).map((m) => m && m.id));
  const valida = (o) => {
    if (!o || typeof o !== 'object' || !ACOES_DO_INTERPRETADOR.includes(o.acao)) return false;
    const p = o.params && typeof o.params === 'object' ? o.params : {};
    const naBase = tela === 'base';
    switch (o.acao) {
      case 'ir':
        return naBase && lugares.has(p.lugar) && p.lugar !== ctx.lugarAtual;
      case 'conversar':
        return naBase && sequito.has(p.chave);
      case 'abrir':
        return Object.prototype.hasOwnProperty.call(TELAS_DO_INTERPRETADOR, p.tela) && (p.missao === undefined || missoes.has(p.missao));
      case 'escolha':
        return tela === 'cena' && escolhas.has(p.indice);
      case 'combate':
        return tela === 'combate' && (p.acao === 'automatico' || acoes.has(p.acao)) && (p.alvo === undefined || alvos.has(p.alvo));
      case 'improvisar': {
        const m = modelos.get(p.modelo);
        return naBase && !!TIPOS_DE_TESTE[p.tipo] && !!m && m.tipo === p.tipo && (p.companion === undefined || sequito.has(p.companion)) && (p.pessoa === undefined || pessoasAqui.has(p.pessoa));
      }
      case 'explorar':
      case 'descansar':
      case 'treinar':
      case 'seguirHistoria':
        return naBase;
      default:
        return true;
    }
  };
  const texto = (x, max) => String(x == null ? '' : x).slice(0, max);
  const opcoes = (resultado && Array.isArray(resultado.opcoes) ? resultado.opcoes : [])
    .filter(valida)
    .map((o) => ({
      acao: o.acao,
      params: JSON.parse(JSON.stringify(o.params || {})),
      rotulo: texto(o.rotulo || o.acao, 120),
      explicacao: texto(o.explicacao, 300),
      confianca: Math.round(Math.min(1, Math.max(0, Number(o.confianca) || 0)) * 100) / 100,
      irreversivel: !!o.irreversivel || o.acao === 'escolha' || (o.acao === 'combate' && !!(COMBATE_BASICO_DO_INTERPRETADOR[o.params.acao] || {}).irreversivel),
      ...(o.indisponivel ? { indisponivel: true } : {}),
    }))
    .sort((a, b) => b.confianca - a.confianca)
    .slice(0, MAXIMO_DE_OPCOES);
  const entendido = !!(resultado && resultado.entendido) && opcoes.length > 0;
  return {
    texto: texto(resultado && resultado.texto, 1000),
    normalizado: texto(resultado && resultado.normalizado, 1000),
    opcoes,
    ambiguo: ambiguidadeLivre(opcoes, entendido),
    entendido,
  };
}

// ---------------------------------------------------------------------------
// Provedores (veja o topo do arquivo: nenhum provedor remoto vem no jogo).

export const PROVEDOR_LOCAL_DE_INTERPRETACAO = Object.freeze({
  id: 'local',
  nome: 'Interpretador local (offline)',
  local: true,
  interpretar: (texto, contexto, dados) => interpretarTexto(texto, contexto, dados),
});

export const provedoresDeInterpretacao = [PROVEDOR_LOCAL_DE_INTERPRETACAO];

// registrarProvedor({ id, nome, local, interpretar(texto, contexto) }) → o provedor registrado.
// `interpretar` devolve (ou promete) { opcoes, entendido } no mesmo formato de interpretarTexto.
export function registrarProvedor(provedor) {
  if (!provedor || typeof provedor !== 'object') throw new Error('Provedor inválido.');
  const { id, nome, interpretar } = provedor;
  if (typeof id !== 'string' || !/^[a-z0-9-]+$/.test(id)) throw new Error('O provedor precisa de um id (minúsculas, números e hífen).');
  if (typeof interpretar !== 'function') throw new Error('O provedor ' + id + ' precisa de interpretar(texto, contexto).');
  if (provedoresDeInterpretacao.some((p) => p.id === id)) throw new Error('Já existe um provedor ' + id + '.');
  const p = Object.freeze({ id, nome: String(nome || id), local: provedor.local === true, interpretar });
  provedoresDeInterpretacao.push(p);
  return p;
}

export function removerProvedor(id) {
  if (id === PROVEDOR_LOCAL_DE_INTERPRETACAO.id) throw new Error('O interpretador local não sai da lista.');
  const i = provedoresDeInterpretacao.findIndex((p) => p.id === id);
  if (i < 0) return false;
  provedoresDeInterpretacao.splice(i, 1);
  return true;
}

// Cópia só com os campos documentados do contexto: é tudo o que um provedor recebe.
function contextoParaProvedorLivre(contexto) {
  const c = contexto && typeof contexto === 'object' ? contexto : {};
  const campos = ['tela', 'lugarAtual', 'lugares', 'sequito', 'pessoasAqui', 'escolhas', 'acoesDeCombate', 'alvosDeCombate', 'podeSeguirHistoria', 'missoes'];
  const out = {};
  for (const k of campos) if (c[k] !== undefined) out[k] = JSON.parse(JSON.stringify(c[k]));
  return out;
}

// interpretarComProvedores(texto, contexto, dados, { permitidos: [ids] }) → Promise do resultado,
// com `provedor` (o id de quem respondeu). Só consulta provedores cujo id o jogador ligou em
// `permitidos`; sem isso (o padrão), é o interpretador local.
export async function interpretarComProvedores(texto, contexto, dados, { permitidos = [] } = {}) {
  const local = interpretarTexto(texto, contexto, dados);
  const ligados = new Set(Array.isArray(permitidos) ? permitidos : []);
  for (const p of provedoresDeInterpretacao.slice()) {
    if (p.id === PROVEDOR_LOCAL_DE_INTERPRETACAO.id || !ligados.has(p.id)) continue;
    try {
      const bruto = await p.interpretar(String(texto == null ? '' : texto), contextoParaProvedorLivre(contexto));
      const r = conferirInterpretacao(bruto, contexto, dados);
      if (r.entendido && r.opcoes.length) return { ...r, texto: local.texto, normalizado: local.normalizado, provedor: p.id };
    } catch (e) {
      // O provedor falhou: vale o resultado local.
    }
  }
  return { ...local, provedor: PROVEDOR_LOCAL_DE_INTERPRETACAO.id };
}

// ---------------------------------------------------------------------------
// Validação de dados/interpretador.json (usada pelos testes).

function conferirEfeitoDeImproviso(ef) {
  if (!ef || typeof ef !== 'object' || Array.isArray(ef)) return 'efeito precisa ser um objeto';
  const chaves = Object.keys(ef);
  if (chaves.length !== 1) return 'efeito precisa ter uma chave só';
  const [k] = chaves;
  const v = ef[k];
  const inteiro = (min, max) => Number.isInteger(v) && v >= min && v <= max;
  switch (k) {
    case 'xp':
      return inteiro(1, 10) ? null : 'xp: inteiro de 1 a 10';
    case 'creditos':
      return v === 'dr' || v === 'dr/2' || inteiro(1, 10) ? null : 'creditos: "dr", "dr/2" ou inteiro de 1 a 10';
    case 'curar':
      return inteiro(5, 25) ? null : 'curar: inteiro de 5 a 25';
    case 'afinidadeLocal':
      return inteiro(1, 3) ? null : 'afinidadeLocal: inteiro de 1 a 3';
    case 'pista':
      return v === true ? null : 'pista: true';
    case 'relacao': {
      if (!v || typeof v !== 'object' || v.quem !== 'companion') return 'relacao: { quem: "companion", ... }';
      const dims = Object.keys(v).filter((x) => x !== 'quem');
      if (dims.length !== 1 || !DIMENSOES_DE_IMPROVISO.includes(dims[0]) || !Number.isInteger(v[dims[0]]) || v[dims[0]] < 1 || v[dims[0]] > 3) return 'relacao: uma de amizade, confianca, respeito, de 1 a 3';
      return null;
    }
    default:
      return 'efeito desconhecido: ' + k;
  }
}

export function validarDadosDoInterpretador(dados, { tagsDeLugar = null, abordagens = null } = {}) {
  const erros = [];
  const d = dadosDoInterpretadorEm(dados);
  if (!d || typeof d !== 'object') return ['Faltam os dados do interpretador.'];
  const contracoes = { ...CONTRACOES_DO_INTERPRETADOR, ...(d.contracoes || {}) };
  const conferirLista = (onde, l) => {
    if (!Array.isArray(l) || !l.length) return erros.push(onde + ': precisa de uma lista não vazia.');
    for (const x of l) {
      if (typeof x !== 'string') {
        erros.push(onde + ': entrada que não é texto.');
        continue;
      }
      const e = entradaDoLexico(x, contracoes);
      if (!e) erros.push(onde + ': entrada vazia depois de normalizar: "' + x + '".');
      else if (!(e.peso > 0)) erros.push(onde + ': peso inválido em "' + x + '".');
      else if (e.prefixo && e.texto.length < 3) erros.push(onde + ': radical curto demais: "' + x + '".');
    }
  };
  // Intenções
  const precisa = ['explorar', 'ir', 'descansar', 'treinar', 'seguirHistoria', 'conversar', 'ajuda', 'resumo'];
  const intencoes = d.intencoes || {};
  for (const id of precisa) if (!intencoes[id]) erros.push('Falta a intenção ' + id + '.');
  const telas = new Set();
  for (const [id, it] of Object.entries(intencoes)) {
    if (!ACOES_DO_INTERPRETADOR.includes(it.acao)) erros.push('Intenção ' + id + ': ação desconhecida ' + it.acao + '.');
    if (it.acao === 'abrir') {
      if (!Object.prototype.hasOwnProperty.call(TELAS_DO_INTERPRETADOR, it.tela)) erros.push('Intenção ' + id + ': tela desconhecida ' + it.tela + '.');
      else telas.add(it.tela);
    }
    conferirLista('intencoes.' + id, it.palavras);
  }
  for (const t of ['diario', 'mapa', 'sequito', 'missoes', 'inventario', 'enciclopedia', 'configuracoes']) if (!telas.has(t)) erros.push('Falta a intenção de abrir a tela ' + t + '.');
  for (const k of ['verbosDeAbrir', 'pedidos', 'assunto', 'vazias', 'marcadoresDeOpcao']) conferirLista(k, d[k]);
  // Grupos
  const grupo = (nome, chaves, { exatas = true, validas = null } = {}) => {
    const g = d[nome];
    if (!g || typeof g !== 'object') return erros.push('Falta ' + nome + '.');
    for (const k of chaves) if (exatas && !g[k]) erros.push(nome + ': falta ' + k + '.');
    for (const [k, l] of Object.entries(g)) {
      if (validas && !validas.includes(k)) erros.push(nome + ': chave desconhecida ' + k + '.');
      conferirLista(nome + '.' + k, l);
    }
  };
  const tipos = Object.keys(TIPOS_DE_TESTE);
  grupo('testes', tipos, { validas: tipos });
  grupo('combate', Object.keys(COMBATE_BASICO_DO_INTERPRETADOR).concat('habilidade'), { validas: Object.keys(COMBATE_BASICO_DO_INTERPRETADOR).concat('habilidade') });
  const abs = abordagens || ['charme', 'logica', 'pressao', 'troca'];
  grupo('abordagens', abs, { validas: abs });
  grupo('tempo', ['amanha', 'manha', 'tarde', 'noite'], { validas: ['amanha', 'manha', 'tarde', 'noite'] });
  grupo('alvos', ['maior', 'menor'], { validas: ['maior', 'menor'] });
  grupo('lugaresPorTag', [], { exatas: false, validas: tagsDeLugar });
  for (const [k, n] of Object.entries(d.ordinais || {})) {
    if (!Number.isInteger(n) || n === 0) erros.push('ordinais.' + k + ': precisa ser um inteiro (−1 é o último).');
  }
  if (!d.contracoes || typeof d.contracoes !== 'object') erros.push('Falta contracoes.');
  // Improvisos
  const ids = new Set();
  const genericos = new Set();
  for (const m of d.improvisos || []) {
    const onde = 'Improviso ' + (m && m.id);
    if (!m || typeof m.id !== 'string' || !/^[a-z0-9-]+$/.test(m.id)) {
      erros.push('Improviso sem id válido.');
      continue;
    }
    if (ids.has(m.id)) erros.push(onde + ': id repetido.');
    ids.add(m.id);
    if (!TIPOS_DE_TESTE[m.tipo]) erros.push(onde + ': tipo de teste desconhecido ' + m.tipo + '.');
    if (!Array.isArray(m.tags)) erros.push(onde + ': tags precisa ser uma lista (vazia = qualquer lugar).');
    else {
      if (!m.tags.length) genericos.add(m.tipo);
      if (tagsDeLugar) for (const t of m.tags) if (!tagsDeLugar.includes(t)) erros.push(onde + ': tag de lugar desconhecida ' + t + '.');
    }
    for (const k of ['nome', 'texto', 'sucesso', 'falha']) {
      if (typeof m[k] !== 'string' || !m[k].trim()) erros.push(onde + ': falta ' + k + '.');
      else for (const x of m[k].matchAll(/\{([^}]*)\}/g)) if (!PLACEHOLDERS_DE_IMPROVISO.includes(x[1])) erros.push(onde + ': marcador desconhecido {' + x[1] + '} em ' + k + '.');
    }
    if (m.palavras !== undefined) conferirLista(onde + '.palavras', m.palavras);
    const tier = TIPOS_DE_TESTE[m.tipo] && TIPOS_DE_TESTE[m.tipo].base === 'tier';
    if (tier && !(typeof m.dificuldade === 'string' && /\bdr\b/.test(m.dificuldade))) erros.push(onde + ': teste de base tier precisa de dificuldade com dr.');
    if (!tier && !(Number.isInteger(m.dificuldade) && m.dificuldade >= 3 && m.dificuldade <= 6)) erros.push(onde + ': dificuldade precisa ser um inteiro de 3 a 6.');
    const erro = conferirEfeitoDeImproviso(m.efeito);
    if (erro) erros.push(onde + ': ' + erro + '.');
  }
  for (const t of tipos) if (!genericos.has(t)) erros.push('Falta um improviso de ' + t + ' que sirva em qualquer lugar (tags vazias).');
  return erros;
}
