// Falas do séquito: o que cada companion diz, conforme o traço (dados/personalidades.json), o humor
// (ferida, distante, próxima, neutra), a relação com o contractor, o que o grupo viveu (memória), a
// situação (categoria da cena, tipo de teste, luta) e quem mais está junto (laço entre companions).
// As falas moram em dados/dialogos.json. Puro: sem DOM.
//
// Toda escolha é determinística: a variação vem de uma sorte derivada da sorte da partida
// (jogo.sorte), sem consumir a sequência principal, para que uma fala a mais não mude o sorteio de
// lutas e cenas. As últimas falas ficam em jogo.falasRecentes (para não repetir a mesma fala nem a
// mesma voz), e o progresso dos arcos em jogo.arcos[chave da companion].
import { membrosDaPartida } from './grupo.js';
import { localAtual } from './leitura.js';
import { lugarAtual, chaveDoMundo } from './mundo.js';
import { fatosLembrados, estadoDaMemoria } from './memoria.js';
import { trocarMarcadores } from './textos.js';
import { novaSorte, sortear, sortearDaLista, passouNaChance, hashDoTexto } from './sorte.js';
import { tracosDe, relacaoDoMembro, lacoAtual, mudarLaco } from './relacoes.js';

export const MOMENTOS_DO_SEQUITO = ['abertura', 'sugestao', 'sucesso', 'falha', 'antesDaLuta', 'depoisDaVitoria', 'depoisDaDerrota', 'aliadoCaiu', 'ferida', 'reencontro', 'lembranca', 'conversa'];
// Momentos divididos por uma subchave: a categoria da cena, o tipo de teste, o tipo de reencontro
// ou de lembrança. Na subdivisão, `_todas` vale para qualquer subchave e `geral` é a reserva.
export const SUBCHAVE_DO_MOMENTO = { abertura: 'categoria', sugestao: 'teste', reencontro: 'chave', lembranca: 'chave' };
export const SUBCHAVES_DA_LEMBRANCA = ['geral', 'dela', 'promessa', 'ajuda', 'ofensa'];
export const HUMORES_DO_SEQUITO = ['ferida', 'distante', 'proxima', 'neutra'];
export const MARCADORES_DO_SEQUITO = ['companion', 'contractor', 'outra', 'lugar', 'mundo', 'alvo', 'fato'];
export const ESTADOS_DO_LACO_NA_CONVERSA = ['amigas', 'rivais', 'neutras'];
export const MAX_FALAS_RECENTES = 24;
// Humor: vida abaixo de 40% é ferida (a mesma conta da condição `ferida`); média de amizade e
// confiança abaixo de 25 (ou rivalidade 60+) é distante; média 65+ é próxima.
export const LIMIARES_DO_HUMOR = { vida: 0.4, distante: 25, proxima: 65, rivalidade: 60 };
export const MINIMOS_DOS_ARCOS = [25, 50, 75];

// Quem combina com cada momento, teste e categoria (para quemComenta).
export const TRACOS_DO_MOMENTO = {
  antesDaLuta: ['competitiva', 'orgulhosa', 'seria'],
  depoisDaVitoria: ['alegre', 'competitiva', 'orgulhosa'],
  depoisDaDerrota: ['gentil', 'leal', 'calculista'],
  aliadoCaiu: ['leal', 'gentil'],
  sucesso: ['alegre', 'competitiva'],
  falha: ['gentil', 'calculista', 'seria'],
  reencontro: ['gentil', 'calculista'],
  lembranca: ['leal', 'timida'],
};
export const TRACOS_QUE_SUGEREM = {
  fisico: ['competitiva', 'orgulhosa'],
  combate: ['competitiva', 'seria', 'orgulhosa'],
  social: ['gentil', 'alegre', 'calculista'],
  furtivo: ['calculista', 'timida'],
  tecnico: ['calculista', 'seria'],
  mental: ['calculista', 'seria', 'timida'],
  mistico: ['seria', 'timida', 'gentil'],
  exploracao: ['alegre', 'competitiva'],
  administrativo: ['calculista', 'seria', 'leal'],
};
export const TRACOS_DA_CATEGORIA = {
  exploracao: ['alegre', 'competitiva'],
  encontro: ['gentil', 'alegre'],
  conversa: ['gentil', 'calculista'],
  conflito: ['competitiva', 'seria', 'leal'],
  faccao: ['calculista', 'orgulhosa'],
  calmaria: ['gentil', 'alegre'],
  investigacao: ['calculista', 'seria', 'timida'],
  consequencia: ['seria', 'leal'],
  evento: ['alegre'],
  build: ['calculista', 'competitiva'],
  missao: ['seria', 'leal'],
  campanha: ['seria', 'orgulhosa', 'leal'],
};

