// A partida: criar a partir da build, as ações da base, a loja, o combate das situações,
// a viagem e a exportação. Puro: sem DOM. A interface (interface.js) só chama estas funções.
import { normalizarNome, calcular, precoDoTier, normalizarTier, ehTierImaginario } from '../vendor/builder/fonte/motor.js';
import { importarEConferir, exportarTexto } from '../vendor/builder/fonte/texto.js';
import { pareceCodigoDaBuild, lerCodigoDaBuild } from '../vendor/builder/fonte/saves.js';
import { pareceTextoDoInteractive, importarDoInteractive } from '../vendor/builder/fonte/interactive.js';
import { novaSorte } from './sorte.js';
import { pareceBuildCurta, lerBuildCurta } from './build-curta.js';
import { FORMATO_PARTIDA, VERSAO_JOGO, VERSAO_DO_FORMATO, PERIODOS } from './regras.js';
import { resultadoDaBuild, localAtual } from './leitura.js';
import { membrosDaPartida, efeitosDoGrupo, curarGrupo, darExperiencia, estadoDoMembro, marcarAtivo } from './grupo.js';
import { novoCombate, avancar, agir, lutarAutomatico, experienciaDoCombate } from './combate.js';
import { resolverInimigos } from './inimigos.js';
import { venderCompanion, simularCompra, comprarOpcao, simularCompraDePessoa, comprarPessoa, estaNaBuild } from './escrita.js';
import { atualizarOfertas, aceitarMissao, abandonarMissao, conferirPrazos, registrarEvento } from './missoes.js';
import { avancarPortal, viajar, fecharPortal } from './viagem.js';
import {
  contextoDoJogo, anotar, sortearSituacao, iniciarSituacao, acharSituacao, escolher, aplicarRamo, capturar,
  mensagensDeEventos, variaveisDeExpressao, aplicarEfeito,
} from './situacoes.js';
import { mapaDoMundo, lugarAtual, mudarDeLugar, chaveDoMundo, periodoAtual, lugarInicial } from './mundo.js';
import { capituloAtual, comecarCapitulo, conferirCampanha, situacaoDoCapitulo } from './campanha.js';
import { paragrafos, variaveisDoTexto } from './textos.js';

export class ErroDaPartida extends Error {}

// ---------------------------------------------------------------------------
// Ler a build colada

// Aceita o texto wcb/1, o código WCB1./WCB0., o texto curto do Builder ("Copiar build") e o
// texto do Waifu Catalog Interactive.
export async function lerBuild(texto, dados) {
  const t = String(texto || '').trim();
  if (!t) throw new ErroDaPartida('Cole o texto da build.');
  if (pareceCodigoDaBuild(t)) {
    const estado = await lerCodigoDaBuild(t);
    const r = calcular(estado, dados);
    return { estado, avisos: r.avisos || [], origem: 'código da build' };
  }
  if (t.replace(/^﻿/, '').startsWith('WAIFU CATALOG BUILD')) {
    const { estado, avisos } = importarEConferir(t, dados);
    return { estado, avisos, origem: 'texto do Builder' };
  }
  if (pareceBuildCurta(t)) {
    const { estado, avisos } = lerBuildCurta(t, dados);
    return { estado, avisos, origem: 'texto curto do Builder' };
  }
  if (pareceTextoDoInteractive(t)) {
    const r = importarDoInteractive(t, dados);
    if (r.erro) throw new ErroDaPartida('Não reconheci nada de build nesse texto do Interactive.');
    const avisos = (r.avisos || []).map((a) => (typeof a === 'string' ? { etiqueta: 'AVISO', texto: a } : a));
    for (const f of r.fora || []) avisos.push({ etiqueta: 'AVISO', texto: 'Fora da conversão: ' + (f.texto || '') + (f.motivo ? ' (' + f.motivo + ')' : '') });
    return { estado: r.estado, avisos, origem: 'texto do Interactive' };
  }
  throw new ErroDaPartida('Não reconheci a build. Cole o texto completo do Builder (começa com "WAIFU CATALOG BUILD") ou o código WCB1.');
}

// ---------------------------------------------------------------------------
// Partida nova

