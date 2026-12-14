// Memória de longo prazo da partida: o que aconteceu, com quem, onde e o que ficou pendente.
// O diário (jogo.diario) é o registro linha a linha; a memória guarda os fatos que importam para
// a história continuar: quem o grupo ajudou ou ofendeu, promessas, alianças, inimizades,
// consequências marcadas para voltar dias depois e mudanças no mundo.
// Formato e uso em docs/memoria.md. Puro: sem DOM.
//
// jogo.memoria = {
//   fatos:      [{ id, dia, periodo, mundo, nomeDoMundo, lugar, nomeDoLugar, tipo, texto, pessoas, chave, peso, eco }],
//   pessoas:    { chave: { nome, obra, mundo, ajudas, ofensas, promessasFeitas, promessasQuebradas, primeiroDia, ultimoDia, ultimoFato } },
//   pendentes:  [{ id, situacao, mundo, aPartirDe, ate, motivo, alvo, lugar, criadoEm }],
//   promessas:  [{ id, chave, texto, pessoa, mundo, feitaEm, prazo, situacao: 'aberta' | 'cumprida' | 'quebrada' }],
//   contador,
// }
import { normalizarNome } from '../vendor/builder/fonte/motor.js';
import { chaveDoMundo } from './mundo.js';
import { PERIODOS } from './regras.js';

export const MAX_FATOS = 300;
export const MAX_PENDENTES = 30;
export const MAX_PROMESSAS_GUARDADAS = 40;
// Tipos de fato. Cada tipo diz como a pessoa envolvida passa a ver o grupo.
export const TIPOS_DE_FATO = {
  ajuda: { nome: 'Ajuda', pessoa: 'ajudas' },
  ofensa: { nome: 'Ofensa', pessoa: 'ofensas' },
  traicao: { nome: 'Traição', pessoa: 'ofensas', peso: 3 },
  alianca: { nome: 'Aliança', pessoa: 'ajudas', peso: 2 },
  inimizade: { nome: 'Inimizade', pessoa: 'ofensas', peso: 2 },
  promessa: { nome: 'Promessa' },
  encontro: { nome: 'Encontro' },
  conversa: { nome: 'Conversa' },
  missao: { nome: 'Missão' },
  abandono: { nome: 'Abandono' },
  captura: { nome: 'Captura', peso: 2 },
  capitulo: { nome: 'Capítulo', peso: 3 },
  final: { nome: 'Final', peso: 3 },
  descoberta: { nome: 'Descoberta' },
  vitoria: { nome: 'Vitória' },
  derrota: { nome: 'Derrota', peso: 2 },
  ferimento: { nome: 'Ferimento' },
  chegada: { nome: 'Chegada', peso: 2 },
  mudanca: { nome: 'Mudança no mundo', peso: 2 },
  segredo: { nome: 'Segredo' },
  resgate: { nome: 'Resgate', pessoa: 'ajudas', peso: 2 },
};

export function estadoDaMemoria(jogo) {
  if (!jogo.memoria || typeof jogo.memoria !== 'object') jogo.memoria = {};
  const m = jogo.memoria;
  if (!Array.isArray(m.fatos)) m.fatos = [];
  if (!m.pessoas || typeof m.pessoas !== 'object') m.pessoas = {};
  if (!Array.isArray(m.pendentes)) m.pendentes = [];
  if (!Array.isArray(m.promessas)) m.promessas = [];
  if (!m.contador) m.contador = 0;
  return m;
}

function idDaMemoria(m, prefixo) {
  m.contador++;
  return prefixo + m.contador.toString(36);
}

// Chave estável de uma pessoa (a mesma do resto do jogo: "nome|obra" em minúsculas).
export function chaveDePessoaNaMemoria(p) {
  if (!p) return null;
  if (p.chave) return p.chave;
  return (normalizarNome(p.nome) + '|' + normalizarNome(p.obra || '')).toLowerCase();
}

