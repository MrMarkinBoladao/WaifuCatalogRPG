// Narrativa viva: as vozes do séquito nas cenas e a conversa da aventura.
//
// 1. Vozes: o que as companions dizem ao abrir uma cena (pela categoria do diretor, por quem o grupo
//    reencontra, por uma lembrança), ao sugerir a escolha que combina com a habilidade delas, depois
//    de um teste, antes e depois de uma luta e quando alguém cai. As falas vêm de dialogos.js; aqui só
//    se decide quando e quem fala. Ficam em `cena.vozes` ([{ fala, texto, momento }]).
// 2. Conversa: o histórico da aventura no formato de chat (`jogo.conversa`), com as cenas, as escolhas,
//    os resultados, as vozes, o que o jogador escreveu e os avisos do dia. Sobrevive a recarregar a
//    página (vai junto na gravação) e fica limitado a MAX_CONVERSA entradas.
// Puro: sem DOM. Nenhuma função daqui consome a sorte principal da partida.
import { falaDoSequito, quemComenta, conversaEntreCompanions, lembrancaDoSequito, humorDaCompanion } from './dialogos.js';
import { categoriaDaSituacao } from './diretor.js';
import { memoriaDaPessoa } from './memoria.js';
import { acharSituacao, escolhasDaCena } from './situacoes.js';

export const MAX_CONVERSA = 160;

// ---------------------------------------------------------------------------
// Vozes do séquito

function membrosQueFalam(ctx) {
  return (ctx.membros || []).filter((m) => !m.ehContractor && m.ativo && !m.dedicado && (m.pv == null || m.pv > 0));
}

function comMomento(v, momento) {
  return v ? { fala: v.fala, texto: v.texto, momento } : null;
}

// Na abertura de uma cena: quem reencontra alguém que lembra do grupo comenta; senão, uma fala pela
// categoria da cena. Numa calmaria, às vezes duas companions conversam entre si ou uma lembra algo.
// Ainda propõe a escolha que combina com a habilidade de quem fala (`sugestaoDoSequito`).
export function vozesDaAbertura(jogo, dados, cena, ctx) {
  if (!cena || !ctx) return [];
  const falam = membrosQueFalam(ctx);
  if (!falam.length) return [];
  const sit = cena.id ? acharSituacao(dados, cena.id) : null;
  const categoria = cena.categoria || (sit ? categoriaDaSituacao(sit) : 'exploracao');
  const vozes = [];
  const alvo = cena.alvo && cena.alvo.nome ? cena.alvo : null;
  const ficha = alvo ? memoriaDaPessoa(jogo, alvo, { criar: false }) : null;
  if (ficha && (ficha.ajudas || ficha.ofensas)) {
    const v = falaDoSequito(jogo, dados, 'reencontro', { chave: ficha.ajudas >= ficha.ofensas ? 'ajuda' : 'ofensa', alvo: alvo.nome, ctx });
    if (v) vozes.push(comMomento(v, 'reencontro'));
  }
  if (!vozes.length) {
    const v = falaDoSequito(jogo, dados, 'abertura', { categoria: categoria === 'companion' ? 'geral' : categoria, alvo: alvo ? alvo.nome : undefined, ctx });
    if (v) vozes.push(comMomento(v, 'abertura'));
  }
  // Calmaria: o séquito conversa entre si (pelo laço) ou alguém traz uma lembrança.
  if ((categoria === 'calmaria' || categoria === 'companion') && falam.length >= 2 && (jogo.dia + jogo.periodo) % 2 === 0) {
    const a = falam[(jogo.dia + falam.length) % falam.length];
    const b = falam.find((m) => m.chave !== a.chave);
    for (const v of conversaEntreCompanions(jogo, dados, a, b)) vozes.push(comMomento(v, 'entreDuas'));
  } else if (categoria === 'calmaria') {
    const quem = quemComenta(jogo, dados, ctx, 'lembranca', {});
    const v = quem ? lembrancaDoSequito(jogo, dados, quem, ctx) : null;
    if (v) vozes.push(comMomento(v, 'lembranca'));
  }
  const sug = sugestaoDoSequito(jogo, dados, ctx);
  if (sug) vozes.push(sug);
  // Quem está ferida comenta, de vez em quando.
  const ferida = falam.find((m) => humorDaCompanion(jogo, dados, m) === 'ferida');
  if (ferida && vozes.length < 3 && jogo.dia % 2 === 1) {
    const v = falaDoSequito(jogo, dados, 'ferida', { membro: ferida, ctx });
    if (v) vozes.push(comMomento(v, 'ferida'));
  }
  return vozes.filter(Boolean).slice(0, 4);
}

// Entre as escolhas com teste, a que uma companion (não o contractor) faria melhor: ela sugere essa
// saída com a voz dela e o texto da escolha vai junto (`indice`), para a interface destacar.
export function sugestaoDoSequito(jogo, dados, ctx) {
  if (!jogo.cena || jogo.cena.fase !== 'escolha') return null;
  let es;
  try {
    es = escolhasDaCena(ctx);
  } catch (e) {
    return null;
  }
  const comTeste = es.filter((e) => e.teste && e.teste.membro && !e.teste.membro.ehContractor);
  if (!comTeste.length) return null;
  const melhor = comTeste.sort((a, b) => b.teste.chance - a.teste.chance)[0];
  const v = falaDoSequito(jogo, dados, 'sugestao', { membro: melhor.teste.membro, teste: melhor.teste.tipo, ctx });
  if (!v) return null;
  return { fala: v.fala, texto: v.texto, momento: 'sugestao', indice: melhor.indice, escolha: melhor.texto };
}