export function novaPartida(estado, dados, { semente = Date.now() >>> 0, agora = new Date() } = {}) {
  const build = JSON.parse(JSON.stringify(estado));
  delete build.desconhecidas;
  build.chargenEncerrado = true;
  for (const k of ['compras', 'companions', 'missoes', 'emprestimos', 'ajustes', 'mundosVisitados', 'intensity']) if (!Array.isArray(build[k])) build[k] = [];
  if (!build.tagsPessoas) build.tagsPessoas = {};
  const jogo = {
    formato: FORMATO_PARTIDA,
    versaoJogo: VERSAO_JOGO,
    id: 'p' + agora.getTime().toString(36) + (semente % 1296).toString(36),
    criadaEm: agora.toISOString(),
    atualizadaEm: agora.toISOString(),
    semente,
    sorte: novaSorte(semente),
    versaoDoFormato: VERSAO_DO_FORMATO,
    build,
    dia: 1,
    periodo: 0, // índice em PERIODOS
    diasPendentes: 0,
    membros: {},
    relacoes: {},
    flags: {}, // por mundo: { chaveDoMundo: { flag: valor } }
    lugares: {}, // por mundo: lugar atual
    campanhas: {}, // por mundo: { id, capitulo, concluida }
    vistas: {},
    unicas: {},
    missoes: [],
    ofertas: [],
    diaOfertas: 0,
    contadorMissoes: 0,
    portal: { progresso: {}, aberto: null },
    diario: [],
    cena: null,
    estatisticas: { lutas: 0, vitorias: 0, derrotas: 0, capturas: 0, situacoes: 0 },
  };
  const ctx = contextoDoJogo(jogo, dados);
  anotar(jogo, (build.contractor || 'O contractor') + ' começa a jornada em ' + ctx.local.mundo + (ctx.local.condicao ? ' (' + ctx.local.condicao + ')' : '') + ', em ' + ctx.lugar.nome + '.');
  atualizarOfertas(ctx, efeitosDoGrupo(jogo, dados).missao, { forcar: true });
  return jogo;
}

// Partida gravada por uma versão anterior: põe os campos novos sem perder nada.
//   formato 1 → 2: flags passam a ser por mundo (as antigas ficam no mundo atual), e o dia ganha
//   períodos e lugares.
export function migrarPartida(jogo) {
  if ((jogo.versaoDoFormato || 1) >= VERSAO_DO_FORMATO) return jogo;
  const chave = chaveDoMundo(localAtual(jogo.build));
  const antigas = jogo.flags || {};
  const soValores = Object.values(antigas).every((v) => typeof v !== 'object');
  jogo.flags = soValores && Object.keys(antigas).length ? { [chave]: antigas } : soValores ? {} : antigas;
  jogo.periodo = Math.min(PERIODOS.length - 1, jogo.acoesNoDia || 0);
  delete jogo.acoesNoDia;
  jogo.lugares = jogo.lugares || {};
  jogo.campanhas = jogo.campanhas || {};
  jogo.versaoDoFormato = VERSAO_DO_FORMATO;
  return jogo;
}

export function nomeDaPartida(jogo) {
  const l = localAtual(jogo.build);
  return (jogo.build.contractor || 'Contractor') + ' — ' + l.mundo + ', dia ' + jogo.dia;
}

// A história deste mundo, para a tela: capítulo, objetivo e onde acontece.
export function resumoDaHistoria(jogo, dados) {
  const ctx = contextoDoJogo(jogo, dados);
  const c = capituloAtual(ctx);
  if (!c) return null;
  const vars = variaveisDoTexto(ctx);
  if (!c.capitulo) return { titulo: c.campanha.titulo, concluida: true, fim: paragrafos(c.campanha.fim || '', vars, ctx), total: c.total };
  return {
    titulo: c.campanha.titulo,
    concluida: false,
    numero: c.indice + 1,
    total: c.total,
    capitulo: c.capitulo.titulo,
    objetivo: paragrafos(c.capitulo.objetivo, vars, ctx),
    lugares: c.lugares.map((l) => ({ id: l.id, nome: l.nome })),
    aqui: c.aqui,
    podeSeguir: !!situacaoDoCapitulo(ctx),
    periodoCerto: c.capitulo.periodo || null,
  };
}