// Ficha de memória de alguém (criada na primeira menção).
export function memoriaDaPessoa(jogo, pessoa, { criar = false, mundo = '' } = {}) {
  const m = estadoDaMemoria(jogo);
  const k = typeof pessoa === 'string' ? pessoa : chaveDePessoaNaMemoria(pessoa);
  if (!k) return null;
  if (!m.pessoas[k] && criar && typeof pessoa === 'object') {
    m.pessoas[k] = { nome: pessoa.nome, obra: pessoa.obra || '', mundo, ajudas: 0, ofensas: 0, promessasFeitas: 0, promessasQuebradas: 0, primeiroDia: jogo.dia, ultimoDia: jogo.dia, ultimoFato: '' };
  }
  return m.pessoas[k] || null;
}

// Guarda um fato. local: { mundo, condicao } do mundo onde aconteceu; lugar: { id, nome }.
// pessoas: lista de { nome, obra, chave }. Devolve o fato (ou o já existente, se `unico`).
export function lembrarFato(jogo, { local, lugar = null, tipo = 'encontro', texto, pessoas = [], chave = null, peso = null, eco = null, unico = false }) {
  const m = estadoDaMemoria(jogo);
  const mundo = local ? chaveDoMundo(local) : '';
  if (unico && chave) {
    const ja = m.fatos.find((f) => f.chave === chave && f.mundo === mundo);
    if (ja) return ja;
  }
  const def = TIPOS_DE_FATO[tipo] || TIPOS_DE_FATO.encontro;
  const fato = {
    id: idDaMemoria(m, 'f'),
    dia: jogo.dia,
    periodo: PERIODOS[jogo.periodo || 0] || PERIODOS[0],
    mundo,
    nomeDoMundo: local ? local.mundo : '',
    lugar: lugar ? lugar.id : null,
    nomeDoLugar: lugar ? lugar.nome : '',
    tipo: TIPOS_DE_FATO[tipo] ? tipo : 'encontro',
    texto: String(texto || '').trim(),
    pessoas: pessoas.filter(Boolean).map(chaveDePessoaNaMemoria),
    chave,
    peso: peso != null ? Math.max(1, Math.min(3, peso)) : def.peso || 1,
    eco: eco || null,
  };
  m.fatos.push(fato);
  for (const p of pessoas.filter(Boolean)) {
    const ficha = memoriaDaPessoa(jogo, p, { criar: true, mundo });
    ficha.ultimoDia = jogo.dia;
    ficha.ultimoFato = fato.texto;
    if (def.pessoa) ficha[def.pessoa] = (ficha[def.pessoa] || 0) + 1;
  }
  podarMemoria(m);
  return fato;
}

// Mantém a memória num tamanho que cabe no localStorage: primeiro saem os fatos leves e antigos.
function podarMemoria(m) {
  if (m.fatos.length <= MAX_FATOS) return;
  const sobra = m.fatos.length - MAX_FATOS;
  const leves = m.fatos.map((f, i) => [f, i]).filter(([f]) => f.peso <= 1).slice(0, sobra).map(([, i]) => i);
  const tirar = new Set(leves);
  for (let i = 0; tirar.size < sobra && i < m.fatos.length; i++) tirar.add(i);
  m.fatos = m.fatos.filter((_, i) => !tirar.has(i));
}

// Fatos guardados, do mais novo ao mais antigo. Filtros: mundo (chave), tipo, pessoa (chave), chave.
export function fatosLembrados(jogo, { mundo = null, tipo = null, pessoa = null, chave = null, pesoMin = 0, limite = 0 } = {}) {
  const m = estadoDaMemoria(jogo);
  const tipos = tipo ? [].concat(tipo) : null;
  const out = [];
  for (let i = m.fatos.length - 1; i >= 0; i--) {
    const f = m.fatos[i];
    if (mundo && f.mundo !== mundo) continue;
    if (tipos && !tipos.includes(f.tipo)) continue;
    if (pessoa && !f.pessoas.includes(pessoa)) continue;
    if (chave && f.chave !== chave) continue;
    if (f.peso < pesoMin) continue;
    out.push(f);
    if (limite && out.length >= limite) break;
  }
  return out;
}

// O grupo lembra deste fato? (condição `lembra`). Por padrão, só no mundo atual.
export function lembraDe(jogo, local, chave, { qualquerMundo = false } = {}) {
  const mundo = qualquerMundo ? null : chaveDoMundo(local);
  return fatosLembrados(jogo, { mundo, chave }).length;
}