// Depois de um teste: quem testou reage ao resultado (se for do séquito); se foi o contractor, outra
// companion comenta.
export function vozDoResultado(jogo, dados, cena, ctx) {
  const t = cena && cena.teste;
  if (!t) return [];
  const momento = t.sucesso ? 'sucesso' : 'falha';
  const quem = t.chave && t.chave !== 'contractor' ? (ctx.membros || []).find((m) => m.chave === t.chave) : null;
  // O contractor errou: o séquito não fala por ele de um fracasso que não foi dele.
  if (!quem && !t.sucesso) return [];
  const v = falaDoSequito(jogo, dados, momento, { membro: quem || undefined, ctx });
  return v ? [comMomento(v, momento)] : [];
}

// Antes da luta: alguém encara o inimigo.
export function vozesDaLuta(jogo, dados, cena, ctx) {
  const alvo = cena && cena.alvo && cena.alvo.nome;
  const v = falaDoSequito(jogo, dados, 'antesDaLuta', { alvo: alvo || undefined, ctx });
  return v ? [comMomento(v, 'antesDaLuta')] : [];
}

// Depois da luta: quem caiu é lembrado por outra; depois, a vitória ou a derrota.
export function vozesDoFimDaLuta(jogo, dados, fim, caidos, ctx) {
  const vozes = [];
  const caiu = (caidos || []).map((ch) => (ctx.membros || []).find((m) => m.chave === ch)).find(Boolean);
  if (caiu) {
    const v = falaDoSequito(jogo, dados, 'aliadoCaiu', { outra: caiu, ctx });
    if (v) vozes.push(comMomento(v, 'aliadoCaiu'));
  }
  const momento = fim === 'vitoria' ? 'depoisDaVitoria' : fim === 'derrota' ? 'depoisDaDerrota' : null;
  if (momento) {
    const v = falaDoSequito(jogo, dados, momento, { ctx, outra: caiu || undefined });
    if (v) vozes.push(comMomento(v, momento));
  }
  return vozes;
}

// ---------------------------------------------------------------------------
// A conversa da aventura (chat)

export function estadoDaConversa(jogo) {
  if (!Array.isArray(jogo.conversa)) jogo.conversa = [];
  return jogo.conversa;
}

export function registrarNaConversa(jogo, entrada) {
  const c = estadoDaConversa(jogo);
  const n = (c.length ? c[c.length - 1].n || c.length : 0) + 1;
  c.push({ n, dia: jogo.dia, periodo: jogo.periodo, ...entrada });
  if (c.length > MAX_CONVERSA) c.splice(0, c.length - MAX_CONVERSA);
  return c[c.length - 1];
}

// O que o jogador escreveu na caixa de texto, e o que o jogo entendeu.
export function registrarJogador(jogo, texto, entendido = '') {
  return registrarNaConversa(jogo, { tipo: 'jogador', texto: String(texto).slice(0, 300), entendido });
}

// Avisos da base (passar o dia, viajar, descansar...).
export function registrarSistema(jogo, linhas, titulo = '') {
  const l = [].concat(linhas || []).filter(Boolean).map(String);
  if (!l.length && !titulo) return null;
  return registrarNaConversa(jogo, { tipo: 'sistema', titulo, linhas: l });
}

// Uma marca que muda quando a cena muda de fase; serve para não registrar a mesma cena duas vezes.
export function marcaDaCena(jogo) {
  const c = jogo.cena;
  if (!c) return null;
  const fase = c.tipo === 'combate' ? 'luta' : c.fase;
  return [jogo.dia, jogo.periodo, c.id || '', c.titulo || '', fase, c.escolha || '', c.fimDoCombate || '', (c.paragrafos || []).length].join('|');
}

export function entradaDaCena(c) {
  if (c.tipo === 'combate') {
    const inimigos = c.combate ? c.combate.combatentes.filter((x) => x.lado === 'inimigos').map((x) => x.nome) : [];
    return { tipo: 'luta', titulo: c.titulo, inimigos, vozes: c.vozes || [] };
  }
  if (c.fase === 'escolha') {
    return {
      tipo: 'cena',
      titulo: c.titulo,
      capitulo: c.capitulo || null,
      categoria: c.categoria || null,
      retorno: c.retorno || null,
      eco: c.eco || null,
      alvo: c.alvo ? c.alvo.nome : null,
      paragrafos: c.paragrafos || [],
      vozes: c.vozes || [],
      avisos: c.avisos || [],
    };
  }
  return {
    tipo: 'resultado',
    titulo: c.titulo,
    escolha: c.escolha || null,
    teste: c.teste ? { nome: c.teste.nome, membro: c.teste.membro, chance: c.teste.chance, sucesso: c.teste.sucesso } : null,
    fim: c.fimDoCombate || null,
    paragrafos: c.paragrafos || [],
    mudancas: c.mudancas || [],
    vozes: c.vozes || [],
    avisos: c.fase === 'resultado' && !c.escolha && !c.fimDoCombate ? c.avisos || [] : [],
  };
}

// Registra a cena atual na conversa se ela mudou desde a última vez. Devolve a entrada nova ou null.
export function acompanharCena(jogo) {
  const marca = marcaDaCena(jogo);
  if (!marca || jogo.marcaDaConversa === marca) return null;
  jogo.marcaDaConversa = marca;
  return registrarNaConversa(jogo, entradaDaCena(jogo.cena));
}

export function ultimasDaConversa(jogo, n = 40) {
  return estadoDaConversa(jogo).slice(-n);
}