function dialogosDosDados(dados) {
  return (dados && dados.jogo && dados.jogo.dialogos) || {};
}

export function estadoDasFalas(jogo) {
  if (!Array.isArray(jogo.falasRecentes)) jogo.falasRecentes = []; // [{ h, quem, dia, f? }]
  if (!jogo.arcos || typeof jogo.arcos !== 'object') jogo.arcos = {}; // chave -> { traco, vistas, dia }
  return jogo;
}

function contractorDaFala(jogo) {
  return String((jogo.build && jogo.build.contractor) || '').trim() || 'Contractor';
}

// Membro completo (com vida e atributos) a partir do membro, de um objeto com chave ou da chave.
function membroDaFala(jogo, dados, membro) {
  if (!membro) return null;
  if (typeof membro === 'object' && membro.atributos && membro.pv != null) return membro;
  const chave = typeof membro === 'string' ? membro : membro.chave;
  return membrosDaPartida(jogo, dados).find((m) => m.chave === chave) || (typeof membro === 'object' ? membro : null);
}

function nomeDe(x) {
  if (!x) return '';
  return typeof x === 'string' ? x : x.nome || '';
}

function hashDaFala(texto) {
  return hashDoTexto(texto).toString(36);
}

// Sorte só desta fala: derivada da sorte da partida, do dia, do período e do que já foi dito.
function sorteDaFala(jogo, extra) {
  const rec = jogo.falasRecentes || [];
  const ultima = rec.length ? rec[rec.length - 1].h : '';
  const base = jogo.sorte && jogo.sorte.s != null ? jogo.sorte.s : 0;
  return novaSorte(hashDoTexto([base, jogo.dia, jogo.periodo || 0, rec.length, ultima, extra].join('|')));
}

function guardarFalaRecente(jogo, h, quem, f = null) {
  estadoDasFalas(jogo);
  const e = { h, quem: quem || '', dia: jogo.dia };
  if (f) e.f = f;
  jogo.falasRecentes.push(e);
  if (jogo.falasRecentes.length > MAX_FALAS_RECENTES) jogo.falasRecentes.splice(0, jogo.falasRecentes.length - MAX_FALAS_RECENTES);
  return e;
}

function falaFoiRecente(jogo, h) {
  return (jogo.falasRecentes || []).some((e) => e.h === h);
}

// A fala só serve se todo marcador dela tiver valor.
function falaCabeNasVariaveis(texto, vars) {
  for (const m of String(texto).matchAll(/\{([a-z]+2?(?:\.[a-z]+)?)\}/g)) {
    const v = vars[m[1]];
    if (v == null || v === '') return false;
  }
  return true;
}

// Escolhe pelos níveis, em ordem: para no primeiro nível que tem uma fala não dita há pouco; se todos
// os níveis só têm falas recentes, fica com a dita há mais tempo. `chaveDe` diz o que conta como
// "a mesma fala".
function escolherSemRepetir(jogo, niveis, sorte, chaveDe = (x) => hashDaFala(x)) {
  const juntas = [];
  for (const nivel of niveis) {
    for (const x of nivel) if (!juntas.includes(x)) juntas.push(x);
    const novas = juntas.filter((x) => !falaFoiRecente(jogo, chaveDe(x)));
    if (novas.length) return sortearDaLista(sorte, novas);
  }
  if (!juntas.length) return null;
  const rec = jogo.falasRecentes || [];
  const idade = (x) => {
    const h = chaveDe(x);
    for (let i = rec.length - 1; i >= 0; i--) if (rec[i].h === h) return rec.length - i;
    return Infinity;
  };
  const maior = Math.max(...juntas.map(idade));
  return sortearDaLista(sorte, juntas.filter((x) => idade(x) === maior));
}