// ---------------------------------------------------------------------------
// Consequências: uma situação marcada para voltar depois de alguns dias.

export function agendarConsequencia(jogo, { local, situacao, dias = 2, validade = 6, motivo = '', alvo = null, lugar = null }) {
  const m = estadoDaMemoria(jogo);
  const mundo = chaveDoMundo(local);
  // A mesma situação marcada duas vezes no mesmo mundo: vale a mais antiga.
  if (m.pendentes.some((p) => p.situacao === situacao && p.mundo === mundo)) return null;
  const p = {
    id: idDaMemoria(m, 'c'),
    situacao,
    mundo,
    nomeDoMundo: local.mundo,
    aPartirDe: jogo.dia + Math.max(0, dias),
    ate: jogo.dia + Math.max(0, dias) + Math.max(1, validade),
    motivo: String(motivo || ''),
    alvo: alvo ? { nome: alvo.nome, obra: alvo.obra, tier: alvo.tier, chave: alvo.chave } : null,
    lugar: lugar || null,
    criadoEm: jogo.dia,
  };
  m.pendentes.push(p);
  if (m.pendentes.length > MAX_PENDENTES) m.pendentes.shift();
  return p;
}

// Consequências do mundo atual que já podem acontecer (dia chegou e não venceu).
export function consequenciasProntas(jogo, local) {
  const mundo = chaveDoMundo(local);
  return estadoDaMemoria(jogo).pendentes.filter((p) => p.mundo === mundo && p.aPartirDe <= jogo.dia && p.ate >= jogo.dia);
}

export function tirarConsequencia(jogo, id) {
  const m = estadoDaMemoria(jogo);
  m.pendentes = m.pendentes.filter((p) => p.id !== id);
}

// ---------------------------------------------------------------------------
// Promessas

export function fazerPromessa(jogo, { local, chave, texto, prazo = 7, pessoa = null }) {
  const m = estadoDaMemoria(jogo);
  const mundo = chaveDoMundo(local);
  const ja = m.promessas.find((p) => p.chave === chave && p.mundo === mundo && p.situacao === 'aberta');
  if (ja) return ja;
  const p = { id: idDaMemoria(m, 'p'), chave, texto: String(texto || ''), pessoa: pessoa ? { nome: pessoa.nome, obra: pessoa.obra, chave: chaveDePessoaNaMemoria(pessoa) } : null, mundo, nomeDoMundo: local.mundo, feitaEm: jogo.dia, prazo: jogo.dia + Math.max(1, prazo), situacao: 'aberta' };
  m.promessas.push(p);
  if (pessoa) {
    const ficha = memoriaDaPessoa(jogo, pessoa, { criar: true, mundo });
    ficha.promessasFeitas++;
  }
  lembrarFato(jogo, { local, tipo: 'promessa', texto: 'Promessa: ' + p.texto, pessoas: pessoa ? [pessoa] : [], chave: 'promessa:' + chave });
  podarPromessas(m);
  return p;
}

function podarPromessas(m) {
  const fechadas = m.promessas.filter((p) => p.situacao !== 'aberta');
  if (fechadas.length <= MAX_PROMESSAS_GUARDADAS) return;
  const tirar = new Set(fechadas.slice(0, fechadas.length - MAX_PROMESSAS_GUARDADAS));
  m.promessas = m.promessas.filter((p) => !tirar.has(p));
}

export function promessaAberta(jogo, local, chave) {
  const mundo = chaveDoMundo(local);
  return estadoDaMemoria(jogo).promessas.find((p) => p.chave === chave && p.mundo === mundo && p.situacao === 'aberta') || null;
}

export function promessaCumprida(jogo, local, chave) {
  const mundo = chaveDoMundo(local);
  return estadoDaMemoria(jogo).promessas.some((p) => p.chave === chave && p.mundo === mundo && p.situacao === 'cumprida');
}

// Cumpre a promessa aberta (se houver). Devolve a promessa ou null.
export function cumprirPromessa(jogo, local, chave) {
  const p = promessaAberta(jogo, local, chave);
  if (!p) return null;
  p.situacao = 'cumprida';
  p.cumpridaEm = jogo.dia;
  lembrarFato(jogo, { local, tipo: p.pessoa ? 'ajuda' : 'promessa', texto: 'Promessa cumprida: ' + p.texto, pessoas: p.pessoa ? [p.pessoa] : [], chave: 'cumprida:' + chave, peso: 2 });
  return p;
}