// ---------------------------------------------------------------------------
// Base

export function resumoDaBase(jogo, dados) {
  const ctx = contextoDoJogo(jogo, dados);
  const g = efeitosDoGrupo(jogo, dados);
  return {
    contractor: jogo.build.contractor || 'Contractor',
    local: ctx.local,
    lugar: ctx.lugar,
    lugares: ctx.mapa.lugares,
    mapaGenerico: !!ctx.mapa.generico,
    dia: jogo.dia,
    periodo: ctx.periodo,
    creditos: ctx.r.conferencia.saldoFinal,
    divida: ctx.r.conferencia.divida,
    intensity: ctx.r.resumo.intensity,
    membros: ctx.membros,
    grupo: g,
    portal: jogo.portal.aberto,
    progressoPortal: g.viagem.includes('portal') ? (jogo.portal.progresso || {})[normalizarNome(ctx.local.mundo) + '|' + normalizarNome(ctx.local.condicao || '')] || 0 : null,
    missoesAtivas: jogo.missoes.filter((m) => m.situacao === 'andamento'),
  };
}

function passarDia(jogo, dados, { dias = 1, cura = 30 } = {}) {
  const msgs = [];
  for (let i = 0; i < dias; i++) {
    jogo.dia++;
    curarGrupo(jogo, dados, cura);
  }
  jogo.periodo = 0;
  if (jogo.portal.aberto && jogo.portal.aberto.motivo === 'portal') {
    fecharPortal(jogo);
    msgs.push('O portal do Exit Stage Left se fechou.');
  }
  for (const m of conferirPrazos(jogo)) {
    msgs.push('Missão falhou no prazo: ' + m.titulo + '.');
    anotar(jogo, 'Missão falhou no prazo: ' + m.titulo + '.');
  }
  atualizarOfertas(contextoDoJogo(jogo, dados), efeitosDoGrupo(jogo, dados).missao);
  return msgs;
}

// O período passa; depois da noite, um dia novo (com o descanso natural). Devolve as mensagens.
function passarPeriodo(jogo, dados) {
  jogo.periodo = (jogo.periodo || 0) + 1;
  if (jogo.periodo < PERIODOS.length) return [];
  return ['A noite passa. Um dia novo começa.'].concat(passarDia(jogo, dados, { cura: 30 + efeitosDoGrupo(jogo, dados).descanso }));
}

// Dormir até a manhã seguinte, com cura completa.
export function descansar(jogo, dados) {
  if (jogo.cena) throw new ErroDaPartida('Termine a cena antes de descansar.');
  const msgs = passarDia(jogo, dados, { cura: 100 });
  anotar(jogo, 'O grupo descansa em ' + lugarAtual(jogo, dados).nome + '.');
  return ['O grupo descansa até a manhã seguinte e acorda inteiro.'].concat(msgs);
}

// Ir a outro lugar do mundo atual: gasta um período.
export function irPara(jogo, dados, id) {
  if (jogo.cena) throw new ErroDaPartida('Termine a cena antes de sair daqui.');
  const atual = lugarAtual(jogo, dados);
  if (atual.id === id) return [];
  const destino = mudarDeLugar(jogo, dados, id);
  if (!destino) throw new ErroDaPartida('Esse lugar não existe neste mundo.');
  anotar(jogo, 'O grupo vai de ' + atual.nome + ' para ' + destino.nome + '.');
  return ['O grupo chega a ' + destino.nome + '.'].concat(passarPeriodo(jogo, dados));
}

// Seguir a história: começa o capítulo atual, se ele acontece aqui e agora.
export function seguirHistoria(jogo, dados) {
  if (jogo.cena) throw new ErroDaPartida('Já há uma cena em andamento.');
  const ctx = contextoDoJogo(jogo, dados);
  const cena = comecarCapitulo(ctx);
  if (!cena) throw new ErroDaPartida('A história não continua aqui agora.');
  cena.gastaPeriodo = true;
  return cena;
}