// Um nó de traço: lista (falas sem humor) ou { geral, ferida, distante, proxima, neutra }.
function falasDoNo(no, humor) {
  if (!no) return { humor: [], geral: [] };
  if (Array.isArray(no)) return { humor: [], geral: no };
  const doHumor = humor && humor !== 'neutra' ? no[humor] || [] : [];
  const geral = (no.geral || []).concat(humor === 'neutra' ? no.neutra || [] : []);
  return { humor: doHumor, geral };
}

// Níveis de falas candidatas: traço+humor → traço → padrão+humor → padrão.
function candidatasDaFala(dadosDoMomento, momento, subchave, tracos, humor, vars) {
  const sub = SUBCHAVE_DO_MOMENTO[momento];
  const fontesDe = (k) => (sub ? [dadosDoMomento[k], dadosDoMomento._todas] : [dadosDoMomento]).filter(Boolean);
  const niveisDe = (fontes) => {
    const juntar = (tr, campo) => {
      const out = [];
      for (const t of tr) for (const f of fontes) for (const x of falasDoNo(f[t], humor)[campo]) if (falaCabeNasVariaveis(x, vars)) out.push(x);
      return out;
    };
    return [juntar(tracos, 'humor'), juntar(tracos, 'geral'), juntar(['padrao'], 'humor'), juntar(['padrao'], 'geral')];
  };
  let niveis = niveisDe(fontesDe(sub ? subchave : null));
  if (sub && !niveis.some((n) => n.length)) niveis = niveisDe(fontesDe('geral'));
  return niveis;
}

// ---------------------------------------------------------------------------
// Humor

export function humorDaCompanion(jogo, dados, membro) {
  const m = membroDaFala(jogo, dados, membro);
  if (!m || m.ehContractor) return 'neutra';
  const max = m.atributos && m.atributos.pvMax;
  if (max && m.pv != null && Math.max(0, m.pv) / max < LIMIARES_DO_HUMOR.vida) return 'ferida';
  const r = relacaoDoMembro(jogo, dados, m);
  const media = ((r.amizade || 0) + (r.confianca || 0)) / 2;
  if (media < LIMIARES_DO_HUMOR.distante || (r.rivalidade || 0) >= LIMIARES_DO_HUMOR.rivalidade) return 'distante';
  if (media >= LIMIARES_DO_HUMOR.proxima) return 'proxima';
  return 'neutra';
}

// ---------------------------------------------------------------------------
// Uma fala

function variaveisDaFala(jogo, dados, m, { alvo, outra, fato, ctx } = {}) {
  const local = (ctx && ctx.local) || localAtual(jogo.build);
  const lugar = (ctx && ctx.lugar) || lugarAtual(jogo, dados);
  return {
    companion: m ? m.nome : '',
    contractor: contractorDaFala(jogo),
    mundo: local.mundo || '',
    lugar: lugar ? lugar.nome || '' : '',
    alvo: nomeDe(alvo || (ctx && ctx.alvo)),
    outra: nomeDe(outra),
    fato: fato || '',
  };
}

// Fala de uma companion num momento (MOMENTOS_DO_SEQUITO). Opções: membro (ou chave; sem ele, quem
// comenta é escolhido por quemComenta), chave (subchave do momento), categoria (abertura), teste
// (sugestao), alvo, outra, fato (frase), ctx (contexto do jogo). Devolve { fala, texto } ou null.
export function falaDoSequito(jogo, dados, momento, opcoes = {}) {
  const dl = (dialogosDosDados(dados).momentos || {})[momento];
  if (!dl) return null;
  estadoDasFalas(jogo);
  const { categoria = null, teste = null, ctx = null } = opcoes;
  let m = membroDaFala(jogo, dados, opcoes.membro);
  if (!m) m = quemComenta(jogo, dados, ctx, momento, { teste, categoria, outra: opcoes.outra });
  if (!m || m.ehContractor) return null;
  const subchave = opcoes.chave || (momento === 'abertura' ? categoria : momento === 'sugestao' ? teste : null);
  const vars = variaveisDaFala(jogo, dados, m, opcoes);
  const niveis = candidatasDaFala(dl, momento, subchave, tracosDe(dados, m), humorDaCompanion(jogo, dados, m), vars);
  const escolhida = escolherSemRepetir(jogo, niveis, sorteDaFala(jogo, momento + '|' + m.chave));
  if (!escolhida) return null;
  guardarFalaRecente(jogo, hashDaFala(escolhida), m.chave);
  return { fala: m.nome, texto: trocarMarcadores(escolhida, vars) };
}