// Começo de cada dia: promessas que venceram e consequências que ninguém resolveu.
// Devolve { mensagens, quebradas: [promessa], perdidas: [pendente] } para o jogo aplicar efeitos.
export function conferirMemoriaNoDia(jogo) {
  const m = estadoDaMemoria(jogo);
  const mensagens = [];
  const quebradas = [];
  for (const p of m.promessas) {
    if (p.situacao !== 'aberta' || p.prazo >= jogo.dia) continue;
    p.situacao = 'quebrada';
    quebradas.push(p);
    mensagens.push('Promessa não cumprida a tempo: ' + p.texto + '.');
    if (p.pessoa) {
      const ficha = memoriaDaPessoa(jogo, p.pessoa.chave);
      if (ficha) ficha.promessasQuebradas++;
    }
    m.fatos.push({ id: idDaMemoria(m, 'f'), dia: jogo.dia, periodo: PERIODOS[0], mundo: p.mundo, nomeDoMundo: p.nomeDoMundo, lugar: null, nomeDoLugar: '', tipo: 'abandono', texto: 'Promessa quebrada: ' + p.texto, pessoas: p.pessoa ? [p.pessoa.chave] : [], chave: 'quebrada:' + p.chave, peso: 2, eco: null });
  }
  const perdidas = m.pendentes.filter((p) => p.ate < jogo.dia);
  if (perdidas.length) {
    m.pendentes = m.pendentes.filter((p) => p.ate >= jogo.dia);
    for (const p of perdidas) {
      if (!p.motivo) continue;
      m.fatos.push({ id: idDaMemoria(m, 'f'), dia: jogo.dia, periodo: PERIODOS[0], mundo: p.mundo, nomeDoMundo: p.nomeDoMundo, lugar: null, nomeDoLugar: '', tipo: 'abandono', texto: 'Ficou sem resposta: ' + p.motivo, pessoas: p.alvo ? [p.alvo.chave] : [], chave: 'sem-resposta:' + p.situacao, peso: 1, eco: null });
    }
  }
  podarMemoria(m);
  return { mensagens, quebradas, perdidas };
}

// ---------------------------------------------------------------------------
// Resumo para o jogador: a crônica da aventura (Diário) e o resumo curto.

const ORDEM_DOS_TIPOS_NA_CRONICA = ['final', 'capitulo', 'chegada', 'mudanca', 'traicao', 'alianca', 'inimizade', 'resgate', 'captura', 'derrota', 'promessa', 'ajuda', 'ofensa', 'missao', 'descoberta', 'segredo', 'abandono', 'vitoria', 'ferimento', 'conversa', 'encontro'];

// Crônica: os fatos de peso agrupados por mundo, na ordem em que aconteceram.
export function cronicaDaAventura(jogo, { pesoMin = 2 } = {}) {
  const m = estadoDaMemoria(jogo);
  const porMundo = new Map();
  for (const f of m.fatos) {
    if (f.peso < pesoMin) continue;
    const k = f.mundo || '?';
    if (!porMundo.has(k)) porMundo.set(k, { mundo: f.nomeDoMundo || 'Entre mundos', primeiroDia: f.dia, ultimoDia: f.dia, fatos: [] });
    const g = porMundo.get(k);
    g.ultimoDia = f.dia;
    g.fatos.push({ dia: f.dia, periodo: f.periodo, lugar: f.nomeDoLugar, tipo: f.tipo, nomeDoTipo: (TIPOS_DE_FATO[f.tipo] || {}).nome || f.tipo, texto: f.texto });
  }
  return [...porMundo.values()];
}