export function explorar(jogo, dados) {
  if (jogo.cena) throw new ErroDaPartida('Já há uma cena em andamento.');
  const ctx = contextoDoJogo(jogo, dados);
  const g = efeitosDoGrupo(jogo, dados);
  const avisos = [];
  const portal = avancarPortal(jogo, ctx, g);
  if (portal) {
    avisos.push(portal);
    anotar(jogo, portal);
  }
  avisos.push(...mensagensDeEventos(ctx, registrarEvento(jogo, { tipo: 'exploracao', local: ctx.local.mundo })));
  let cena = sortearSituacao(ctx);
  if (!cena) {
    const vars = variaveisDoTexto(ctx);
    cena = jogo.cena = {
      tipo: 'situacao',
      id: null,
      titulo: 'Sem novidades',
      fase: 'resultado',
      paragrafos: paragrafos(ctx.lugar.calmo || 'Nada de especial acontece em {lugar} {periodo}.', vars, ctx),
      mudancas: [],
    };
  }
  cena.avisos = avisos.concat(cena.avisos || []);
  cena.gastaPeriodo = true;
  return cena;
}

// Começa uma situação específica (para testes e para quem escreve conteúdo).
export function comecarSituacao(jogo, dados, id) {
  const sit = acharSituacao(dados, id);
  if (!sit) throw new ErroDaPartida('Situação desconhecida: ' + id);
  return iniciarSituacao(contextoDoJogo(jogo, dados), sit);
}

export function escolherNaCena(jogo, dados, indice) {
  if (!jogo.cena || jogo.cena.tipo !== 'situacao' || jogo.cena.fase !== 'escolha') throw new ErroDaPartida('Não há escolha a fazer agora.');
  return escolher(contextoDoJogo(jogo, dados), indice);
}

// Depois do resultado: começa o combate pendente, segue para a próxima situação ou volta à base.
export function continuar(jogo, dados) {
  const cena = jogo.cena;
  if (!cena) return null;
  if (cena.tipo === 'combate') return cena;
  if (cena.fase === 'escolha') return cena;
  const p = cena.pendente;
  if (p && p.tipo === 'combate') return comecarCombate(jogo, dados, cena, p.combate);
  if (p && p.tipo === 'seguir') {
    const sit = acharSituacao(dados, p.id);
    jogo.cena = null;
    if (sit) {
      const ctx = contextoDoJogo(jogo, dados, cena.alvo);
      const nova = iniciarSituacaoComAlvo(ctx, sit, cena.alvo);
      if (nova) {
        // Uma cena encadeada continua no mesmo período.
        nova.gastaPeriodo = cena.gastaPeriodo;
        if (cena.capitulo) nova.capitulo = cena.capitulo;
        return nova;
      }
    }
  }
  jogo.cena = null;
  // A história avança antes de o tempo passar: o capítulo acabou nesta cena.
  const msgs = conferirCampanha(contextoDoJogo(jogo, dados));
  if (jogo.diasPendentes > 0) {
    msgs.push(...passarDia(jogo, dados, { dias: jogo.diasPendentes }));
    jogo.diasPendentes = 0;
  } else if (cena.gastaPeriodo) {
    msgs.push(...passarPeriodo(jogo, dados));
  }
  return { tipo: 'base', mensagens: msgs };
}

// Situação encadeada mantém o alvo da anterior, a menos que ela sorteie um alvo próprio.
function iniciarSituacaoComAlvo(ctx, sit, alvo) {
  return iniciarSituacao(ctx, sit, alvo);
}

// ---------------------------------------------------------------------------
// Combate

function comecarCombate(jogo, dados, cena, spec) {
  const ctx = contextoDoJogo(jogo, dados, cena.alvo);
  const inimigos = resolverInimigos(spec.inimigos, ctx, variaveisDeExpressao(ctx));
  const retorno = { vitoria: spec.vitoria, derrota: spec.derrota, fuga: spec.fuga, captura: spec.captura };
  if (!inimigos.length) {
    jogo.cena = { tipo: 'situacao', id: cena.id, titulo: cena.titulo, alvo: cena.alvo, fase: 'resultado', gastaPeriodo: cena.gastaPeriodo, capitulo: cena.capitulo };
    aplicarRamo(ctx, retorno.vitoria || { texto: ['Não há ninguém para enfrentar.'] });
    return jogo.cena;
  }
  const grupo = ctx.membros.filter((m) => m.ativo).map((m) => ({ ...m, pv: Math.max(1, m.pv) }));
  const g = efeitosDoGrupo(jogo, dados);
  const combate = novoCombate({ grupo, inimigos, defesas: g.defesas, meiosDeCaptura: g.captura, podeFugir: spec.podeFugir !== false, bonusFuga: g.fuga });
  jogo.cena = { tipo: 'combate', id: cena.id, titulo: cena.titulo, alvo: cena.alvo, companion: cena.companion, combate, retorno, gastaPeriodo: cena.gastaPeriodo, capitulo: cena.capitulo };
  jogo.estatisticas.lutas++;
  avancar(combate, dados, jogo.sorte);
  if (combate.fim) return terminarCombate(jogo, dados);
  return jogo.cena;
}