// ---------------------------------------------------------------------------
// Quem fala

function temFalaPropria(dados, momento, subchave, tracos) {
  const dl = (dialogosDosDados(dados).momentos || {})[momento];
  if (!dl) return false;
  const nos = SUBCHAVE_DO_MOMENTO[momento] ? [dl[subchave], dl._todas] : [dl];
  return nos.some((no) => no && tracos.some((t) => no[t]));
}

// A companion ativa que mais combina com o momento: traço que combina com o momento, o teste ou a
// categoria; poder (tag) ou habilidade que dá bônus no tipo de teste; ferida, no momento `ferida`.
// Quem falou por último quase nunca fala de novo. opcoes: { teste, categoria, outra, excluir }.
export function quemComenta(jogo, dados, ctx, momento, opcoes = {}) {
  const membros = (ctx && ctx.membros) || membrosDaPartida(jogo, dados);
  const excluir = new Set([].concat(opcoes.excluir || []).map((x) => (typeof x === 'string' ? x : x && x.chave)));
  if (opcoes.outra && typeof opcoes.outra === 'object') excluir.add(opcoes.outra.chave);
  const cands = membros.filter((m) => !m.ehContractor && m.ativo && !m.dedicado && (m.pv == null || m.pv > 0) && !excluir.has(m.chave));
  if (!cands.length) return null;
  const { teste = null, categoria = null } = opcoes;
  const querem = new Set([].concat(TRACOS_DO_MOMENTO[momento] || [], (momento === 'sugestao' && TRACOS_QUE_SUGEREM[teste]) || [], (momento === 'abertura' && TRACOS_DA_CATEGORIA[categoria]) || []));
  const falantes = (jogo.falasRecentes || []).map((e) => e.quem).filter(Boolean);
  const ultimo = falantes[falantes.length - 1];
  const ultimos = falantes.slice(-3);
  const subchave = momento === 'abertura' ? categoria : momento === 'sugestao' ? teste : null;
  const sorte = sorteDaFala(jogo, 'quem|' + momento + '|' + (teste || categoria || ''));
  let melhor = null;
  let pontos = -Infinity;
  for (const m of cands) {
    const tracos = tracosDe(dados, m);
    let p = 1 + Math.min(2, tracos.filter((t) => querem.has(t)).length) * 2;
    if (teste) p += 1.5 * Math.max(0, (m.bonusTeste && m.bonusTeste[teste]) || 0);
    if (temFalaPropria(dados, momento, subchave, tracos)) p += 0.5;
    if (momento === 'ferida' && m.atributos && m.atributos.pvMax) p += 3 * (1 - Math.max(0, m.pv) / m.atributos.pvMax);
    if (cands.length > 1 && m.chave === ultimo) p *= 0.1;
    else if (ultimos.includes(m.chave)) p *= 0.5;
    p += sortear(sorte) * 0.01; // desempate
    if (p > pontos) {
      pontos = p;
      melhor = m;
    }
  }
  return melhor;
}

// ---------------------------------------------------------------------------
// Conversa entre duas companions

function estadoDoLacoNaConversa(l) {
  if (l.rivalidade >= 40 && l.rivalidade >= l.amizade) return 'rivais';
  if (l.amizade >= 50) return 'amigas';
  return 'neutras';
}