// Quem marcou a aventura: aliados (mais ajudas) e desafetos (mais ofensas ou promessas quebradas).
export function pessoasMarcantes(jogo, { limite = 8 } = {}) {
  const m = estadoDaMemoria(jogo);
  const lista = Object.entries(m.pessoas).map(([chave, p]) => ({ chave, ...p, saldo: (p.ajudas || 0) - (p.ofensas || 0) - (p.promessasQuebradas || 0) }));
  const aliados = lista.filter((p) => p.saldo > 0).sort((a, b) => b.saldo - a.saldo || b.ultimoDia - a.ultimoDia).slice(0, limite);
  const desafetos = lista.filter((p) => p.saldo < 0).sort((a, b) => a.saldo - b.saldo || b.ultimoDia - a.ultimoDia).slice(0, limite);
  return { aliados, desafetos };
}

// Resumo curto, em frases, para a tela do Diário e para quem volta depois de dias sem jogar.
export function resumoDaAventura(jogo, { contractor = 'O contractor', mundoAtual = '' } = {}) {
  const m = estadoDaMemoria(jogo);
  const frases = [];
  const mundos = [...new Set(m.fatos.filter((f) => f.tipo === 'chegada').map((f) => f.nomeDoMundo).filter(Boolean))];
  frases.push(contractor + ' está no dia ' + jogo.dia + ' da jornada' + (mundoAtual ? ', em ' + mundoAtual : '') + '.');
  if (mundos.length > 1) frases.push('Já passou por ' + listaEmPortuguesDaMemoria(mundos) + '.');
  const capitulos = m.fatos.filter((f) => f.tipo === 'capitulo' || f.tipo === 'final');
  if (capitulos.length) frases.push('Na história: ' + capitulos.slice(-2).map((f) => f.texto.replace(/\.$/, '')).join('; ') + '.');
  const fortes = m.fatos.filter((f) => f.peso >= 2 && !['capitulo', 'final', 'chegada'].includes(f.tipo)).slice(-3);
  for (const f of fortes) frases.push(f.texto.replace(/\.?$/, '.'));
  const { aliados, desafetos } = pessoasMarcantes(jogo, { limite: 3 });
  if (aliados.length) frases.push('Quem deve um favor ao grupo: ' + listaEmPortuguesDaMemoria(aliados.map((p) => p.nome)) + '.');
  if (desafetos.length) frases.push('Quem guarda rancor: ' + listaEmPortuguesDaMemoria(desafetos.map((p) => p.nome)) + '.');
  const abertas = m.promessas.filter((p) => p.situacao === 'aberta');
  if (abertas.length) frases.push('Promessas em aberto: ' + abertas.map((p) => p.texto.replace(/\.$/, '') + ' (até o dia ' + p.prazo + ')').join('; ') + '.');
  return frases;
}

export function listaEmPortuguesDaMemoria(itens) {
  if (itens.length <= 1) return itens.join('');
  return itens.slice(0, -1).join(', ') + ' e ' + itens[itens.length - 1];
}

// Partida antiga (formato 8 ou anterior): a memória começa com o que o diário e a build contam.
export function memoriaDaPartidaAntiga(jogo, local) {
  const m = estadoDaMemoria(jogo);
  if (m.fatos.length) return;
  m.fatos.push({ id: idDaMemoria(m, 'f'), dia: 1, periodo: PERIODOS[0], mundo: chaveDoMundo(local), nomeDoMundo: local.mundo, lugar: null, nomeDoLugar: '', tipo: 'chegada', texto: 'A jornada começou antes desta crônica. O diário guarda os primeiros dias.', pessoas: [], chave: 'inicio', peso: 2, eco: null });
  for (const e of jogo.diario || []) {
    const cap = /^(.+?) entrou no séquito/.exec(e.texto || '');
    if (cap) m.fatos.push({ id: idDaMemoria(m, 'f'), dia: e.dia, periodo: PERIODOS[0], mundo: chaveDoMundo(local), nomeDoMundo: local.mundo, lugar: null, nomeDoLugar: '', tipo: 'captura', texto: cap[1] + ' entrou no séquito.', pessoas: [], chave: null, peso: 2, eco: null });
    else if (/capítulo concluído|: fim/.test(e.texto || '')) m.fatos.push({ id: idDaMemoria(m, 'f'), dia: e.dia, periodo: PERIODOS[0], mundo: chaveDoMundo(local), nomeDoMundo: local.mundo, lugar: null, nomeDoLugar: '', tipo: 'capitulo', texto: e.texto, pessoas: [], chave: null, peso: 3, eco: null });
  }
  podarMemoria(m);
}