export function acaoNoCombate(jogo, dados, escolha) {
  const cena = jogo.cena;
  if (!cena || cena.tipo !== 'combate') throw new ErroDaPartida('Não há combate agora.');
  agir(cena.combate, escolha, dados, jogo.sorte);
  if (cena.combate.fim) return terminarCombate(jogo, dados);
  return cena;
}

export function combateAutomatico(jogo, dados) {
  const cena = jogo.cena;
  if (!cena || cena.tipo !== 'combate') throw new ErroDaPartida('Não há combate agora.');
  lutarAutomatico(cena.combate, dados, jogo.sorte);
  return terminarCombate(jogo, dados);
}

const RAMOS_PADRAO = {
  vitoria: { texto: ['A luta termina com o grupo de pé.'] },
  derrota: { texto: ['O grupo é derrotado e recua para se recuperar. Um dia inteiro se perde nisso.'] },
  fuga: { texto: ['O grupo escapa.'] },
};

function terminarCombate(jogo, dados) {
  const cena = jogo.cena;
  const c = cena.combate;
  const fim = c.fim;
  const resumo = [];
  // Vida de volta para os membros
  for (const x of c.combatentes) {
    if (x.lado !== 'grupo' || !x.chave) continue;
    const est = estadoDoMembro(jogo, x.chave);
    est.pv = x.fora || fim === 'derrota' ? 1 : x.pv;
  }
  const ctx = contextoDoJogo(jogo, dados, cena.alvo);
  for (const cap of c.capturados) resumo.push(...capturar(ctx, cap.ref || cap, 'cede à captura'));
  if (fim === 'vitoria') {
    jogo.estatisticas.vitorias++;
    const vivos = c.combatentes.filter((x) => x.lado === 'grupo' && !x.fora && x.chave);
    const xp = experienciaDoCombate(c);
    if (xp > 0) {
      resumo.push('+' + xp + ' de experiência.');
      resumo.push(...darExperiencia(jogo, vivos.map((x) => x.chave), xp, Object.fromEntries(vivos.map((x) => [x.chave, x.nome]))));
    }
    // Lures como Zenryoku Zenkai: quem é vencido em combate ganha afinidade pelo grupo.
    const g = efeitosDoGrupo(jogo, dados);
    if (g.afinidadeDerrota > 0) {
      for (const d of c.derrotados) {
        if (!d.ref || !d.ref.capturavel) continue;
        const cenaTmp = { titulo: cena.titulo, mudancas: [] };
        aplicarEfeito(contextoDoJogo(jogo, dados, d.ref), { afinidade: { valor: g.afinidadeDerrota, nome: d.ref.nome, obra: d.ref.obra } }, cenaTmp);
        resumo.push(...cenaTmp.mudancas);
      }
    }
    const tierMax = Math.max(0, ...c.combatentes.filter((x) => x.lado === 'inimigos').map((x) => x.tier));
    resumo.push(...mensagensDeEventos(ctx, registrarEvento(jogo, { tipo: 'vitoria', tierMax, local: ctx.local.mundo })));
  } else if (fim === 'derrota') {
    jogo.estatisticas.derrotas++;
    jogo.diasPendentes = (jogo.diasPendentes || 0) + 1;
  }
  // Quem capturou o alvo usa o ramo `captura`, se a situação tiver um; senão, o da vitória.
  const capturouAlvo = cena.alvo && c.capturados.some((x) => x.ref && x.ref.chave === cena.alvo.chave);
  const ramos = cena.retorno || {};
  const ramo = (capturouAlvo && ramos.captura) || ramos[fim] || RAMOS_PADRAO[fim] || RAMOS_PADRAO.fuga;
  jogo.cena = {
    tipo: 'situacao',
    id: cena.id,
    titulo: cena.titulo,
    alvo: cena.alvo,
    companion: cena.companion,
    fase: 'resultado',
    extras: [],
    logDoCombate: c.log.slice(-12),
    fimDoCombate: fim,
    gastaPeriodo: cena.gastaPeriodo,
    capitulo: cena.capitulo,
  };
  const ctxFim = { ...contextoDoJogo(jogo, dados, cena.alvo), companion: cena.companion || null };
  aplicarRamo(ctxFim, ramo);
  jogo.cena.mudancas = resumo.concat(jogo.cena.mudancas);
  anotar(jogo, cena.titulo + ': luta (' + ({ vitoria: 'vitória', derrota: 'derrota', fuga: 'fuga' }[fim] || fim) + ')' + (resumo.length ? ' — ' + resumo.join('; ') : ''));
  return jogo.cena;
}

