// Diretor de Aventura: decide o que acontece quando o grupo explora. Olha a história (memória,
// consequências marcadas, promessas), o ritmo (o que aconteceu nas últimas cenas, a tensão), o
// estado do grupo (vida, missões ativas) e a build, e dá peso às situações elegíveis.
// Não escreve cena nenhuma: só escolhe entre as situações dos dados e acrescenta ecos do que o
// grupo já fez. Regras em docs/memoria.md#diretor. Puro: sem DOM.
//
// jogo.diretor = { recentes: [{ id, categoria, dia }], tensao: 0..100, ultimoEco: dia, contagem: { categoria: n } }
import { avaliarCondicao, percorrerCondicao } from './condicoes.js';
import { lugarCombina, periodoCombina, chaveDoMundo } from './mundo.js';
import { sortearPorPeso, passouNaChance, sortearDaLista } from './sorte.js';
import { acharNoBanco } from './leitura.js';
import { alvoDoRegistro } from './inimigos.js';
import { efeitosDoGrupo } from './grupo.js';
import { situacoesElegiveis, pesoDaSituacao, iniciarSituacao, acharSituacao } from './situacoes.js';
import { consequenciasProntas, tirarConsequencia, fatosLembrados, estadoDaMemoria, pessoasMarcantes } from './memoria.js';
import { trocarMarcadores, variaveisDoTexto } from './textos.js';

export const MAX_RECENTES = 12;
export const TENSAO_INICIAL = 20;
// Categorias de situação. O diretor equilibra estas, não ids soltos.
export const CATEGORIAS_DE_SITUACAO = {
  campanha: { nome: 'História principal', tensao: 15 },
  consequencia: { nome: 'Consequência', tensao: 10 },
  missao: { nome: 'Missão', tensao: 8 },
  exploracao: { nome: 'Exploração', tensao: 3 },
  encontro: { nome: 'Encontro', tensao: 4 },
  conversa: { nome: 'Conversa', tensao: -8 },
  companion: { nome: 'Séquito', tensao: -10 },
  faccao: { nome: 'Facções', tensao: 6 },
  conflito: { nome: 'Conflito', tensao: 18 },
  calmaria: { nome: 'Calmaria', tensao: -18 },
  investigacao: { nome: 'Investigação', tensao: 5 },
  build: { nome: 'Poderes da build', tensao: 2 },
  evento: { nome: 'Evento', tensao: 0 },
};

export function estadoDoDiretor(jogo) {
  if (!jogo.diretor || typeof jogo.diretor !== 'object') jogo.diretor = {};
  const d = jogo.diretor;
  if (!Array.isArray(d.recentes)) d.recentes = [];
  if (typeof d.tensao !== 'number') d.tensao = TENSAO_INICIAL;
  if (!d.contagem || typeof d.contagem !== 'object') d.contagem = {};
  if (d.ultimoEco == null) d.ultimoEco = 0;
  return d;
}

// ---------------------------------------------------------------------------
// Categoria de cada situação: o campo `categoria`, ou o que o conteúdo dela mostra.

const CACHE_DE_CATEGORIA = new WeakMap();
const CHAVES_DE_MEMORIA_NA_CONDICAO = new Set(['lembra', 'memoriaDoAlvo', 'promessa', 'fato']);

function efeitosDaSituacaoParaODiretor(sit) {
  const lista = [];
  const ramo = (r) => {
    if (!r) return;
    for (const ef of r.efeitos || []) {
      lista.push(ef);
      if (ef.combate) for (const f of ['vitoria', 'derrota', 'fuga', 'captura']) ramo(ef.combate[f]);
    }
  };
  for (const e of sit.escolhas || []) {
    ramo(e.resultado);
    ramo(e.sucesso);
    ramo(e.falha);
  }
  return lista;
}