// Duas a quatro falas alternadas entre a e b, pelo estado do laço (amigas, rivais, neutras) e, quando
// há, pela combinação de traços. Um diálogo com `laco` mexe pouco no laço (aplicar: false não mexe).
export function conversaEntreCompanions(jogo, dados, a, b, { aplicar = true } = {}) {
  const A = membroDaFala(jogo, dados, a);
  const B = membroDaFala(jogo, dados, b);
  if (!A || !B || A.chave === B.chave || A.ehContractor || B.ehContractor) return [];
  estadoDasFalas(jogo);
  const estado = estadoDoLacoNaConversa(lacoAtual(jogo, A, B));
  const lista = (dialogosDosDados(dados).conversaEntreDuas || {})[estado] || [];
  const tA = tracosDe(dados, A);
  const tB = tracosDe(dados, B);
  const casa = (tr, x, y) => (tr[0] == null || x.includes(tr[0])) && (tr[1] == null || y.includes(tr[1]));
  const porNivel = [[], [], []]; // 2 traços batem, 1 traço bate, diálogo genérico
  for (const d of lista) {
    const tr = d.tracos || null;
    if (!tr) {
      porNivel[2].push({ d, troca: false });
      continue;
    }
    const n = 2 - tr.filter((t) => t != null).length;
    if (casa(tr, tA, tB)) porNivel[n].push({ d, troca: false });
    else if (casa(tr, tB, tA)) porNivel[n].push({ d, troca: true });
  }
  const chaveDe = (x) => hashDaFala(x.d.falas[0].texto + '|' + estado);
  const escolhido = escolherSemRepetir(jogo, porNivel, sorteDaFala(jogo, 'duas|' + A.chave + '|' + B.chave), chaveDe);
  if (!escolhido) return [];
  const [p, q] = escolhido.troca ? [B, A] : [A, B];
  const base = variaveisDaFala(jogo, dados, null);
  const falas = escolhido.d.falas.map((f) => {
    const quem = f.fala === 'a' ? p : q;
    const outra = f.fala === 'a' ? q : p;
    return { fala: quem.nome, texto: trocarMarcadores(f.texto, { ...base, companion: quem.nome, outra: outra.nome }) };
  });
  if (aplicar && escolhido.d.laco) mudarLaco(jogo, A, B, escolhido.d.laco);
  guardarFalaRecente(jogo, chaveDe(escolhido), p.chave);
  return falas;
}

// ---------------------------------------------------------------------------
// Lembranças: a companion comenta um fato da memória.

function textoDoFatoNaFala(texto) {
  const t = String(texto || '').trim();
  if (!t) return '';
  return /[.!?…]$/.test(t) ? t : t + '.';
}

function tipoDaLembranca(f, m) {
  if (f.tipo === 'promessa') return 'promessa';
  if ((f.pessoas || []).includes(m.chave) && ['ferimento', 'derrota'].includes(f.tipo)) return 'dela';
  if (['ajuda', 'resgate', 'alianca'].includes(f.tipo)) return 'ajuda';
  if (['ofensa', 'traicao', 'inimizade', 'abandono'].includes(f.tipo)) return 'ofensa';
  return 'geral';
}

// Fatos que valem uma lembrança, do mais forte ao mais fraco: promessas em aberto, o que aconteceu
// com ela (até os de peso 1, como a luta em que caiu) e os fatos de peso 2 ou mais; os do mundo
// atual na frente. Fatos citados há pouco ficam de fora.
function fatoParaLembrar(jogo, m, ctx, sorte) {
  const local = (ctx && ctx.local) || localAtual(jogo.build);
  const mundo = chaveDoMundo(local);
  const citados = new Set((jogo.falasRecentes || []).map((e) => e.f).filter(Boolean));
  const cands = [];
  for (const p of estadoDaMemoria(jogo).promessas) {
    if (p.situacao !== 'aberta' || citados.has('p:' + p.id)) continue;
    cands.push({ id: 'p:' + p.id, tipo: 'promessa', texto: p.texto, pessoas: p.pessoa ? [p.pessoa.chave] : [], mundo: p.mundo, dia: p.feitaEm, peso: 2, promessa: true });
  }
  for (const f of fatosLembrados(jogo, { limite: 120 })) {
    if (f.tipo === 'promessa' || citados.has(f.id)) continue;
    const dela = (f.pessoas || []).includes(m.chave);
    if (f.peso < 2 && !dela) continue;
    cands.push(f);
  }
  if (!cands.length) return null;
  const pontos = (f) => {
    let p = f.peso || 1;
    if ((f.pessoas || []).includes(m.chave)) p += 4;
    if (f.promessa) p += 3;
    if (f.mundo === mundo) p += 3;
    p += Math.max(0, 2 - (jogo.dia - (f.dia || 0)) / 10);
    return p;
  };
  const ordenados = cands.map((f) => [f, pontos(f)]).sort((x, y) => y[1] - x[1]);
  const topo = ordenados.filter(([, p]) => p >= ordenados[0][1] - 1).slice(0, 3).map(([f]) => f);
  return sortearDaLista(sorte, topo);
}