// ---------------------------------------------------------------------------
// Séquito

export function alternarAtivo(jogo, dados, chave) {
  const m = membrosDaPartida(jogo, dados).find((x) => x.chave === chave);
  if (!m) return false;
  return marcarAtivo(jogo, dados, chave, !m.ativo);
}

export function venderMembro(jogo, dados, chave) {
  if (jogo.cena) throw new ErroDaPartida('Termine a cena antes de vender alguém.');
  const r = venderCompanion(jogo, dados, chave);
  if (r.ok) anotar(jogo, 'Venda para a Company: ' + r.nome + (r.ganho > 0 ? ' (+' + r.ganho + ' créditos).' : '.'));
  return r;
}

// ---------------------------------------------------------------------------
// Loja da Company

const CATEGORIAS_FORA_DA_LOJA = new Set(['intensity', 'origens']);
const CUSTOS_DA_LOJA = new Set(['fixo', 'gratis', 'sequencia', 'porCompra', 'porEscolha']);

export function categoriasDaLoja(dados) {
  return Object.entries(dados.categorias)
    .filter(([id]) => !CATEGORIAS_FORA_DA_LOJA.has(id))
    .map(([id, c]) => ({ id, titulo: c.titulo }));
}

function precoDeLista(op, q) {
  const c = op.custo || {};
  if (c.tipo === 'fixo') return c.valor;
  if (c.tipo === 'gratis') return 0;
  if (c.tipo === 'porCompra' || c.tipo === 'sequencia') {
    const v = c.valores || [];
    return v[Math.min(q, v.length - 1)];
  }
  return null;
}

export function opcoesDaLoja(jogo, dados, categoria, busca = '') {
  const r = resultadoDaBuild(jogo, dados);
  const mapa = (dados.jogo && dados.jogo.efeitos && dados.jogo.efeitos.opcoes) || {};
  const q = normalizarNome(busca);
  const cats = categoria ? [categoria] : Object.keys(dados.categorias).filter((c) => !CATEGORIAS_FORA_DA_LOJA.has(c));
  const out = [];
  for (const cat of cats) {
    if (CATEGORIAS_FORA_DA_LOJA.has(cat) || !dados.categorias[cat]) continue;
    for (const op of dados.categorias[cat].opcoes) {
      if (op.soNaCriacao) continue;
      const c = op.custo || {};
      if (!CUSTOS_DA_LOJA.has(c.tipo) || c.moeda === 'IMG') continue;
      if (q && !normalizarNome(op.nome + ' ' + (op.resumo || '')).includes(q)) continue;
      const possui = (r.posse && r.posse[op.id]) || 0;
      const max = op.repeticao && op.repeticao.max != null ? op.repeticao.max : 1;
      out.push({
        id: op.id,
        nome: op.nome,
        categoria: cat,
        resumo: op.resumo || '',
        efeitoNoJogo: mapa[op.id] ? mapa[op.id].descricao : '',
        precoDeLista: precoDeLista(op, possui),
        possui,
        max,
        esgotada: possui >= max && !(op.escolha && op.escolha.multipla),
        escolha: op.escolha || null,
      });
    }
  }
  return out;
}