export function categoriaDaSituacao(sit) {
  if (!sit) return 'exploracao';
  if (CACHE_DE_CATEGORIA.has(sit)) return CACHE_DE_CATEGORIA.get(sit);
  let c = sit.categoria && CATEGORIAS_DE_SITUACAO[sit.categoria] ? sit.categoria : null;
  if (!c) {
    const id = sit.id || '';
    const efs = efeitosDaSituacaoParaODiretor(sit);
    const tem = (k) => efs.some((e) => e[k] !== undefined);
    const testes = (sit.escolhas || []).map((e) => e.teste && e.teste.tipo).filter(Boolean);
    if (sit.capitulo) c = 'campanha';
    else if (/^build\//.test(id)) c = 'build';
    else if (/sequito\/(convivio|cotidiano|romance)/.test(id)) c = 'calmaria';
    else if (/^sequito\//.test(id) || sit.dupla) c = 'companion';
    else if (sit.quando && JSON.stringify(sit.quando).includes('"evento"')) c = 'evento';
    else if (tem('combate') && efs.filter((e) => e.combate).length >= (sit.escolhas || []).length) c = 'conflito';
    else if (tem('reputacao')) c = 'faccao';
    else if (tem('missao')) c = 'missao';
    else if (testes.filter((t) => t === 'mental' || t === 'tecnico').length >= 2) c = 'investigacao';
    else if (sit.alvo && testes.includes('social')) c = 'conversa';
    else if (sit.alvo) c = 'encontro';
    else if (tem('combate')) c = 'conflito';
    else c = 'exploracao';
  }
  CACHE_DE_CATEGORIA.set(sit, c);
  return c;
}

// A situação foi escrita para lembrar o passado (usa condições de memória)?
export function situacaoDeMemoria(sit) {
  let achou = false;
  const olhar = (cond) => percorrerCondicao(cond, (k) => {
    if (CHAVES_DE_MEMORIA_NA_CONDICAO.has(k)) achou = true;
  });
  olhar(sit.quando);
  for (const e of sit.escolhas || []) olhar(e.quando);
  if (Array.isArray(sit.texto)) for (const p of sit.texto) if (p && p.quando) olhar(p.quando);
  return achou;
}

// ---------------------------------------------------------------------------
// Ritmo

// Vida média do grupo ativo, de 0 a 1.
export function vidaDoGrupo(ctx) {
  const ativos = ctx.membros.filter((m) => m.ativo);
  if (!ativos.length) return 1;
  let soma = 0;
  for (const m of ativos) soma += Math.max(0, m.pv) / Math.max(1, (m.atributos && m.atributos.pvMax) || 1);
  return soma / ativos.length;
}

// Multiplicador do diretor sobre o peso normal da situação.
export function pesoDoDiretor(sit, ctx, d = estadoDoDiretor(ctx.jogo)) {
  const jogo = ctx.jogo;
  const cat = categoriaDaSituacao(sit);
  let p = 1;
  // Repetição: a mesma categoria nas últimas cenas pesa menos; a mesma situação, muito menos.
  const ultimas = d.recentes.slice(-4);
  const iguais = ultimas.filter((r) => r.categoria === cat).length;
  p *= Math.pow(0.55, iguais);
  if (d.recentes.slice(-MAX_RECENTES).some((r) => r.id === sit.id)) p *= 0.35;
  // Novidade: o que o grupo nunca viu sobe.
  if (jogo.vistas[sit.id] == null) p *= 1.4;
  // Tensão e vida: depois de muita luta, o diretor dá respiro; depois de muita calma, um problema.
  const vida = vidaDoGrupo(ctx);
  const cansado = d.tensao >= 65 || vida < 0.45;
  if (cansado) {
    if (cat === 'calmaria' || cat === 'companion' || cat === 'conversa') p *= 2.2;
    if (cat === 'conflito') p *= vida < 0.3 ? 0.15 : 0.4;
  } else if (d.tensao <= 20) {
    if (cat === 'conflito' || cat === 'faccao') p *= 1.6;
    if (cat === 'calmaria') p *= 0.6;
  }
  // Missões ativas puxam o tipo de cena que as avança.
  for (const m of (jogo.missoes || []).filter((x) => x.situacao === 'andamento')) {
    for (const o of m.objetivos || []) {
      if (o.tipo === 'vencer' && cat === 'conflito') p *= 1.5;
      else if (o.tipo === 'capturar' && sit.alvo) p *= 1.3;
      else if (o.tipo === 'situacao' && o.filtro && o.filtro.id === sit.id) p *= 4;
      else if (o.tipo === 'teste' && (sit.escolhas || []).some((e) => e.teste && (!o.filtro || !o.filtro.tipo || o.filtro.tipo === e.teste.tipo))) p *= 1.25;
    }
  }
  // Cena que lembra o passado (escrita com condições de memória) e passou no `quando`: o grupo
  // fez algo que ela responde. Sobe bastante, para a história reagir.
  if (situacaoDeMemoria(sit)) p *= 2.5;
  // Raridades: aparecem pouco, mas aparecem.
  if (sit.raro) p *= 0.2;
  return p;
}

// ---------------------------------------------------------------------------
// Escolha

// Consequência marcada pronta para acontecer aqui e agora.
function retornoElegivel(sit, ctx) {
  if (!sit) return false;
  if (sit.unica && ctx.jogo.unicas[sit.id]) return false;
  if (!lugarCombina(sit.lugar, ctx.lugar)) return false;
  if (ctx.lugar.casa && !JSON.stringify(sit.lugar || '').includes('casa')) return false;
  if (!periodoCombina(sit.periodo, ctx.periodo)) return false;
  return true;
}

function alvoDaConsequencia(ctx, p) {
  if (!p.alvo) return null;
  const b = acharNoBanco(ctx.dados, p.alvo.nome, p.alvo.obra);
  return b ? alvoDoRegistro(b) : { ...p.alvo, tags: [], capturavel: true };
}

// Começa a próxima cena da exploração. Devolve a cena ou null (nenhuma serve).
export function escolherPeloDiretor(ctx) {
  const jogo = ctx.jogo;
  const d = estadoDoDiretor(jogo);
  // 1. O que o grupo deixou para trás volta: consequências marcadas (com prioridade, mas não
  //    sempre, para não parecer um relógio). No último dia de validade, sempre.
  const prontas = consequenciasProntas(jogo, ctx.local);
  for (const p of prontas) {
    const sit = acharSituacao(ctx.dados, p.situacao);
    if (!sit) {
      tirarConsequencia(jogo, p.id);
      continue;
    }
    if (!retornoElegivel(sit, ctx)) continue;
    const ultimoDia = p.ate <= jogo.dia;
    if (!ultimoDia && !passouNaChance(jogo.sorte, 0.7)) continue;
    const alvo = alvoDaConsequencia(ctx, p);
    const c = { ...ctx, alvo };
    if (!avaliarCondicao(sit.quando, c)) continue;
    const cena = iniciarSituacao(c, sit, alvo);
    if (!cena) continue;
    tirarConsequencia(jogo, p.id);
    cena.categoria = 'consequencia';
    if (p.motivo) cena.retorno = p.motivo;
    registrarNoDiretor(jogo, sit, 'consequencia');
    return cena;
  }
  // 2. Sorteio com o peso do diretor.
  const g = efeitosDoGrupo(jogo, ctx.dados);
  const lista = situacoesElegiveis(ctx);
  for (let tentativa = 0; tentativa < 6 && lista.length; tentativa++) {
    const sit = sortearPorPeso(jogo.sorte, lista, (s) => pesoDaSituacao(s, ctx, g) * pesoDoDiretor(s, ctx, d));
    if (!sit) break;
    const cena = iniciarSituacao(ctx, sit);
    if (cena) {
      cena.categoria = categoriaDaSituacao(sit);
      registrarNoDiretor(jogo, sit, cena.categoria);
      return cena;
    }
    lista.splice(lista.indexOf(sit), 1);
  }
  return null;
}

export function registrarNoDiretor(jogo, sit, categoria = categoriaDaSituacao(sit)) {
  const d = estadoDoDiretor(jogo);
  d.recentes.push({ id: sit ? sit.id : null, categoria, dia: jogo.dia });
  if (d.recentes.length > MAX_RECENTES) d.recentes.splice(0, d.recentes.length - MAX_RECENTES);
  d.contagem[categoria] = (d.contagem[categoria] || 0) + 1;
  mudarTensao(jogo, (CATEGORIAS_DE_SITUACAO[categoria] || {}).tensao || 0);
}

export function mudarTensao(jogo, delta) {
  const d = estadoDoDiretor(jogo);
  d.tensao = Math.max(0, Math.min(100, Math.round(d.tensao + delta)));
  return d.tensao;
}

// Começo de dia: a tensão desce um pouco (o mundo respira à noite).
export function diretorNoDia(jogo) {
  mudarTensao(jogo, -8);
}

// ---------------------------------------------------------------------------
// Ecos: o mundo comenta o que o grupo fez. Uma frase do narrador quando o grupo volta a um lugar
// onde algo marcante aconteceu (ou a uma cidade, que fala de tudo), no máximo uma vez por dia.

const ECOS_POR_TIPO = {
  ajuda: ['Em {lugar}, alguém reconhece o grupo: ainda se fala de quando {fato}.', 'Uma voz conhecida cumprimenta o grupo em {lugar}. Ninguém esqueceu que {fato}.'],
  resgate: ['As pessoas de {lugar} abrem caminho para o grupo. A história de que {fato} correu longe.'],
  alianca: ['Em {lugar}, o grupo é tratado como aliado. {Fato}, e isso pesa.'],
  ofensa: ['Olhares atravessados em {lugar}. Ainda lembram que {fato}.', 'Alguém em {lugar} cospe no chão quando o grupo passa. {Fato}, e não foi esquecido.'],
  traicao: ['O silêncio em {lugar} é pesado. Todo mundo sabe que {fato}.'],
  inimizade: ['Em {lugar}, comentam baixo que {fato}. Há quem esteja contando os dias.'],
  mudanca: ['{lugar} não é mais a mesma: {fato}.'],
  final: ['Em {lugar}, ainda se conta a história de como {fato}.'],
  capitulo: ['Em {lugar}, a conversa do dia ainda é que {fato}.'],
};

function fraseDoFato(texto) {
  const t = String(texto || '').replace(/\.$/, '').replace(/^Promessa cumprida: /, 'o grupo cumpriu a promessa: ');
  return t.charAt(0).toLowerCase() + t.slice(1);
}

export function ecoDoMundo(ctx) {
  const jogo = ctx.jogo;
  const d = estadoDoDiretor(jogo);
  if (d.ultimoEco === jogo.dia || ctx.lugar.casa) return null;
  const mundo = chaveDoMundo(ctx.local);
  const cidade = (ctx.lugar.tags || []).some((t) => t === 'cidade' || t === 'povoado' || t === 'mercado' || t === 'taverna');
  const fatos = fatosLembrados(jogo, { mundo, tipo: Object.keys(ECOS_POR_TIPO) }).filter((f) => f.dia < jogo.dia && (f.lugar === ctx.lugar.id || (cidade && f.peso >= 2)));
  if (!fatos.length) return null;
  if (!passouNaChance(jogo.sorte, 0.45)) return null;
  const f = fatos[0];
  d.ultimoEco = jogo.dia;
  if (f.eco) return trocarMarcadores(f.eco, variaveisDoTexto(ctx));
  const modelos = ECOS_POR_TIPO[f.tipo];
  const frase = fraseDoFato(f.texto);
  return sortearDaLista(jogo.sorte, modelos).replace('{lugar}', ctx.lugar.nome).replace('{fato}', frase).replace('{Fato}', frase.charAt(0).toUpperCase() + frase.slice(1));
}

// ---------------------------------------------------------------------------
// Fios da história: o que está em aberto, para o painel lateral e para o resumo.

export function fiosDaHistoria(jogo, ctx) {
  const m = estadoDaMemoria(jogo);
  const mundo = chaveDoMundo(ctx.local);
  const fios = [];
  for (const p of m.promessas.filter((x) => x.situacao === 'aberta')) {
    fios.push({ tipo: 'promessa', texto: p.texto, detalhe: 'Até o dia ' + p.prazo + (p.mundo !== mundo ? ' (' + p.nomeDoMundo + ')' : ''), urgente: p.prazo - jogo.dia <= 1 });
  }
  for (const p of m.pendentes.filter((x) => x.mundo === mundo && x.motivo)) {
    fios.push({ tipo: 'pendente', texto: p.motivo, detalhe: p.aPartirDe > jogo.dia ? 'Ainda vai dar o que falar.' : 'Pode voltar a qualquer momento.', urgente: false });
  }
  for (const x of (jogo.missoes || []).filter((x) => x.situacao === 'andamento')) {
    fios.push({ tipo: 'missao', texto: x.titulo, detalhe: x.prazo ? 'Prazo: dia ' + x.prazo : '', urgente: x.prazo != null && x.prazo - jogo.dia <= 1 });
  }
  const feridas = ctx.membros.filter((p) => p.ativo && !p.ehContractor && p.pv / Math.max(1, (p.atributos && p.atributos.pvMax) || 1) < 0.4);
  for (const p of feridas) fios.push({ tipo: 'ferida', texto: p.nome + ' precisa de descanso', detalhe: 'Vida baixa depois das últimas cenas.', urgente: p.pv <= 1 });
  const { desafetos } = pessoasMarcantes(jogo, { limite: 2 });
  for (const p of desafetos.filter((x) => x.mundo === mundo)) fios.push({ tipo: 'desafeto', texto: p.nome + ' não esqueceu o grupo', detalhe: p.ultimoFato || '', urgente: false });
  return fios;
}

// Nome da categoria para a tela.
export function nomeDaCategoria(c) {
  return (CATEGORIAS_DE_SITUACAO[c] || {}).nome || '';
}