// Fala que cita um fato da memória ({fato}). Devolve { fala, texto } ou null (nada para lembrar).
export function lembrancaDoSequito(jogo, dados, membro, ctx = null) {
  const m = membroDaFala(jogo, dados, membro);
  if (!m || m.ehContractor) return null;
  estadoDasFalas(jogo);
  const f = fatoParaLembrar(jogo, m, ctx, sorteDaFala(jogo, 'lembranca|' + m.chave));
  if (!f) return null;
  const fala = falaDoSequito(jogo, dados, 'lembranca', { membro: m, chave: tipoDaLembranca(f, m), fato: textoDoFatoNaFala(f.texto), ctx });
  if (fala) jogo.falasRecentes[jogo.falasRecentes.length - 1].f = f.id;
  return fala;
}

// O que a companion diz numa conversa com o contractor quando não há etapa de arco: ferida ou
// distante, fala do humor; senão, metade das vezes uma lembrança (se houver o que lembrar).
export function falaDeConversa(jogo, dados, membro, ctx = null) {
  const m = membroDaFala(jogo, dados, membro);
  if (!m || m.ehContractor) return null;
  estadoDasFalas(jogo);
  const humor = humorDaCompanion(jogo, dados, m);
  if (humor !== 'ferida' && humor !== 'distante' && passouNaChance(sorteDaFala(jogo, 'conversa|' + m.chave), 0.5)) {
    const l = lembrancaDoSequito(jogo, dados, m, ctx);
    if (l) return l;
  }
  return falaDoSequito(jogo, dados, 'conversa', { membro: m, ctx });
}

// ---------------------------------------------------------------------------
// Arcos: três etapas por traço, destravadas pela média de amizade e confiança (25, 50, 75).

function tracoDoArco(dados, m) {
  const arcos = dialogosDosDados(dados).arcos || {};
  return tracosDe(dados, m).find((t) => Array.isArray(arcos[t]) && arcos[t].length) || 'padrao';
}

// A próxima etapa destravada e ainda não vista: { traco, etapa (1 a 3), titulo, relacao, falas }, ou
// null. Marca como vista (marcar: false só olha). A mudança de relação fica para quem chama
// (relacoes.js → conversar aplica).
export function etapaDeArco(jogo, dados, membro, { marcar = true } = {}) {
  const m = membroDaFala(jogo, dados, membro);
  if (!m || m.ehContractor) return null;
  const arcos = dialogosDosDados(dados).arcos || {};
  estadoDasFalas(jogo);
  const ja = jogo.arcos[m.chave];
  const traco = ja && Array.isArray(arcos[ja.traco]) ? ja.traco : tracoDoArco(dados, m);
  const etapas = arcos[traco] || [];
  const vistas = ja ? ja.vistas || 0 : 0;
  if (vistas >= etapas.length) return null;
  const minimos = arcos.minimos || MINIMOS_DOS_ARCOS;
  const minimo = minimos[Math.min(vistas, minimos.length - 1)];
  const r = relacaoDoMembro(jogo, dados, m);
  if (((r.amizade || 0) + (r.confianca || 0)) / 2 < minimo) return null;
  const e = etapas[vistas];
  const contractor = contractorDaFala(jogo);
  const vars = variaveisDaFala(jogo, dados, m);
  const falas = (e.falas || []).map((f) => ({ fala: f.fala === 'contractor' ? contractor : m.nome, texto: trocarMarcadores(f.texto, vars) }));
  if (marcar) jogo.arcos[m.chave] = { traco, vistas: vistas + 1, dia: jogo.dia };
  return { traco, etapa: vistas + 1, titulo: e.titulo || '', relacao: { ...(e.relacao || {}) }, falas };
}