export function precoNaLoja(jogo, dados, id, escolha) {
  return simularCompra(jogo, dados, id, escolha);
}

export function comprarNaLoja(jogo, dados, id, escolha) {
  if (jogo.cena) throw new ErroDaPartida('Termine a cena antes de comprar.');
  const r = comprarOpcao(jogo, dados, id, escolha);
  if (r.ok) {
    const op = Object.values(dados.categorias).flatMap((c) => c.opcoes).find((o) => o.id === id);
    anotar(jogo, 'Compra na Company: ' + (op ? op.nome : id) + (escolha ? ' [' + [].concat(escolha).join(', ') + ']' : '') + ' (' + r.custo + ' créditos).');
  }
  return r;
}

// Pessoas do banco para comprar: busca por nome ou obra.
export function buscarPessoas(jogo, dados, busca, limite = 30) {
  const q = normalizarNome(busca);
  if (q.length < 2) return [];
  const banco = dados.banco;
  const out = [];
  for (const p of banco.personagens) {
    const obra = banco.obras[p[1]] || '';
    if (!normalizarNome(p[0] + ' ' + obra).includes(q)) continue;
    const t = normalizarTier(p[3]);
    if (t == null || ehTierImaginario(t)) continue;
    const preco = precoDoTier(dados.economia, t);
    out.push({ nome: p[0], obra, sub: p[2] || '', tier: t, preco: preco ? preco.creditos : null, naBuild: estaNaBuild(jogo, p[0], obra) });
    if (out.length >= limite) break;
  }
  return out;
}

export function precoDePessoa(jogo, dados, pessoa) {
  return simularCompraDePessoa(jogo, dados, pessoa);
}

export function comprarPessoaDoBanco(jogo, dados, pessoa) {
  if (jogo.cena) throw new ErroDaPartida('Termine a cena antes de comprar.');
  const r = comprarPessoa(jogo, dados, pessoa);
  if (r.ok) anotar(jogo, 'Compra na Company: ' + pessoa.nome + ' (tier ' + pessoa.tier + ', ' + r.custo + ' créditos).');
  return r;
}

// ---------------------------------------------------------------------------
// Missões e viagem

export function ofertasDeMissao(jogo, dados) {
  return atualizarOfertas(contextoDoJogo(jogo, dados), efeitosDoGrupo(jogo, dados).missao);
}

export function aceitarOferta(jogo, id) {
  const r = aceitarMissao(jogo, id);
  if (r.ok) anotar(jogo, 'Missão aceita: ' + r.missao.titulo + '.');
  return r;
}

export function desistirDaMissao(jogo, id) {
  const m = jogo.missoes.find((x) => x.id === id);
  const ok = abandonarMissao(jogo, id);
  if (ok) anotar(jogo, 'Missão abandonada: ' + m.titulo + '.');
  return ok;
}

export function viajarPeloPortal(jogo, dados, indice) {
  if (jogo.cena) throw new ErroDaPartida('Termine a cena antes de viajar.');
  const destino = viajar(jogo, indice);
  if (!destino) return null;
  anotar(jogo, 'Viagem para ' + destino.mundo + (destino.condicao ? ' (' + destino.condicao + ')' : '') + ', DR ' + destino.dr + '.');
  atualizarOfertas(contextoDoJogo(jogo, dados), efeitosDoGrupo(jogo, dados).missao, { forcar: true });
  return destino;
}

export function ficarNoMundo(jogo) {
  fecharPortal(jogo);
  anotar(jogo, 'O grupo decide ficar.');
}

// ---------------------------------------------------------------------------
// Exportar

export function exportarBuild(jogo, dados) {
  return exportarTexto(jogo.build, dados);
}

export function lerPartida(texto) {
  let j;
  try {
    j = typeof texto === 'string' ? JSON.parse(texto) : texto;
  } catch (e) {
    throw new ErroDaPartida('Esse texto não é uma partida.');
  }
  if (!j || j.formato !== FORMATO_PARTIDA || !j.build || !j.sorte) throw new ErroDaPartida('Esse texto não é uma partida deste jogo.');
  return migrarPartida(j);
}

