// A partida: criar a partir da build, as ações da base, a loja, o combate das situações,
// a viagem e a exportação. Puro: sem DOM. A interface (interface.js) só chama estas funções.
import { humorDaCompanion } from './dialogos.js';
import { vozesDaAbertura, vozDoResultado, vozesDaLuta, vozesDoFimDaLuta } from './narrativa.js';
import { normalizarNome, calcular, precoDoTier, normalizarTier, ehTierImaginario, trocaDeImg } from '../vendor/builder/fonte/motor.js';
import { importarEConferir, exportarTexto } from '../vendor/builder/fonte/texto.js';
import { pareceCodigoDaBuild, lerCodigoDaBuild } from '../vendor/builder/fonte/saves.js';
import { pareceTextoDoInteractive, importarDoInteractive } from '../vendor/builder/fonte/interactive.js';
import { novaSorte, sortearDaLista, passouNaChance } from './sorte.js';
import { pareceBuildCurta, lerBuildCurta } from './build-curta.js';
import { FORMATO_PARTIDA, VERSAO_JOGO, VERSAO_DO_FORMATO, PERIODOS, RELACAO_INICIAL, tierComoNumero, TIPOS_DE_TESTE } from './regras.js';
import { resultadoDaBuild, localAtual, mundoEhDaObra } from './leitura.js';
import { membrosDaPartida, efeitosDoGrupo, curarGrupo, darExperiencia, estadoDoMembro, marcarAtivo } from './grupo.js';
import { ligarAdministrador, ajusteDeAdministrador, aplicarBuildEditada, definirIdadeManual, apagarIdadeManual, idadeManualPermitida, resumoDoAdministrador, estadoDoAdministrador } from './administrador.js';
import { conferirIdades, estadoDaIdade, textoDaIdade } from './idades.js';
import { novoCombate, avancar, agir, lutarAutomatico, experienciaDoCombate } from './combate.js';
import { resolverInimigos } from './inimigos.js';
import { comprarPowerSwap, registrarMundo, venderCompanion, preencherRebates, simularCompra, comprarOpcao, simularCompraDePessoa, comprarPessoa, estaNaBuild, lancarCreditos } from './escrita.js';
import {
  atualizarOfertas, aceitarMissao, abandonarMissao, conferirPrazos, registrarEvento, condicoesNoMundo, renovarOfertas, recusarItem,
  renovacoesRestantes, missoesAtivas,
} from './missoes.js';
import { avancarPortal, viajar, fecharPortal, abrirPortal, barraDoPortalAtiva, progressoDoPortal, abrirPonte } from './viagem.js';
import { variacoesDoMundo, sortearRessonancia, NIVEL_DA_VARIANCIA } from './variancia.js';
import {
  estadoDoPvp, orbesDaBuild, valorDoGrupo, gerarContractor, dentroDaMargem, inimigosDoRival, textoDoRival, lembrarContractor, ehGold,
  conferirPvpNoDia, sortearEncontro, espolioDaInvasao, pagamentoDoChamado, DIAS_ENTRE_INVASOES, DIAS_DE_CONTRA_INVASAO,
} from './pvp.js';
import { conferirConquistas, enciclopediaDaPartida, resumoDasConquistas } from './registro.js';
import { treinarPotencial, estadoDoPotencial, podeMetaShift, sacrificarMaterial, temBlankSlate, zerarMundo, rastrearConhecidos } from './perks.js';
import { elementosDoContractor, temasDoStronghold, definicaoDoElemento } from './elementos.js';
import { aplicarEquipe, escolherFormacao, formacaoDoJogo, FORMACOES, paresDaEquipe } from './equipe.js';
import { conferirRides, viagemDeRide, bonusDeFugaDaRide, pedirRide, resumoDasRides, ridesDoComeco } from './rides.js';
import {
  estadoDoContrato, aplicarDinheiroManda, diaDoContrato, conferirDivida, castigarObrigatoria, registrarEntrega,
  buscarEntregasAqui, entregasPendentes, pegarEmprestimo, pagarEmprestimo, devolverOpcao, devolverPessoa, recomprarClausula,
} from './contrato.js';
import {
  estadoDaMorte, chanceDeMorteNaLuta, resolverMortes, conferirRip, conferirRenascimentos, tentarRessurreicao, resumoDaMorte,
} from './morte.js';
import {
  estadoDosVinculos, meiosDisponiveis, comecarCaptura, capturasCompletas, joiasDoDia, tatuar, vigiar, chantagear,
  prepararRitual, amarrar,
} from './vinculos.js';
import { TAGS_DE_TREINO, experienciaDoTreino } from './regras.js';
import { conviver } from './lures.js';
import { calendario, eventosHoje, resumoDaReputacao, depoisDeVencerPessoas, mudarReputacao } from './reputacao.js';
import {
  estadoDoStronghold, dedicar, nomearComandante, construirCamada, construirGateway, gatewayPronto, usarGateway, acertarFundo,
  comodosDoStronghold, resumoDoStronghold, erguerBastion, abrirTunel, bastiaoEm, bastioesProntos, temNoStronghold, devotionPoints,
} from './stronghold.js';
import { estadoDoSalario, pagarSalario, servicosAqui, usarServico } from './servicos.js';
import {
  estadoDasRelacoes, mudarRelacao, recusaLutar, depoisDaVitoria, depoisDaDerrota, perfilDoMembro, mudarLaco, depoisDoTreino, depoisDaVenda, conferirAusencias, conversar, ligarRomance,
} from './relacoes.js';
import { LUGAR_DA_CASA, lugarDaCasa, comodosDaCasa, curaDaNoiteEmCasa, melhoriasDaCasa, registrarMelhoria, efeitoDaNoiteEmCasa, aplicarLeisDaCasa, multaDaCasa, treinoAceleradoEmCasa, leisDaCasa, LEIS_DA_CASA } from './casa.js';
import {
  contextoDoJogo, anotar, sortearSituacao, iniciarSituacao, acharSituacao, escolher, aplicarRamo, capturar,
  mensagensDeEventos, variaveisDeExpressao, aplicarEfeito, infoDoTeste, escolhasDaCena,
} from './situacoes.js';
import { mapaDoMundo, lugarAtual, mudarDeLugar, chaveDoMundo, periodoAtual, lugarInicial, quemEstaAqui, lugarDescoberto, escondidosPorDescobrir, descobrirLugar } from './mundo.js';
import { avaliarCondicao, pessoaCombina } from './condicoes.js';
import { capituloAtual, comecarCapitulo, conferirCampanha, situacaoDoCapitulo, atalhoDoCapitulo, fimEscolhido, textoDoFim } from './campanha.js';
import { paragrafos, variaveisDoTexto } from './textos.js';
import { estadoDaMemoria, lembrarFato, conferirMemoriaNoDia, memoriaDaPartidaAntiga, resumoDaAventura, cronicaDaAventura, pessoasMarcantes, fatosLembrados } from './memoria.js';
import { estadoDoDiretor, escolherPeloDiretor, ecoDoMundo, diretorNoDia, mudarTensao, fiosDaHistoria, categoriaDaSituacao } from './diretor.js';

export class ErroDaPartida extends Error {}

// O contrato acabou (R.I.P. sem volta, Hardcore): só se olha o diário e se exporta a build.
function exigirContrato(jogo) {
  if (jogo.encerrada) throw new ErroDaPartida('O contrato acabou: ' + jogo.encerrada.motivo);
}

// No R.I.P., o séquito não sai em aventura: compra, empresta, viaja pelo mapa e espera.
function exigirContractorVivo(jogo) {
  exigirContrato(jogo);
  if (jogo.rip) throw new ErroDaPartida('O contractor está morto: no R.I.P., o séquito só pode usar o Smart Device, andar pelo mapa e esperar.');
}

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
    contrato: {}, // recompras, juros, Dialogue Randomizer (contrato.js)
    entregas: [], // compras a caminho (Delivery Speed, Yeet)
    compradas: {}, // chave da pessoa -> dia da compra (devolução em 14 dias)
    renascimentos: [], // garantia: { chave, nome, obra, dia }
    ausentes: {}, // espíritos da Fatality Defense: chave -> { ate, nome }
    rip: null, // contractor morto: { inicio, limite } em períodos
    encerrada: null, // fim do contrato: { motivo, dia }
    vinculos: {}, // capturas em andamento, joias, Ressonância, chantagem (vinculos.js)
    convivio: {}, // Lures de convívio feitas hoje: "chave|ação" -> dia (lures.js)
    salario: { saldo: 0, ultimoPagamento: 0, capturasDoMes: 0 }, // dinheiro do mundo (servicos.js)
    lacos: {}, // laços entre companions (relacoes.js)
    conversas: {}, // chave -> dia da última conversa
    opcoes: { romance: false }, // romance opcional, desligado por padrão
    stronghold: {}, // Devotion, Layers e Gateways (stronghold.js)
    memoria: {}, // fatos, pessoas, promessas e consequências (memoria.js)
    diretor: {}, // ritmo das cenas e tensão (diretor.js)
    conversa: [], // a linha do tempo da tela de Aventura (conversa.js)
  };
  estadoDoContrato(jogo);
  aplicarDinheiroManda(jogo, dados);
  for (const m of pagarSalario(jogo, dados)) anotar(jogo, m);
  conferirVariacoes(jogo, dados);
  ridesDoComeco(jogo, dados);
  conferirIdades(jogo, dados, membrosDaPartida(jogo, dados)); // marca a versão de quem começa no séquito
  estadoDaMemoria(jogo);
  estadoDoDiretor(jogo);
  const ctx = contextoDoJogo(jogo, dados);
  lembrarFato(jogo, { local: ctx.local, lugar: ctx.lugar, tipo: 'chegada', texto: (build.contractor || 'O contractor') + ' chegou a ' + ctx.local.mundo + (ctx.local.condicao ? ' (' + ctx.local.condicao + ')' : '') + ', em ' + ctx.lugar.nome + '.', chave: 'chegada' });
  anotar(jogo, (build.contractor || 'O contractor') + ' começa a jornada em ' + ctx.local.mundo + (ctx.local.condicao ? ' (' + ctx.local.condicao + ')' : '') + ', em ' + ctx.lugar.nome + '.');
  atualizarOfertas(ctx, efeitosDoGrupo(jogo, dados).missao, { forcar: true });
  return jogo;
}

// Partida gravada por uma versão anterior: põe os campos novos sem perder nada.
//   formato 1 → 2: flags passam a ser por mundo (as antigas ficam no mundo atual), e o dia ganha
//   períodos e lugares.
//   formato 2 → 3: contrato, entregas e compras datadas (Cash Still Rules entra no dia seguinte).
//   formato 3 → 4: morte, R.I.P. e garantia.
//   formato 4 → 5: bindings (capturas em andamento, joias, Ressonância, chantagem).
//   formato 5 → 6: salário (o primeiro cai no dia seguinte).
//   formato 6 → 7: relações (dimensões, laços, romance desligado).
//   formato 7 → 8: Stronghold (Devotion, Layers, Gateways).
//   formato 8 → 9: memória de longo prazo e Diretor de Aventura (a memória começa com o que o
//   diário conta: capturas e capítulos).
export function migrarPartida(jogo) {
  const versao = jogo.versaoDoFormato || 1;
  if (versao >= VERSAO_DO_FORMATO) return jogo;
  if (versao < 2) {
    const chave = chaveDoMundo(localAtual(jogo.build));
    const antigas = jogo.flags || {};
    const soValores = Object.values(antigas).every((v) => typeof v !== 'object');
    jogo.flags = soValores && Object.keys(antigas).length ? { [chave]: antigas } : soValores ? {} : antigas;
    jogo.periodo = Math.min(PERIODOS.length - 1, jogo.acoesNoDia || 0);
    delete jogo.acoesNoDia;
    jogo.lugares = jogo.lugares || {};
    jogo.campanhas = jogo.campanhas || {};
  }
  estadoDoContrato(jogo);
  estadoDaMorte(jogo);
  estadoDosVinculos(jogo);
  estadoDoSalario(jogo);
  estadoDasRelacoes(jogo);
  estadoDoStronghold(jogo);
  if (versao < 9) {
    estadoDaMemoria(jogo);
    memoriaDaPartidaAntiga(jogo, localAtual(jogo.build));
    estadoDoDiretor(jogo);
    if (!Array.isArray(jogo.conversa)) jogo.conversa = [];
  }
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
  if (!c.capitulo) {
    const f = fimEscolhido(c.campanha, c.estado);
    return { titulo: c.campanha.titulo, concluida: true, final: f ? f.titulo : null, fim: paragrafos(textoDoFim(c.campanha, c.estado), vars, ctx), total: c.total };
  }
  return {
    titulo: c.campanha.titulo,
    concluida: false,
    numero: c.indice + 1,
    total: c.total,
    capitulo: c.capitulo.titulo,
    objetivo: paragrafos(c.capitulo.objetivo, vars, ctx),
    lugares: c.lugares.map((l) => ({ id: l.id, nome: l.nome })),
    aqui: c.aqui,
    podeSeguir: !!(situacaoDoCapitulo(ctx) || atalhoDoCapitulo(ctx)),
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
    // Lugar com `quando` (o Mundo dos Mortos só depois de a história chegar lá) aparece quando vale.
    lugares: ctx.mapa.lugares.filter((l) => (!l.quando || avaliarCondicao(l.quando, ctx)) && lugarDescoberto(jogo, ctx.local, l)).concat(lugarDaCasa(jogo, dados) ? [lugarDaCasa(jogo, dados)] : []),
    ponte: !!ctx.lugar.casa && comodosDaCasa(jogo, dados).has('portais'),
    mapaGenerico: !!ctx.mapa.generico,
    dia: jogo.dia,
    periodo: ctx.periodo,
    creditos: ctx.r.conferencia.saldoFinal,
    img: ctx.r.conferencia.img.saldo,
    divida: ctx.r.conferencia.divida,
    intensity: ctx.r.resumo.intensity,
    membros: ctx.membros,
    grupo: g,
    portal: jogo.portal.aberto,
    progressoPortal: barraDoPortalAtiva(jogo, ctx.local, g) ? progressoDoPortal(jogo, ctx.local) : null,
    portalAVontade: g.contrato.exploracao === 'aberta' && g.viagem.includes('portal'),
    entregas: entregasPendentes(jogo),
    morte: resumoDaMorte(jogo, dados),
    servicos: servicosAqui(jogo, dados, ctx.lugar),
    calendario: calendario(jogo.dia),
    eventos: eventosHoje(ctx.mapa, jogo.dia, ctx).map((e) => ({ ...e, nomeDoLugar: nomeDoLugarDoEvento(ctx.mapa, e) })),
    aquiAgora: quemEstaAqui(ctx.mapa, ctx.lugar.id, ctx.periodo).filter((n) => !estaNaBuild(jogo, n, ctx.mapa.obra || '')),
    reputacao: resumoDaReputacao(jogo, ctx.local, ctx.mapa),
    salario: estadoDoSalario(jogo).saldo,
    stronghold: resumoDoStronghold(jogo, dados),
    gatewayPronto: !!ctx.lugar.casa && !!gatewayPronto(jogo),
    emCasa: !!ctx.lugar.casa,
    metaShift: temOpcaoNaBuild(ctx, 'outros-perks/meta-shift') ? podeMetaShift(jogo, dados, ctx.local) : null,
    blankSlate: temBlankSlate(jogo, dados),
    potencial: estadoDoPotencial(jogo, dados),
    rastreio: rastrearConhecidos(jogo, dados, ctx.mapa, ctx.periodo, (obra) => mundoEhDaObra(dados, ctx.local.mundo, obra)),
    bastiaoAqui: ctx.lugar.casa ? null : bastiaoEm(jogo, chaveDoMundo(ctx.local), ctx.lugar.id),
    temas: temasDoStronghold(jogo, dados).map((t) => (definicaoDoElemento(dados, t) || {}).nome),
    devedor: Math.max(0, ctx.r.resumo.saldoDevedor || 0),
    missoesAtivas: jogo.missoes.filter((m) => m.situacao === 'andamento'),
    variacoes: (jogo.variacoes || {})[chaveDoMundo(ctx.local)] || [],
    aniversarios: ctx.membros.filter((m) => !m.ehContractor && pessoaCombina(m, { aniversario: true }, ctx)).map((m) => m.nome),
    casa: ctx.lugar.casa ? resumoDaCasa(jogo, dados) : null,
    rides: resumoDasRides(jogo, dados),
  };
}

function passarDia(jogo, dados, { dias = 1, cura = 30 } = {}) {
  const msgs = [];
  aplicarDinheiroManda(jogo, dados);
  for (let i = 0; i < dias; i++) {
    jogo.dia++;
    const voltou = tentarRessurreicao(jogo, dados);
    curarGrupo(jogo, dados, cura);
    if (jogo.rip) estadoDoMembro(jogo, 'contractor').pv = 0; // morto não se cura dormindo
    joiasDoDia(jogo, dados);
    for (const m of voltou.concat(pagarSalario(jogo, dados), acertarFundo(jogo, dados), conferirAusencias(jogo, dados), diaDoContrato(jogo, dados), conferirRenascimentos(jogo), tentarRessurreicao(jogo, dados), conferirRip(jogo), concluirCapturas(jogo, dados), conferirRides(jogo), pvpDoDia(jogo, dados), corrupcaoDoDia(jogo, dados), clienteDoDia(jogo, dados), conferirIdades(jogo, dados, membrosDaPartida(jogo, dados)))) {
      msgs.push(m);
      anotar(jogo, m);
    }
    if (jogo.encerrada) break;
  }
  jogo.periodo = 0;
  diretorNoDia(jogo);
  msgs.push(...consequenciasDaMemoria(jogo, dados));
  if (jogo.portal.aberto && jogo.portal.aberto.motivo === 'portal') {
    fecharPortal(jogo);
    msgs.push('O portal do Exit Stage Left se fechou.');
  }
  for (const m of conferirPrazos(jogo)) {
    msgs.push('Missão falhou no prazo: ' + m.titulo + '.');
    anotar(jogo, 'Missão falhou no prazo: ' + m.titulo + '.');
    if (m.obrigatoria) {
      const c = castigarObrigatoria(jogo, dados, m);
      msgs.push(c);
      anotar(jogo, c);
    }
  }
  for (const m of conferirDivida(contextoDoJogo(jogo, dados))) {
    msgs.push(m);
    anotar(jogo, m);
  }
  atualizarOfertas(contextoDoJogo(jogo, dados), efeitosDoGrupo(jogo, dados).missao);
  for (const m of conferirConquistas(jogo, dados)) {
    msgs.push(m);
    anotar(jogo, m);
  }
  return msgs;
}

// Promessas que venceram: quem recebeu a promessa perde afinidade com o grupo.
function consequenciasDaMemoria(jogo, dados) {
  const { mensagens, quebradas } = conferirMemoriaNoDia(jogo);
  for (const p of quebradas) {
    if (!p.pessoa) continue;
    const rel = jogo.relacoes[p.pessoa.chave];
    if (rel && !rel.capturada) {
      rel.afinidade = Math.max(0, rel.afinidade - 10);
      mensagens.push(p.pessoa.nome + ' esperava mais do grupo (afinidade -10).');
    }
  }
  for (const m of mensagens) anotar(jogo, m);
  return mensagens;
}

// O período passa; depois da noite, um dia novo (com o descanso natural). Devolve as mensagens.
// Selos e joias que terminaram de prender alguém.
function concluirCapturas(jogo, dados) {
  const msgs = [];
  for (const x of capturasCompletas(jogo)) {
    const ctx = contextoDoJogo(jogo, dados);
    msgs.push(...capturar(ctx, x, x.metodo === 'joia' ? 'já não pensa em tirar a joia' : 'termina de receber o selo', x.metodo));
  }
  return msgs;
}

// World Variance: as diferenças do mundo atual (sorteadas na primeira vez que o grupo chega).
function conferirVariacoes(jogo, dados) {
  const local = localAtual(jogo.build);
  const nivel = NIVEL_DA_VARIANCIA[efeitosDoGrupo(jogo, dados).contrato.variancia] || 0;
  const { novas } = variacoesDoMundo(jogo, dados, local, mapaDoMundo(dados, local), nivel);
  for (const m of novas) anotar(jogo, m);
  return novas;
}

// Defense Rebates que faltam na build (partida antiga, ou alguém que chegou por outro caminho).
function conferirRebates(jogo, dados) {
  const antes = resultadoDaBuild(jogo, dados).conferencia.saldoFinal;
  const novos = preencherRebates(jogo.build, dados);
  if (!novos.length) return [];
  const ganho = resultadoDaBuild(jogo, dados).conferencia.saldoFinal - antes;
  const msg = 'Desconto de Defense: ' + novos.map((n) => n.nome + ' (' + n.defesa + ')').join(', ') + (ganho > 0 ? '. +' + ganho + ' créditos.' : '.');
  anotar(jogo, msg);
  return [msg];
}

function passarPeriodo(jogo, dados) {
  const rebates = conferirRebates(jogo, dados).concat(conferirVariacoes(jogo, dados));
  const msgs = rebates.concat(passarPeriodoSemRebates(jogo, dados));
  const conquistas = conferirConquistas(jogo, dados);
  for (const m of conquistas) anotar(jogo, m);
  return msgs.concat(conquistas);
}

function passarPeriodoSemRebates(jogo, dados) {
  jogo.periodo = (jogo.periodo || 0) + 1;
  if (jogo.periodo < PERIODOS.length) {
    const fim = conferirRip(jogo).concat(concluirCapturas(jogo, dados), conferirRides(jogo));
    for (const m of fim) anotar(jogo, m);
    return fim;
  }
  const cura = 30 + efeitosDoGrupo(jogo, dados).descanso;
  const aqui = lugarAtual(jogo, dados);
  const emCasa = aqui.casa;
  const noBastion = !emCasa && emDominio(jogo, dados, { lugar: aqui, local: localAtual(jogo.build) });
  const extra = emCasa ? noiteEmCasa(jogo, dados) : { cura: 0, msgs: [] };
  const comoEmCasa = emCasa || noBastion; // o Bastion é o Stronghold: a noite lá cura como em casa
  return [emCasa ? 'A noite passa em casa. Um dia novo começa.' : noBastion ? 'A noite passa no Bastion. Um dia novo começa.' : 'A noite passa. Um dia novo começa.'].concat(extra.msgs, passarDia(jogo, dados, { cura: comoEmCasa ? Math.min(100, curaDaNoiteEmCasa(jogo, dados, cura) + extra.cura) : cura }));
}

// A noite em casa com as melhorias: relação com o contractor, laços entre o séquito e cura a mais.
function noiteEmCasa(jogo, dados) {
  const ef = efeitoDaNoiteEmCasa(jogo, dados);
  const cs = membrosDaPartida(jogo, dados).filter((m) => !m.ehContractor && !m.dedicado);
  const msgs = [];
  if (ef.amizade || ef.confianca) {
    for (const m of cs) mudarRelacao(jogo, dados, m, { amizade: ef.amizade || 0, confianca: ef.confianca || 0 });
    if (cs.length) msgs.push('A noite em casa faz bem ao séquito.');
  }
  if (ef.lacoAmizade || ef.lacoRivalidade) {
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) mudarLaco(jogo, cs[i], cs[j], { amizade: ef.lacoAmizade || 0, rivalidade: ef.lacoRivalidade || 0 });
  }
  return { cura: ef.cura || 0, msgs };
}

// Dormir até a manhã seguinte, com cura completa.
export function descansar(jogo, dados) {
  exigirContrato(jogo);
  if (jogo.cena) throw new ErroDaPartida('Termine a cena antes de descansar.');
  const extra = lugarAtual(jogo, dados).casa ? noiteEmCasa(jogo, dados) : { msgs: [] };
  const msgs = extra.msgs.concat(passarDia(jogo, dados, { cura: 100 }));
  mudarTensao(jogo, -25);
  anotar(jogo, 'O grupo descansa em ' + lugarAtual(jogo, dados).nome + '.');
  return [jogo.rip || jogo.encerrada ? 'O séquito espera até a manhã seguinte.' : 'O grupo descansa até a manhã seguinte e acorda inteiro.'].concat(msgs);
}

// Ir a outro lugar do mundo atual: gasta um período.
export function irPara(jogo, dados, id) {
  exigirContrato(jogo);
  if (jogo.cena) throw new ErroDaPartida('Termine a cena antes de sair daqui.');
  const atual = lugarAtual(jogo, dados);
  if (atual.id === id) return [];
  const alvoDoMapa = mapaDoMundo(dados, localAtual(jogo.build)).lugares.find((l) => l.id === id);
  if (alvoDoMapa && alvoDoMapa.quando && !avaliarCondicao(alvoDoMapa.quando, contextoDoJogo(jogo, dados))) throw new ErroDaPartida('Ainda não há caminho para lá.');
  if (alvoDoMapa && !lugarDescoberto(jogo, localAtual(jogo.build), alvoDoMapa)) throw new ErroDaPartida('Ninguém do grupo sabe chegar lá ainda.');
  const destino = mudarDeLugar(jogo, dados, id);
  if (!destino) throw new ErroDaPartida('Esse lugar não existe neste mundo.');
  anotar(jogo, 'O grupo vai de ' + atual.nome + ' para ' + destino.nome + '.');
  // Transporte pago (servicos.js): a ida não gasta período, uma vez.
  // Ride do Shipwright (rides.js): a ida também não gasta período.
  const ride = viagemDeRide(jogo, atual, destino);
  const deCarona = !ride && jogo.transporte === jogo.dia;
  if (deCarona) jogo.transporte = null;
  const como = ride ? ', de ' + ride.nome + '.' : deCarona ? ', de carona.' : '.';
  const msgs = ['O grupo chega a ' + destino.nome + como].concat(ride || deCarona ? [] : passarPeriodo(jogo, dados));
  for (const m of buscarEntregasAqui(jogo, localAtual(jogo.build), destino.id).concat(tentarRessurreicao(jogo, dados))) {
    msgs.push(m);
    anotar(jogo, m);
  }
  return msgs;
}

// Seguir a história: começa o capítulo atual, se ele acontece aqui e agora.
// Vozes do séquito ao abrir uma cena com escolhas (narrativa.js).
function vozesNaCena(jogo, dados, cena) {
  if (cena && cena.tipo === 'situacao' && cena.fase === 'escolha' && jogo.cena === cena) {
    cena.vozes = vozesDaAbertura(jogo, dados, cena, contextoDoJogo(jogo, dados, cena.alvo));
  }
  return cena;
}

export function seguirHistoria(jogo, dados) {
  exigirContractorVivo(jogo);
  if (jogo.cena) throw new ErroDaPartida('Já há uma cena em andamento.');
  const ctx = contextoDoJogo(jogo, dados);
  const cena = comecarCapitulo(ctx);
  if (!cena) throw new ErroDaPartida('A história não continua aqui agora.');
  cena.gastaPeriodo = true;
  return vozesNaCena(jogo, dados, cena);
}

export function explorar(jogo, dados) {
  exigirContractorVivo(jogo);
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
  // Dimensional Resonance: em lugar remoto, um portal pode se abrir sozinho (Brave New Worlds) ou
  // levar a um mundo novo (Not in Kansas Anymore).
  let invasao = false;
  if (!jogo.portal.aberto) {
    const res = sortearRessonancia(jogo, g.contrato.dimensoes, ctx.lugar);
    if (res && res.tipo === 'mundo-novo' && abrirPortal(jogo, ctx, g, 'ressonancia')) {
      avisos.push('O ar de ' + ctx.lugar.nome + ' se dobra: uma passagem leva a um lugar que ninguém do grupo conhece.');
    } else if (res && res.tipo === 'portal' && abrirPonte(jogo, ctx)) {
      jogo.portal.aberto.motivo = 'ressonancia';
      avisos.push('Um portal se abre sozinho em ' + ctx.lugar.nome + ', ligando este mundo a outro que o grupo já visitou.');
      invasao = res.invasao;
    }
    for (const a of avisos.slice(-1)) if (/portal|passagem/.test(a)) anotar(jogo, a);
  }
  // PvP: a contra-invasão avisada no começo do dia aparece na exploração.
  const contra = estadoDoPvp(jogo).contraPendente;
  if (contra) {
    estadoDoPvp(jogo).contraPendente = null;
    const tp = textosDoPvpNoJogo(dados);
    const t = contra.semAviso ? Object.assign({}, tp.contraInvasao, tp.semAviso) : tp.contraInvasao;
    const perda = Math.max(5, Math.round(contra.valor * 0.05));
    const c = comecarCombate(jogo, dados, { titulo: textoDoRival(t.titulo, contra), gastaPeriodo: true, pvp: 'contra' }, {
      inimigos: inimigosDoRival(contra),
      vitoria: { texto: [textoDoRival(t.vitoria, contra)], efeitos: [{ xp: '10 + dr' }] },
      derrota: { texto: [textoDoRival(t.derrota, contra)], efeitos: [{ creditos: -perda }] },
    });
    return c;
  }
  // Contractor Encounters: outro contractor cruza o caminho do grupo.
  const encontro = sortearEncontro(jogo, g.contrato.encontros, ctx.lugar);
  if (encontro) return encontroComContractor(jogo, dados, ctx, encontro, avisos);
  const sitInvasao = invasao ? acharSituacao(dados, 'geral/ressonancia/invasao-dimensional') : null;
  let cena = sitInvasao ? iniciarSituacao(ctx, sitInvasao) : escolherPeloDiretor(ctx);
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
  // World Variance: alguém de outra obra que vive aqui como versão local.
  if (cena.alvo && cena.alvo.obra && !mundoEhDaObra(dados, ctx.local.mundo, cena.alvo.obra)) {
    avisos.push('Neste mundo, ' + cena.alvo.nome + ' existe como versão local (no cânone, é de ' + cena.alvo.obra + ').');
  }
  cena.avisos = avisos.concat(cena.avisos || []);
  // O mundo comenta o que o grupo fez aqui antes (diretor.js).
  const eco = cena.id ? ecoDoMundo(ctx) : null;
  if (eco) cena.eco = eco;
  cena.gastaPeriodo = true;
  return vozesNaCena(jogo, dados, cena);
}

// Começa uma situação específica (para testes e para quem escreve conteúdo).
export function comecarSituacao(jogo, dados, id) {
  exigirContractorVivo(jogo);
  const sit = acharSituacao(dados, id);
  if (!sit) throw new ErroDaPartida('Situação desconhecida: ' + id);
  return iniciarSituacao(contextoDoJogo(jogo, dados), sit);
}

export function escolherNaCena(jogo, dados, indice) {
  if (!jogo.cena || jogo.cena.tipo !== 'situacao' || jogo.cena.fase !== 'escolha') throw new ErroDaPartida('Não há escolha a fazer agora.');
  const cena = escolher(contextoDoJogo(jogo, dados), indice);
  if (cena) cena.vozes = cena.teste ? vozDoResultado(jogo, dados, cena, contextoDoJogo(jogo, dados, cena.alvo)) : [];
  return cena;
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
        return vozesNaCena(jogo, dados, nova);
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
  // Dentro de casa ou de um Bastion, o Sanctuary, as Laws e o tema enfraquecem quem ataca o grupo (casa.js).
  const leis = emDominio(jogo, dados, ctx) && !spec.amistoso ? aplicarLeisDaCasa(jogo, dados, inimigos) : [];
  const { lutam, fora } = separarLutadores(jogo, dados, ctx.membros, ctx.local.mundo);
  const elementosDoShroud = elementosDoContractor(jogo, dados);
  const grupo = lutam.map((m) => ({ ...m, pv: Math.max(1, m.pv), elementos: m.ehContractor ? elementosDoShroud : [] }));
  const g = efeitosDoGrupo(jogo, dados);
  const combate = novoCombate({ grupo, inimigos, defesas: g.defesas, meiosDeCaptura: meiosDisponiveis(jogo, dados, g.captura), podeFugir: spec.podeFugir !== false, bonusFuga: g.fuga + bonusDeFugaDaRide(jogo, dados, ctx.lugar) });
  const equipe = aplicarEquipe(jogo, combate.combatentes);
  combate.parceiros = equipe.parceiros;
  combate.formacao = equipe.formacao;
  combate.sinergias = equipe.sinergias;
  combate.chanceDeMorte = chanceDeMorteNaLuta(spec, g);
  combate.letal = combate.chanceDeMorte > 0;
  combate.amistoso = !!spec.amistoso; // treino, duelo, torneio: não mexe na reputação
  combate.foraDaLuta = fora; // quem está no grupo ativo mas não luta aqui, e por quê
  if (leis.length) {
    combate.emCasa = true;
    combate.log.push(...leis);
  }
  jogo.cena = { tipo: 'combate', id: cena.id, titulo: cena.titulo, alvo: cena.alvo, companion: cena.companion, combate, retorno, gastaPeriodo: cena.gastaPeriodo, capitulo: cena.capitulo, pvp: cena.pvp };
  jogo.estatisticas.lutas++;
  jogo.cena.vozes = vozesDaLuta(jogo, dados, jogo.cena, ctx);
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


// Figurante capturado: ganha um nome próprio (o genérico e um número) e a obra do mundo onde foi pego.
function pessoaDoFigurante(jogo, cap) {
  const n = (jogo.build.companions || []).filter((x) => x.papel === 'figurante').length + estadoDosVinculos(jogo).emAndamento.filter((x) => x.figurante).length + 1;
  return { nome: String(cap.nome).replace(/ [A-Z]$/, '') + ' nº ' + n, obra: localAtual(jogo.build).mundo, tier: cap.tier, figurante: true };
}

function terminarCombate(jogo, dados) {
  const cena = jogo.cena;
  const c = cena.combate;
  const fim = c.fim;
  const resumo = [];
  if (cena.pvp === 'chamado' && fim === 'vitoria') estadoDoPvp(jogo).vitoriasEmChamados++;
  // Vida de volta para os membros
  for (const x of c.combatentes) {
    if (x.lado !== 'grupo' || !x.chave) continue;
    const est = estadoDoMembro(jogo, x.chave);
    est.pv = x.fora || fim === 'derrota' ? 1 : x.pv;
  }
  const ctx = contextoDoJogo(jogo, dados, cena.alvo);
  // O meio de maior bônus é o que prende: o Shroud na hora; o selo e a joia levam dias.
  const meio = c.meiosDeCaptura.slice().sort((a, b) => (b.bonus || 0) - (a.bonus || 0))[0] || null;
  for (const cap of c.capturados) {
    const pessoa = cap.figurante ? pessoaDoFigurante(jogo, cap) : cap.ref || cap;
    const inicio = comecarCaptura(jogo, dados, pessoa, meio, { vencida: true });
    if (inicio.imediata) resumo.push(...capturar(ctx, pessoa, 'cede à captura', inicio.metodo));
    else {
      resumo.push(inicio.mensagem);
      anotar(jogo, inicio.mensagem);
    }
  }
  if (fim === 'derrota') resumo.push(...depoisDaDerrota(jogo, dados, c.combatentes.filter((x) => x.lado === 'grupo' && x.chave).map((x) => x.chave)));
  if (fim === 'vitoria') {
    jogo.estatisticas.vitorias++;
    const vivos = c.combatentes.filter((x) => x.lado === 'grupo' && !x.fora && x.chave);
    resumo.push(...depoisDaVitoria(jogo, dados, c.combatentes.filter((x) => x.lado === 'grupo' && x.chave).map((x) => x.chave)));
    // Vencer gente de uma facção do mundo mexe na reputação (reputacao.js).
    if (!c.amistoso) resumo.push(...depoisDeVencerPessoas(ctx, c.combatentes.filter((x) => x.lado === 'inimigos' && x.fora && !x.capturado && x.ref).map((x) => x.ref)));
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
    // Tax Laws: quem invadiu a casa e perdeu paga a multa.
    const multa = c.emCasa ? multaDaCasa(jogo, dados, ctx.local.dr) : 0;
    if (multa > 0) {
      lancarCreditos(jogo, 'Tax Laws: multa de invasores', multa);
      resumo.push('Tax Laws: os invasores pagam ' + multa + ' créditos de multa.');
    }
    const tierMax = Math.max(0, ...c.combatentes.filter((x) => x.lado === 'inimigos').map((x) => x.tier));
    resumo.push(...mensagensDeEventos(ctx, registrarEvento(jogo, { tipo: 'vitoria', tierMax, local: ctx.local.mundo })));
  } else if (fim === 'derrota') {
    jogo.estatisticas.derrotas++;
    if (c.letal) resumo.push(...resolverMortes(jogo, dados, c));
    // No R.I.P., ninguém descansa: o tempo corre contra o séquito.
    if (!jogo.rip && !jogo.encerrada) jogo.diasPendentes = (jogo.diasPendentes || 0) + 1;
    if (jogo.rip) estadoDoMembro(jogo, 'contractor').pv = 0;
  }
  // Quem capturou o alvo usa o ramo `captura`, se a situação tiver um; senão, o da vitória.
  // Memória e ritmo: a luta mexe na tensão; derrota, quem caiu e o alvo vencido ficam lembrados.
  mudarTensao(jogo, fim === 'vitoria' ? 10 : fim === 'derrota' ? 25 : 12);
  const caidos = c.combatentes.filter((x) => x.lado === 'grupo' && x.chave && x.fora && !x.ehContractor);
  if (!c.amistoso) {
    if (fim === 'derrota') lembrarFato(jogo, { local: ctx.local, lugar: ctx.lugar, tipo: 'derrota', texto: 'O grupo perdeu a luta em "' + cena.titulo + '".', pessoas: cena.alvo ? [cena.alvo] : [] });
    else if (fim === 'vitoria' && cena.alvo) lembrarFato(jogo, { local: ctx.local, lugar: ctx.lugar, tipo: 'vitoria', texto: 'O grupo venceu ' + cena.alvo.nome + ' em "' + cena.titulo + '".', pessoas: [cena.alvo] });
    for (const x of caidos) lembrarFato(jogo, { local: ctx.local, lugar: ctx.lugar, tipo: 'ferimento', texto: x.nome + ' caiu na luta em "' + cena.titulo + '".', pessoas: [{ nome: x.nome, obra: x.obra || '', chave: x.chave }], chave: 'ferimento:' + x.chave });
  }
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
    gastaPeriodo: jogo.rip || jogo.encerrada ? false : cena.gastaPeriodo,
    capitulo: cena.capitulo,
    caidos: caidos.map((x) => x.chave),
  };
  const ctxFim = { ...contextoDoJogo(jogo, dados, cena.alvo), companion: cena.companion || null };
  aplicarRamo(ctxFim, ramo);
  jogo.cena.mudancas = resumo.concat(jogo.cena.mudancas);
  jogo.cena.vozes = vozesDoFimDaLuta(jogo, dados, fim, jogo.cena.caidos, ctxFim);
  anotar(jogo, cena.titulo + ': luta (' + ({ vitoria: 'vitória', derrota: 'derrota', fuga: 'fuga' }[fim] || fim) + ')' + (resumo.length ? ' — ' + resumo.join('; ') : ''));
  return jogo.cena;
}

// Quem do grupo ativo luta aqui e quem fica de fora (e por quê): No Loyalty e condições de missão
// no mundo atual (sozinho, sem envolvimento do contractor, Forage).
function separarLutadores(jogo, dados, membros, mundo) {
  const ativos = membros.filter((m) => m.ativo);
  const fora = [];
  let lutam = [];
  for (const m of ativos) {
    if (recusaLutar(jogo, dados, m)) fora.push({ nome: m.nome, motivo: 'ainda não confia para lutar junto (No Loyalty)' });
    else lutam.push(m);
  }
  const cond = condicoesNoMundo(jogo, mundo);
  const tirar = (filtro, motivo) => {
    for (const m of lutam) if (!filtro(m)) fora.push({ nome: m.nome, motivo });
    lutam = lutam.filter(filtro);
  };
  if (cond.has('sozinho')) tirar((m) => m.ehContractor, 'missão com "do it yourself": o contractor luta sozinho neste mundo');
  else if (cond.has('semEnvolvimento') && lutam.some((m) => !m.ehContractor)) tirar((m) => !m.ehContractor, 'missão com No personal involvement: o contractor não luta neste mundo');
  if (cond.has('forage')) tirar((m) => m.ehContractor || mundoEhDaObra(dados, mundo, m.obra), 'missão com Forage: só quem é deste mundo luta');
  return { lutam, fora };
}

// Para a tela do séquito: quem do grupo ativo não vai lutar no mundo atual.
export function quemFicaForaDaLuta(jogo, dados) {
  const membros = membrosDaPartida(jogo, dados);
  return separarLutadores(jogo, dados, membros, localAtual(jogo.build).mundo).fora;
}

// Shipwright: pedir uma Ride pelo app.
export function pedirRideNoApp(jogo, dados, id) {
  exigirContrato(jogo);
  const r = pedirRide(jogo, dados, id);
  if (r.ok) for (const m of r.mensagens) anotar(jogo, m);
  return r;
}

// ---------------------------------------------------------------------------
// PvP e Eye Orbs (pvp.js)

function textosDoPvpNoJogo(dados) {
  return dados.jogo.pvp;
}

function orbesDoJogo(jogo, dados) {
  return orbesDaBuild(resultadoDaBuild(jogo, dados).posse);
}

function valorDeQuemLuta(jogo, dados) {
  const ctx = contextoDoJogo(jogo, dados);
  return valorDoGrupo(dados, separarLutadores(jogo, dados, ctx.membros, ctx.local.mundo).lutam);
}

// Rival com valor dentro da margem do PvP (algumas tentativas).
function rivalPara(jogo, dados, valor) {
  let r = gerarContractor(jogo, dados, valor);
  for (let i = 0; i < 6 && !dentroDaMargem(r.valor, valor); i++) r = gerarContractor(jogo, dados, valor);
  return r;
}

function pvpDoDia(jogo, dados) {
  const orbes = orbesDoJogo(jogo, dados);
  const encontros = efeitosDoGrupo(jogo, dados).contrato.encontros;
  if (!orbes.branco && estadoDoPvp(jogo).contraAte == null && encontros !== 'nah') return [];
  return conferirPvpNoDia(jogo, orbes, (v) => rivalPara(jogo, dados, v), valorDeQuemLuta(jogo, dados), dados, encontros);
}

// Encontro por acaso (Contractor Encounters). Amigável: conversa e contato novo. Hostil (Nah, I'd Win):
// luta comum, com o risco de morte de sempre; perder custa créditos.
function encontroComContractor(jogo, dados, ctx, tipo, avisos) {
  const t = textosDoPvpNoJogo(dados).encontro;
  const rival = rivalPara(jogo, dados, valorDeQuemLuta(jogo, dados));
  const vars = variaveisDoTexto(ctx);
  const titulo = textoDoRival(t.titulo, rival);
  if (tipo === 'hostil') {
    const perda = Math.max(5, Math.round(rival.valor * 0.05));
    const c = comecarCombate(jogo, dados, { titulo, gastaPeriodo: true, pvp: 'encontro' }, {
      inimigos: inimigosDoRival(rival),
      vitoria: { texto: [textoDoRival(t.vitoria, rival)], efeitos: [{ xp: '10 + dr' }] },
      derrota: { texto: [textoDoRival(t.derrota, rival)], efeitos: [{ creditos: -perda }] },
    });
    c.combate.log.unshift(...avisos, ...paragrafos(textoDoRival(t.hostil, rival), vars, ctx));
    anotar(jogo, 'Encontro hostil com ' + rival.nome + ' em ' + ctx.lugar.nome + '.');
    return c;
  }
  lembrarContractor(jogo, rival);
  anotar(jogo, 'Cruzou com ' + rival.nome + ' em ' + ctx.lugar.nome + '.');
  jogo.cena = {
    tipo: 'situacao', id: null, titulo, fase: 'resultado', gastaPeriodo: true, avisos,
    paragrafos: paragrafos(textoDoRival(sortearDaLista(jogo.sorte, t.amigavel), rival), vars, ctx),
    mudancas: ['Novo contato: ' + rival.nome + ' (PvP Asset Value ' + rival.valor + ').'],
  };
  return jogo.cena;
}

export function resumoDoPvp(jogo, dados) {
  const pvp = estadoDoPvp(jogo);
  const orbes = orbesDoJogo(jogo, dados);
  const espera = pvp.ultimaInvasao != null ? Math.max(0, pvp.ultimaInvasao + DIAS_ENTRE_INVASOES - jogo.dia) : 0;
  return {
    orbes,
    algum: orbes.verde || orbes.azul || orbes.vermelho || orbes.branco,
    valor: valorDeQuemLuta(jogo, dados),
    conhecidos: pvp.conhecidos,
    clubeHoje: pvp.clubeNoDia === jogo.dia,
    esperaInvasao: espera,
    chamado: pvp.chamado,
    chamados: pvp.chamados,
    vitoriasEmChamados: pvp.vitoriasEmChamados,
    gold: ehGold(pvp),
    contraPendente: !!pvp.contraPendente,
  };
}

function exigirPvpLivre(jogo) {
  exigirContractorVivo(jogo);
  if (jogo.cena) throw new ErroDaPartida('Termine a cena antes.');
}

// Green Eye Orb: o clube. Até três do grupo vão junto (amizade e confiança sobem), e o grupo conhece
// alguém.
export function irAoClube(jogo, dados) {
  exigirPvpLivre(jogo);
  if (!orbesDoJogo(jogo, dados).verde) throw new ErroDaPartida('Sem Green Eye Orb.');
  const pvp = estadoDoPvp(jogo);
  if (pvp.clubeNoDia === jogo.dia) throw new ErroDaPartida('O grupo já foi ao clube hoje.');
  pvp.clubeNoDia = jogo.dia;
  const ctx = contextoDoJogo(jogo, dados);
  const t = textosDoPvpNoJogo(dados);
  const levados = ctx.membros.filter((m) => !m.ehContractor && m.ativo).slice(0, 3);
  for (const m of levados) mudarRelacao(jogo, dados, m, { amizade: 4, confianca: 2 });
  const rival = rivalPara(jogo, dados, valorDeQuemLuta(jogo, dados));
  lembrarContractor(jogo, rival);
  const mudancas = [];
  if (levados.length) mudancas.push(levados.map((m) => m.nome).join(', ') + ': amizade +4, confiança +2.');
  mudancas.push('Novo contato: ' + rival.nome + ' (PvP Asset Value ' + rival.valor + ').');
  anotar(jogo, 'Clube da Company: conheceu ' + rival.nome + '.');
  jogo.cena = {
    tipo: 'situacao', id: null, titulo: 'O clube da Company', fase: 'resultado', gastaPeriodo: true,
    paragrafos: paragrafos([sortearDaLista(jogo.sorte, t.clube), textoDoRival(t.conhecer, rival)], variaveisDoTexto(ctx), ctx),
    mudancas,
  };
  return jogo.cena;
}

// Blue Eye Orb: duelo amistoso com um contractor já conhecido.
export function desafiarContractor(jogo, dados, id) {
  exigirPvpLivre(jogo);
  if (!orbesDoJogo(jogo, dados).azul) throw new ErroDaPartida('Sem Blue Eye Orb.');
  const rival = estadoDoPvp(jogo).conhecidos.find((c) => c.id === id);
  if (!rival) throw new ErroDaPartida('O grupo ainda não conhece esse contractor.');
  const t = textosDoPvpNoJogo(dados).duelo;
  return comecarCombate(jogo, dados, { titulo: textoDoRival(t.titulo, rival), gastaPeriodo: true, pvp: 'duelo' }, {
    amistoso: true,
    inimigos: inimigosDoRival(rival),
    vitoria: { texto: [textoDoRival(t.vitoria, rival)], efeitos: [{ xp: '10 + dr' }] },
    derrota: { texto: [textoDoRival(t.derrota, rival)] },
  });
}

// Red Eye Orb: invasão. Depois, uma semana de risco de contra-invasão.
export function invadirMundo(jogo, dados) {
  exigirPvpLivre(jogo);
  if (!orbesDoJogo(jogo, dados).vermelho) throw new ErroDaPartida('Sem Red Eye Orb.');
  const pvp = estadoDoPvp(jogo);
  if (pvp.ultimaInvasao != null && jogo.dia - pvp.ultimaInvasao < DIAS_ENTRE_INVASOES) throw new ErroDaPartida('A Company só abre outra invasão ' + DIAS_ENTRE_INVASOES + ' dias depois da última.');
  const valor = valorDeQuemLuta(jogo, dados);
  const rival = rivalPara(jogo, dados, valor);
  pvp.ultimaInvasao = jogo.dia;
  pvp.contraAte = jogo.dia + DIAS_DE_CONTRA_INVASAO;
  const t = textosDoPvpNoJogo(dados).invasao;
  anotar(jogo, 'Red Eye Orb: invasão do mundo de ' + rival.nome + '.');
  return comecarCombate(jogo, dados, { titulo: textoDoRival(t.titulo, rival), gastaPeriodo: true, pvp: 'invasao' }, {
    inimigos: inimigosDoRival(rival),
    vitoria: { texto: [textoDoRival(t.vitoria, rival)], efeitos: [{ creditos: espolioDaInvasao(rival) }, { xp: '15 + dr' }] },
    derrota: { texto: [textoDoRival(t.derrota, rival)] },
  });
}

// White Eye Orb: atender ou recusar o chamado do dia.
export function atenderChamado(jogo, dados) {
  exigirPvpLivre(jogo);
  const pvp = estadoDoPvp(jogo);
  if (!pvp.chamado) throw new ErroDaPartida('Não há chamado agora.');
  const { quem, invasor } = pvp.chamado;
  pvp.chamado = null;
  pvp.chamados++;
  const t = textosDoPvpNoJogo(dados).chamado;
  const vars = { nome: quem, valor: 0, sequito: [] };
  return comecarCombate(jogo, dados, { titulo: textoDoRival(t.titulo, vars), gastaPeriodo: true, pvp: 'chamado' }, {
    inimigos: inimigosDoRival(invasor),
    vitoria: { texto: [textoDoRival(t.vitoria, vars)], efeitos: [{ creditos: pagamentoDoChamado(invasor) }, { xp: '10 + dr' }] },
    derrota: { texto: [textoDoRival(t.derrota, vars)] },
  });
}

export function recusarChamado(jogo) {
  const pvp = estadoDoPvp(jogo);
  if (!pvp.chamado) return false;
  if (ehGold(pvp)) throw new ErroDaPartida('Séquito Gold não pode recusar chamados.');
  pvp.chamado = null;
  return true;
}

// ---------------------------------------------------------------------------
// Séquito

export function alternarAtivo(jogo, dados, chave) {
  const m = membrosDaPartida(jogo, dados).find((x) => x.chave === chave);
  if (!m) return false;
  if (!m.ativo && recusaLutar(jogo, dados, m)) return false; // No Loyalty: ainda não confia
  return marcarAtivo(jogo, dados, chave, !m.ativo);
}

// Troca direta: `entra` (da reserva) assume a vaga de `sai` (do grupo). Devolve false sem mudar nada
// se a troca não puder acontecer.
export function trocarNoGrupo(jogo, dados, entra, sai) {
  const membros = membrosDaPartida(jogo, dados);
  const e = membros.find((x) => x.chave === entra);
  const s = membros.find((x) => x.chave === sai);
  if (!e || !s || e.ativo || !s.ativo || s.ehContractor || recusaLutar(jogo, dados, e)) return false;
  if (!marcarAtivo(jogo, dados, sai, false)) return false;
  if (marcarAtivo(jogo, dados, entra, true)) return true;
  marcarAtivo(jogo, dados, sai, true);
  return false;
}

export function venderMembro(jogo, dados, chave) {
  if (jogo.cena) throw new ErroDaPartida('Termine a cena antes de vender alguém.');
  const vendida = membrosDaPartida(jogo, dados).find((x) => x.chave === chave);
  const r = venderCompanion(jogo, dados, chave);
  if (r.ok) {
    anotar(jogo, 'Venda para a Company: ' + r.nome + (r.ganho > 0 ? ' (+' + r.ganho + ' créditos).' : '.'));
    r.reacoes = vendida ? depoisDaVenda(jogo, dados, vendida) : [];
    for (const m of r.reacoes) anotar(jogo, m);
  }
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
        escolha: op.id === TALENT_SHARING ? escolhaDoTalentSharing(jogo, dados, r) : op.escolha || null,
      });
    }
  }
  return out;
}

// Talent Sharing: a escolha é uma lista dos Talents que a build tem e que ainda não são de todos.
const TALENT_SHARING = 'outros-perks/talent-sharing';
function escolhaDoTalentSharing(jogo, dados, r) {
  const ja = new Set();
  for (const c of jogo.build.compras || []) {
    if (c.id !== TALENT_SHARING) continue;
    for (const e of [].concat(c.escolha || [])) ja.add(normalizarNome(e));
  }
  const talents = (dados.categorias.talents && dados.categorias.talents.opcoes) || [];
  const opcoes = talents
    .filter((t) => ((r.posse && r.posse[t.id]) || 0) > 0 && !ja.has(normalizarNome(t.nome)))
    .map((t) => ({ valor: t.nome, resumo: t.resumo || '' }));
  return { rotulo: 'Talent compartilhado', tipo: 'opcao', opcoes, vazia: opcoes.length ? '' : (ja.size ? 'Todos os Talents da build já são compartilhados.' : 'A build ainda não tem nenhum Talent para compartilhar.') };
}

export function precoNaLoja(jogo, dados, id, escolha) {
  const troca = !escolha ? simularTrocaDeBinding(jogo, dados, id) : null;
  if (troca) return { ...troca.simulacao, troca: { antiga: troca.antiga, reembolso: troca.reembolso } };
  return simularCompra(jogo, dados, id, escolha);
}

// Uma binding por vez (bindings/regras-gerais.md#uma-binding-por-vez): comprar outra raiz devolve
// a árvore antiga, expansões a 80%.
function opcaoDoCatalogo(dados, id) {
  const cat = id.split('/')[0];
  return ((dados.categorias[cat] && dados.categorias[cat].opcoes) || []).find((o) => o.id === id) || null;
}

function arvoreAntiga(jogo, dados, id) {
  const nova = opcaoDoCatalogo(dados, id);
  if (!nova || nova.grupoExclusivo !== 'binding-ativa') return [];
  const out = [];
  (jogo.build.compras || []).forEach((c, i) => {
    const op = opcaoDoCatalogo(dados, c.id);
    if (!op || !op.categoria || op.categoria !== 'bindings' || op.grupo === nova.grupo || op.grupo === 'bindings-regras-gerais') return;
    out.push({ indice: i, op });
  });
  return out;
}

export function simularTrocaDeBinding(jogo, dados, id) {
  const antiga = arvoreAntiga(jogo, dados, id);
  if (!antiga.length) return null;
  const copia = { ...jogo, build: JSON.parse(JSON.stringify(jogo.build)), entregas: [] };
  const remover = new Set(antiga.map((x) => x.indice));
  let pago = 0;
  const antes = resultadoDaBuild(copia, dados).conferencia.saldoFinal;
  copia.build.compras = copia.build.compras.filter((_, i) => !remover.has(i));
  pago = resultadoDaBuild(copia, dados).conferencia.saldoFinal - antes;
  const reembolso = Math.floor(pago * 0.8);
  copia.build.ajustes = (copia.build.ajustes || []).concat([{ descricao: 'RPG: troca de binding (20% retido)', valor: -(pago - reembolso) }]);
  const s = simularCompra(copia, dados, id);
  return { antiga: antiga.map((x) => x.op.nome), reembolso, simulacao: s, build: copia.build };
}

export function comprarNaLoja(jogo, dados, id, escolha) {
  exigirContrato(jogo);
  if (jogo.cena) throw new ErroDaPartida('Termine a cena antes de comprar.');
  const troca = !escolha ? simularTrocaDeBinding(jogo, dados, id) : null;
  if (troca) {
    if (!troca.simulacao.pode) return { ok: false, ...troca.simulacao, troca };
    jogo.build = troca.build;
    const r = comprarOpcao(jogo, dados, id);
    anotar(jogo, 'Troca de binding: ' + troca.antiga.join(', ') + ' volta para a Company (' + troca.reembolso + ' créditos de volta).');
    return { ...r, troca };
  }
  const r = comprarOpcao(jogo, dados, id, escolha);
  if (r.ok) {
    const op = Object.values(dados.categorias).flatMap((c) => c.opcoes).find((o) => o.id === id);
    anotar(jogo, 'Compra na Company: ' + (op ? op.nome : id) + (escolha ? ' [' + [].concat(escolha).join(', ') + ']' : '') + ' (' + r.custo + ' créditos).');
    const e = registrarEntrega(jogo, dados, contextoDoJogo(jogo, dados), { tipo: 'opcao', id, nome: op ? op.nome : id });
    if (e) r.entrega = e;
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

// Com Submissive and Yeetable, toda compra de pessoa usa Yeet.
export function yeetObrigatorio(jogo, dados) {
  return efeitosDoGrupo(jogo, dados).contrato.entregaDePessoa === 'yeet';
}

export function precoDePessoa(jogo, dados, pessoa, { yeet = false, usado = false, mestre = null } = {}) {
  if (mestre && !mestresPossiveis(jogo, dados, pessoa).some((m) => m.nome === mestre)) return { pode: false, erros: [mestre + ' não pode ter ' + pessoa.nome + ' como follower.'], custo: 0 };
  return simularCompraDePessoa(jogo, dados, pessoa, { yeet: yeet || yeetObrigatorio(jogo, dados), usado, mestre });
}

// Followers (minions, summons, familiares): quem é da mesma obra e de tier menor que alguém do
// séquito pode vir como follower dessa pessoa, pela metade do preço (o motor do Builder dá o desconto).
export function mestresPossiveis(jogo, dados, pessoa) {
  const t = tierComoNumero(pessoa.tier);
  return membrosDaPartida(jogo, dados).filter((m) => !m.ehContractor && m.obra && normalizarNome(m.obra) === normalizarNome(pessoa.obra || '') && m.tierNum > t).map((m) => ({ nome: m.nome, tier: m.tierNum }));
}

export function comprarPessoaDoBanco(jogo, dados, pessoa, { yeet = false, usado = false, mestre = null } = {}) {
  exigirContrato(jogo);
  if (jogo.cena) throw new ErroDaPartida('Termine a cena antes de comprar.');
  if (mestre && !mestresPossiveis(jogo, dados, pessoa).some((m) => m.nome === mestre)) throw new ErroDaPartida(mestre + ' não pode ter ' + pessoa.nome + ' como follower.');
  const comYeet = yeet || yeetObrigatorio(jogo, dados);
  const r = comprarPessoa(jogo, dados, pessoa, { yeet: comYeet, usado, mestre });
  if (r.ok) {
    anotar(jogo, 'Compra na Company: ' + pessoa.nome + ' (tier ' + pessoa.tier + ', ' + r.custo + ' créditos' + (comYeet ? ', por Yeet' : r.usado ? ', usada (Slightly Used)' : '') + (mestre ? ', follower de ' + mestre : '') + ').');
    // Slightly Used: chega de outro contractor, sem os laços que tinha lá; a relação começa mais fria.
    if (r.usado) {
      const est = jogo.membros[r.chave] || (jogo.membros[r.chave] = {});
      est.relacao = { ...RELACAO_INICIAL, amizade: 10, confianca: 20 };
    }
    estadoDoContrato(jogo);
    jogo.compradas[r.chave] = jogo.dia;
    const e = registrarEntrega(jogo, dados, contextoDoJogo(jogo, dados), { tipo: 'pessoa', chave: r.chave, nome: pessoa.nome, obra: pessoa.obra, yeet: comYeet });
    if (e) {
      r.entrega = e;
      anotar(jogo, e.lugar ? pessoa.nome + ' vai aparecer em ' + e.nomeDoLugar + ' a partir do dia ' + e.chega + '.' : pessoa.nome + ' chega no dia ' + e.chega + '.');
    }
    r.mensagens = tentarRessurreicao(jogo, dados);
    for (const m of r.mensagens) anotar(jogo, m);
  }
  return r;
}

// ---------------------------------------------------------------------------
// Serviços da Company (contrato.js)

// Troca de IMG por créditos (regras-basicas.md#tiers-imaginários): IMG que sobra vira 1000
// créditos cada, sem volta. A linha vai para os ajustes da build e o motor do Builder confere.
export function trocarImgPorCreditos(jogo, dados, quantidade) {
  exigirContrato(jogo);
  const n = Math.trunc(Number(quantidade) || 0);
  const tem = resultadoDaBuild(jogo, dados).conferencia.img.saldo;
  if (n < 1) return { ok: false, motivo: 'Escolha quantos IMG trocar.' };
  if (n > tem) return { ok: false, motivo: 'Só há ' + tem + ' IMG.' };
  const linha = trocaDeImg(dados, n, 'Troca de ' + n + ' IMG por créditos');
  (jogo.build.ajustes = jogo.build.ajustes || []).push(linha);
  anotar(jogo, 'Troca de ' + n + ' IMG por ' + linha.valor + ' créditos.');
  return { ok: true, creditos: linha.valor, img: n };
}

export function pedirEmprestimo(jogo, dados, valor) {
  exigirContrato(jogo);
  const r = pegarEmprestimo(jogo, dados, valor);
  if (r.ok) anotar(jogo, 'Empréstimo da Company: ' + r.valor + ' créditos.');
  return r;
}

export function quitarEmprestimo(jogo, dados, valor) {
  const r = pagarEmprestimo(jogo, dados, valor);
  if (r.ok) anotar(jogo, 'Pagamento do empréstimo: ' + r.valor + ' créditos.');
  return r;
}

export function devolverNaLoja(jogo, dados, indice) {
  if (jogo.cena) throw new ErroDaPartida('Termine a cena antes de devolver.');
  const r = devolverOpcao(jogo, dados, indice);
  if (r.ok) anotar(jogo, 'Devolução à Company: ' + r.nome + ' (' + r.reembolso + ' créditos de volta).');
  return r;
}

export function devolverMembro(jogo, dados, chave) {
  if (jogo.cena) throw new ErroDaPartida('Termine a cena antes de devolver alguém.');
  const r = devolverPessoa(jogo, dados, chave);
  if (r.ok) anotar(jogo, 'Devolução à Company: ' + r.nome + ' (' + r.reembolso + ' créditos de volta' + (r.cheio ? ', preço cheio' : '') + ').');
  return r;
}

export function recomprarIntensity(jogo, dados, id) {
  const r = recomprarClausula(jogo, dados, id);
  if (r.ok) anotar(jogo, 'Recompra de Intensity: ' + r.nome + ' (' + r.preco + ' créditos).');
  return r;
}

// ---------------------------------------------------------------------------
// Bindings fora da luta (vinculos.js) e treino. Vigiar, chantagear, preparar o ritual, amarrar
// e treinar gastam um período.

function acaoDeBase(jogo) {
  exigirContractorVivo(jogo);
  if (jogo.cena) throw new ErroDaPartida('Termine a cena antes.');
}

export function tatuarMembro(jogo, dados, chave, atributo) {
  acaoDeBase(jogo);
  const r = tatuar(jogo, dados, chave, atributo);
  if (r.ok) anotar(jogo, 'Uma Mystic Tattoo nova em ' + (membrosDaPartida(jogo, dados).find((m) => m.chave === chave) || {}).nome + '.');
  return r;
}

export function vigiarConhecido(jogo, dados, chave) {
  acaoDeBase(jogo);
  const r = vigiar(jogo, dados, chave);
  if (!r.ok) return r;
  r.mensagens = [r.sucesso ? 'As câmeras do Toolbox pegam ' + r.nome + ' num momento que ninguém devia ver. Registros ativos: ' + r.registros + '.' : r.nome + ' não deu brecha desta vez.'].concat(passarPeriodo(jogo, dados));
  anotar(jogo, r.mensagens[0]);
  return r;
}

export function chantagearConhecido(jogo, dados, chave) {
  acaoDeBase(jogo);
  const r = chantagear(jogo, dados, chave);
  if (!r.ok) return r;
  const msgs = [];
  if (!r.cedeu) msgs.push(r.nome + ' não cede. Os registros continuam guardados.');
  else if (r.capturou) {
    msgs.push(r.nome + ' cede pela quinta vez e não consegue mais pensar em desafiar ' + (jogo.build.contractor || 'o contractor') + '.');
    msgs.push(...capturar(contextoDoJogo(jogo, dados), r.pessoa, 'entra em Compliance para sempre', 'imediato'));
  } else msgs.push(r.nome + ' cede e entra em Compliance (' + r.compliances + ' de 5).');
  r.mensagens = msgs.concat(passarPeriodo(jogo, dados));
  anotar(jogo, msgs[0]);
  return r;
}

export function prepararORitual(jogo, dados) {
  acaoDeBase(jogo);
  const r = prepararRitual(jogo, dados);
  if (!r.ok) return r;
  r.mensagens = ['O ritual fica pronto: Ressonância ' + r.ressonancia + ' de ' + r.maximo + '.'].concat(passarPeriodo(jogo, dados));
  anotar(jogo, r.mensagens[0]);
  return r;
}

export function amarrarConhecido(jogo, dados, chave) {
  acaoDeBase(jogo);
  const r = amarrar(jogo, dados, chave);
  if (!r.ok) return r;
  r.mensagens = ['A Arte da amarração gasta ' + r.custo + ' de Ressonância.']
    .concat(capturar(contextoDoJogo(jogo, dados), r.pessoa, 'sente a amarração se fechar', 'imediato'), passarPeriodo(jogo, dados));
  return r;
}

// Lures de convívio (lures.js): cozinhar, cuidar, ensinar. Gastam um período.
export function conviverCom(jogo, dados, chave, acao) {
  acaoDeBase(jogo);
  const r = conviver(jogo, dados, chave, acao);
  if (!r.ok) return r;
  anotar(jogo, r.mensagens.join(' '));
  r.mensagens = r.mensagens.concat(passarPeriodo(jogo, dados));
  return r;
}

// Treinar: um período de treino dá experiência a quem luta; em lugar de treino, o dobro.
export function treinar(jogo, dados) {
  acaoDeBase(jogo);
  const ctx = contextoDoJogo(jogo, dados);
  const lugarDeTreino = (ctx.lugar.tags || []).some((t) => TAGS_DE_TREINO.includes(t));
  const salaoDoStronghold = ctx.lugar.casa && comodosDoStronghold(jogo).has('treino');
  const acelerado = ctx.lugar.casa && treinoAceleradoEmCasa(jogo, dados); // Laws of Reality
  const xp = experienciaDoTreino(ctx.local.dr) * (salaoDoStronghold ? 3 : lugarDeTreino ? 2 : 1) * (acelerado ? 2 : 1);
  const ativos = ctx.membros.filter((m) => m.ativo);
  const msgs = ['O séquito treina em ' + ctx.lugar.nome + (lugarDeTreino ? ', um bom lugar para isso' : '') + (acelerado ? ', com o tempo acelerado pelas Laws of Reality' : '') + ': +' + xp + ' de experiência.'];
  msgs.push(...darExperiencia(jogo, ativos.map((m) => m.chave), xp, Object.fromEntries(ativos.map((m) => [m.chave, m.nome]))));
  depoisDoTreino(jogo, dados, ativos.map((m) => m.chave));
  msgs.push(...treinarPotencial(jogo, dados)); // Added Potential
  anotar(jogo, msgs[0]);
  msgs.push(...mensagensDeEventos(ctx, registrarEvento(jogo, { tipo: 'treino', local: ctx.local.mundo })));
  return msgs.concat(passarPeriodo(jogo, dados));
}

function nomeDoLugarDoEvento(mapa, e) {
  if (typeof e.lugar === 'string') {
    const l = mapa.lugares.find((x) => x.id === e.lugar);
    return l ? l.nome : '';
  }
  return '';
}

// Serviços do lugar (servicos.js). Os que pedem tempo gastam um período.
export function usarServicoAqui(jogo, dados, id, opcoes = {}) {
  acaoDeBase(jogo);
  const r = usarServico(jogo, dados, lugarAtual(jogo, dados), id, opcoes);
  if (!r.ok) return r;
  anotar(jogo, r.servico.nome + ': ' + r.mensagens.join(' '));
  if (r.gastaPeriodo) r.mensagens = r.mensagens.concat(passarPeriodo(jogo, dados));
  return r;
}

// Relações (relacoes.js): conversar com um membro, uma vez por dia; ligar o romance opcional.
export function conversarCom(jogo, dados, chave) {
  exigirContractorVivo(jogo);
  if (jogo.cena) throw new ErroDaPartida('Termine a cena antes.');
  const r = conversar(jogo, dados, chave);
  if (r.ok) anotar(jogo, r.mensagens[0]);
  return r;
}

export function definirRomance(jogo, ligado) {
  return ligarRomance(jogo, ligado);
}

// Stronghold (stronghold.js): dedicar, nomear o Commander, construir Layers e Gateways, e
// atravessar um Gateway pronto (da Citadel, a casa).
export function dedicarAoStronghold(jogo, dados, chave, sim) {
  exigirContrato(jogo);
  if (jogo.cena) throw new ErroDaPartida('Termine a cena antes.');
  const r = dedicar(jogo, dados, chave, sim);
  if (r.ok) for (const m of r.mensagens) anotar(jogo, m);
  return r;
}

export function comandanteDoStronghold(jogo, dados, chave) {
  return nomearComandante(jogo, dados, chave);
}

// ---------------------------------------------------------------------------
// Help Desk Hotline (servicos-e-missoes.md#suporte): de graça, a qualquer hora. O atendente vê a
// última semana do grupo e sugere saídas: o próximo passo da história, a dívida, quem está fraco,
// e se ainda há lugar escondido neste mundo.
export function ligarParaOSuporte(jogo, dados) {
  exigirContrato(jogo);
  const ctx = contextoDoJogo(jogo, dados);
  const dicas = [];
  const h = resumoDaHistoria(jogo, dados);
  if (h && !h.concluida) {
    dicas.push('A história deste mundo segue em ' + (h.lugares.map((l) => l.nome).join(' ou ') || 'algum lugar do mapa') + (h.periodoCerto ? ', ' + (NOME_DO_PERIODO_NO_SUPORTE[h.periodoCerto] || h.periodoCerto) : '') + ': "' + h.capitulo + '".');
  }
  if (ctx.r.conferencia.divida) dicas.push('Com dívida, a Company corta quase tudo: a missão obrigatória em Missões resolve.');
  const fracos = ctx.membros.filter((m) => m.ativo && m.pv < m.pvMax * 0.4).map((m) => m.nome);
  if (fracos.length) dicas.push(fracos.join(', ') + (fracos.length > 1 ? ' estão' : ' está') + ' muito ferido(s): descansar, ou um curandeiro antes de outra luta.');
  const escondidos = escondidosPorDescobrir(jogo, ctx.local, ctx.mapa).length;
  if (escondidos) dicas.push('Os registros da Company mostram ' + (escondidos > 1 ? escondidos + ' lugares' : 'um lugar') + ' neste mundo que o grupo ainda não achou. Trilhas e rumores costumam levar até lá.');
  if (!dicas.length) dicas.push('Nada de urgente na sua semana. As missões do app e explorar continuam sendo o melhor caminho.');
  anotar(jogo, 'Ligação para o suporte da Company.');
  return { ok: true, mensagens: ['O atendente do suporte revê a sua última semana.'].concat(dicas) };
}

const NOME_DO_PERIODO_NO_SUPORTE = { manha: 'de manhã', tarde: 'à tarde', noite: 'à noite' };

// Clientes da Company (servicos-e-missoes.md#clientes): quem compra clones dos subjects revendidos.
// Raro: com alguém vendido, 2% por dia de cruzar com um cliente e o clone, com as tatuagens da Company.
export const CHANCE_DE_CLIENTE = 0.02;
function clienteDoDia(jogo, dados) {
  const vendidas = (jogo.build.companions || []).filter((c) => c.estado === 'vendida' && c.papel !== 'figurante');
  if (!vendidas.length || !passouNaChance(jogo.sorte, CHANCE_DE_CLIENTE)) return [];
  const v = sortearDaLista(jogo.sorte, vendidas);
  return ['Um cliente da Company cruza o caminho do grupo. Ao lado dele vem um clone de ' + v.nome + ', com as tatuagens da Company ligadas ao novo dono. O clone não reconhece ninguém.'];
}

// ---------------------------------------------------------------------------
// Other Perks com peça própria (perks.js)

// Power Swap: o membro (ou o contractor) troca de poder; o tier muda, e o motor cobra a diferença.
export function trocarPoder(jogo, dados, chave, para, poder) {
  exigirContrato(jogo);
  const m = membrosDaPartida(jogo, dados).find((x) => x.chave === chave);
  if (!m) throw new ErroDaPartida('Essa pessoa não está no séquito.');
  const novo = tierComoNumero(para);
  const est = estadoDoMembro(jogo, chave);
  const de = est.tierSwap || tierComoNumero(m.tier);
  if (!(novo >= 1 && novo <= 10) || novo === de) return { ok: false, motivo: 'Escolha um tier diferente, de 1 a 10.' };
  const r = comprarPowerSwap(jogo, dados, { poder: (poder || 'poder de tier ' + novo) + ', em ' + m.nome, de, para: novo, situacao: m.ehContractor ? 'nova' : 'comprada' });
  if (!r.ok) return { ok: false, motivo: r.erros.join(' ') };
  est.tierSwap = novo;
  const msg = 'Power Swap: ' + m.nome + ' troca de poder e passa a lutar como tier ' + novo + ' (' + (r.custo >= 0 ? r.custo + ' créditos' : 'devolve ' + -r.custo + ' créditos') + ').';
  anotar(jogo, msg);
  return { ok: true, custo: r.custo, mensagens: [msg] };
}

// Meta Shift: o sacrifício de material de ficção no mundo atual.
export function fazerMetaShift(jogo, dados) {
  exigirContrato(jogo);
  if (jogo.cena) throw new ErroDaPartida('Termine a cena antes.');
  const ctx = contextoDoJogo(jogo, dados);
  const r = sacrificarMaterial(jogo, dados, ctx.local, (faccao, valor) => mudarReputacao(jogo, ctx.local, ctx.mapa, faccao, valor, { comRivais: false }));
  if (r.ok) for (const m of r.mensagens) anotar(jogo, m);
  return r;
}

// Blank Slate: abre o app com os mundos visitados, cada um como um paralelo intocado.
export function abrirParaleloNovo(jogo, dados) {
  exigirContractorVivo(jogo);
  if (jogo.cena) throw new ErroDaPartida('Termine a cena antes.');
  if (!temBlankSlate(jogo, dados)) throw new ErroDaPartida('Isso pede Blank Slate.');
  const ctx = contextoDoJogo(jogo, dados);
  const p = abrirPonte(jogo, ctx);
  if (!p) throw new ErroDaPartida('Ainda não há outro mundo visitado.');
  p.motivo = 'paralelo';
  for (const o of p.opcoes) o.paralelo = true;
  return p;
}

function temOpcaoNaBuild(ctx, id) {
  return ((ctx.r.posse || {})[id] || 0) > 0;
}

// O grupo está num Dominion: em casa ou num Bastion pronto.
function emDominio(jogo, dados, ctx) {
  if (ctx.lugar && ctx.lugar.casa) return true;
  return !!(ctx.lugar && bastiaoEm(jogo, chaveDoMundo(ctx.local), ctx.lugar.id));
}

// Corruption do Stronghold, a cada dia (stronghold.md, perks de DP):
//   Commerce Room: a cada 7 dias, o comércio do Stronghold rende 10% do DP total (mínimo 5).
//   Icon of Corruption (pede tema): a cada 7 dias, Loot do tema aparece em cada Bastion: 5 créditos
//   por Bastion pronto.
//   Broadcast Room (pede Dungeon Core): a vidência do Core mostra os lugares escondidos dos mundos
//   onde há Bastion.
function corrupcaoDoDia(jogo, dados) {
  if (!resumoDoStronghold(jogo, dados)) return [];
  const msgs = [];
  const semana = jogo.dia % 7 === 0;
  const dp = devotionPoints(jogo, dados).total;
  if (semana && temNoStronghold(jogo, dados, 'commerce-room-hotel-california') && dp > 0) {
    const v = Math.max(5, Math.round(dp * 0.1));
    lancarCreditos(jogo, 'Commerce Room: a semana do Stronghold', v);
    msgs.push('O comércio do Stronghold fecha a semana: +' + v + ' créditos.');
  }
  const prontos = bastioesProntos(jogo);
  if (semana && prontos.length && temNoStronghold(jogo, dados, 'icon-of-corruption') && temasDoStronghold(jogo, dados).length) {
    const v = 5 * prontos.length;
    lancarCreditos(jogo, 'Icon of Corruption: Loot dos Bastions', v);
    msgs.push('A corrupção do tema se espalha em volta dos Bastions e deixa Loot: +' + v + ' créditos.');
  }
  if (temNoStronghold(jogo, dados, 'broadcast-room-eye-of-sauron') && temNoStronghold(jogo, dados, 'dungeon-core')) {
    for (const b of prontos) {
      const local = { mundo: b.mundo, condicao: b.condicao, dr: b.dr };
      for (const l of escondidosPorDescobrir(jogo, local, mapaDoMundo(dados, local))) {
        descobrirLugar(jogo, local, l.id);
        msgs.push('O Dungeon Core enxerga longe: ' + l.nome + ' (' + b.mundo + ').');
      }
    }
  }
  return msgs;
}

// Bastion no lugar onde o grupo está (fora de casa).
export function erguerBastionAqui(jogo, dados) {
  exigirContrato(jogo);
  if (jogo.cena) throw new ErroDaPartida('Termine a cena antes.');
  const ctx = contextoDoJogo(jogo, dados);
  if (ctx.lugar.casa) throw new ErroDaPartida('A casa já é a Citadel; o Bastion vai para outro lugar.');
  const r = erguerBastion(jogo, dados, { chave: chaveDoMundo(ctx.local), mundo: ctx.local.mundo, condicao: ctx.local.condicao || '', dr: ctx.local.dr, lugar: ctx.lugar.id, nomeDoLugar: ctx.lugar.nome });
  if (r.ok) for (const m of r.mensagens) anotar(jogo, m);
  return r;
}

export function abrirTunelDoStronghold(jogo, dados, indice) {
  exigirContrato(jogo);
  const r = abrirTunel(jogo, dados, indice);
  if (r.ok) for (const m of r.mensagens) anotar(jogo, m);
  return r;
}

// Pelo Tunnel: de casa até o Bastion (mesmo em outro mundo), ou do Bastion para casa. Não gasta período.
export function atravessarTunel(jogo, dados, indice) {
  exigirContractorVivo(jogo);
  if (jogo.cena) throw new ErroDaPartida('Termine a cena antes.');
  const b = bastioesProntos(jogo).find((x) => x.indice === indice && x.tunel);
  if (!b) throw new ErroDaPartida('Não há Tunnel até esse Bastion.');
  const ctx = contextoDoJogo(jogo, dados);
  if (ctx.lugar.casa) {
    if (chaveDoMundo(ctx.local) !== b.chave) {
      registrarMundo(jogo, { mundo: b.mundo, condicao: b.condicao, dr: b.dr });
      atualizarOfertas(contextoDoJogo(jogo, dados), efeitosDoGrupo(jogo, dados).missao, { forcar: true });
    }
    mudarDeLugar(jogo, dados, b.lugar);
    anotar(jogo, 'Pelo Tunnel, o grupo sai da Citadel no Bastion de ' + b.nomeDoLugar + '.');
    return ['O grupo atravessa o Tunnel e sai no Bastion de ' + b.nomeDoLugar + ' (' + b.mundo + ').'].concat(conferirVariacoes(jogo, dados));
  }
  if (chaveDoMundo(ctx.local) === b.chave && ctx.lugar.id === b.lugar) {
    mudarDeLugar(jogo, dados, LUGAR_DA_CASA);
    anotar(jogo, 'Pelo Tunnel, o grupo volta do Bastion para a Citadel.');
    return ['O grupo atravessa o Tunnel de volta para a Citadel.'];
  }
  throw new ErroDaPartida('O Tunnel liga a Citadel ao Bastion: é preciso estar num dos dois.');
}

export function construirNoStronghold(jogo, dados, oque) {
  exigirContrato(jogo);
  const r = oque === 'gateway' ? construirGateway(jogo, dados) : construirCamada(jogo, dados, oque);
  if (r.ok) for (const m of r.mensagens) anotar(jogo, m);
  return r;
}

export function atravessarGateway(jogo, dados) {
  exigirContractorVivo(jogo);
  if (jogo.cena) throw new ErroDaPartida('Termine a cena antes.');
  const ctx = contextoDoJogo(jogo, dados);
  if (!ctx.lugar.casa || !gatewayPronto(jogo)) throw new ErroDaPartida('Não há Gateway pronto na Citadel.');
  const p = abrirPortal(jogo, ctx, efeitosDoGrupo(jogo, dados), 'gateway');
  if (p) {
    usarGateway(jogo);
    anotar(jogo, 'O Gateway da Citadel se abre para outros mundos.');
  }
  return p;
}

// Missões: renovar a lista do app e recusar o item de uma concluída.
export function renovarMissoes(jogo, dados) {
  exigirContrato(jogo);
  return renovarOfertas(contextoDoJogo(jogo, dados), efeitosDoGrupo(jogo, dados).missao);
}

export function recusarItemDaMissao(jogo, dados, id) {
  exigirContrato(jogo);
  const r = recusarItem(jogo, id);
  if (r.ok) anotar(jogo, 'Recompensa trocada por créditos: ' + r.nome + '.');
  return r;
}

export function situacaoDasMissoes(jogo) {
  return { ativas: missoesAtivas(jogo).length, renovacoes: renovacoesRestantes(jogo) };
}

// Rainbow Bridge: da sala de portais da casa, vai-se a qualquer mundo já visitado.
export function usarRainbowBridge(jogo, dados) {
  exigirContractorVivo(jogo);
  if (jogo.cena) throw new ErroDaPartida('Termine a cena antes.');
  const ctx = contextoDoJogo(jogo, dados);
  if (!ctx.lugar.casa || !comodosDaCasa(jogo, dados).has('portais')) throw new ErroDaPartida('A sala de portais fica em casa, e pede Rainbow Bridge.');
  const p = abrirPonte(jogo, ctx);
  if (!p) throw new ErroDaPartida('Ainda não há outro mundo visitado para onde ir.');
  return p;
}

// Open Exploration com Exit Stage Left: o portal abre quando ele quiser.
export function abrirPortalAgora(jogo, dados) {
  if (jogo.cena) throw new ErroDaPartida('Termine a cena antes de abrir o portal.');
  const g = efeitosDoGrupo(jogo, dados);
  if (!(g.contrato.exploracao === 'aberta' && g.viagem.includes('portal'))) throw new ErroDaPartida('Só Open Exploration com Exit Stage Left abre o portal à vontade.');
  if (jogo.portal.aberto) return jogo.portal.aberto;
  const p = abrirPortal(jogo, contextoDoJogo(jogo, dados), g, 'portal');
  if (p) anotar(jogo, 'O portal do Exit Stage Left se abre.');
  return p;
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
  if (m && m.obrigatoria) throw new ErroDaPartida('Missão obrigatória da dívida não se abandona.');
  const ok = abandonarMissao(jogo, id);
  if (ok) anotar(jogo, 'Missão abandonada: ' + m.titulo + '.');
  return ok;
}

export function viajarPeloPortal(jogo, dados, indice) {
  if (jogo.cena) throw new ErroDaPartida('Termine a cena antes de viajar.');
  const escolhido = jogo.portal.aberto && jogo.portal.aberto.opcoes[indice];
  if (escolhido && escolhido.paralelo) zerarMundo(jogo, escolhido); // Blank Slate
  const destino = viajar(jogo, indice);
  if (!destino) return null;
  anotar(jogo, 'Viagem para ' + destino.mundo + (destino.condicao ? ' (' + destino.condicao + ')' : '') + ', DR ' + destino.dr + '.');
  {
    const c = contextoDoJogo(jogo, dados);
    lembrarFato(jogo, { local: c.local, lugar: c.lugar, tipo: 'chegada', texto: 'O grupo chegou a ' + destino.mundo + (destino.condicao ? ' (' + destino.condicao + ')' : '') + ', em ' + c.lugar.nome + '.', chave: 'chegada' });
  }
  destino.mensagens = conferirVariacoes(jogo, dados);
  atualizarOfertas(contextoDoJogo(jogo, dados), efeitosDoGrupo(jogo, dados).missao, { forcar: true });
  return destino;
}

export function ficarNoMundo(jogo) {
  fecharPortal(jogo);
  anotar(jogo, 'O grupo decide ficar.');
}

// ---------------------------------------------------------------------------
// Modo administrador (administrador.js): só desta partida; cada uso fica no diário.

export function definirAdministrador(jogo, ligado) {
  const antes = !!(jogo.homebrew && jogo.homebrew.desde != null);
  const ativo = ligarAdministrador(jogo, ligado);
  if (ativo && !antes) anotar(jogo, 'Modo administrador ligado: esta partida passa a ser homebrew.');
  return ativo;
}

export function ajustarComoAdministrador(jogo, dados, pedido) {
  const r = ajusteDeAdministrador(jogo, dados, pedido);
  if (r.ok) anotar(jogo, 'Homebrew: ' + [r.creditos ? (r.creditos > 0 ? '+' : '') + r.creditos + ' créditos' : '', r.img ? (r.img > 0 ? '+' : '') + r.img + ' IMG' : ''].filter(Boolean).join(' e ') + ' (' + r.descricao + ').');
  return r;
}

export function trocarBuildComoAdministrador(jogo, dados, texto) {
  const r = aplicarBuildEditada(jogo, dados, texto);
  if (r.ok) anotar(jogo, 'Homebrew: a build da partida foi editada à mão.');
  return r;
}

// Para o painel: o estado do modo e, para cada companion, a idade e o que dá para mudar.
export function painelDoAdministrador(jogo, dados) {
  const r = resumoDoAdministrador(jogo);
  const manuais = estadoDoAdministrador(jogo).idades;
  r.pessoas = membrosDaPartida(jogo, dados).filter((m) => !m.ehContractor).map((m) => {
    const e = estadoDaIdade(jogo, dados, m);
    const p = idadeManualPermitida(jogo, dados, m);
    return { chave: m.chave, nome: m.nome, obra: m.obra, texto: textoDaIdade(e), estado: e.estado, pode: p.pode, eras: p.eras || [], motivo: p.motivo, manual: manuais[m.chave] || null };
  });
  return r;
}

export function idadeComoAdministrador(jogo, dados, chave, escolha) {
  const m = membrosDaPartida(jogo, dados).find((x) => x.chave === chave);
  if (!m) return { ok: false, motivo: 'Essa pessoa não está no séquito.' };
  const r = escolha ? definirIdadeManual(jogo, dados, m, escolha) : apagarIdadeManual(jogo, m);
  if (r.ok) anotar(jogo, escolha ? 'Homebrew: idade de ' + m.nome + ' definida à mão.' : 'Homebrew: idade de ' + m.nome + ' volta ao dado da obra.');
  return r;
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


// ---------------------------------------------------------------------------
// Combate em equipe (equipe.js)

export function definirFormacao(jogo, dados, id) {
  if (!escolherFormacao(jogo, id)) throw new ErroDaPartida('Formação desconhecida.');
  return FORMACOES[id];
}

// Para o Séquito: a formação e os pares que lutam bem juntos (só de quem está no grupo ativo).
export function resumoDaEquipe(jogo, dados) {
  const ctx = contextoDoJogo(jogo, dados);
  const { lutam } = separarLutadores(jogo, dados, ctx.membros, ctx.local.mundo);
  return { formacao: formacaoDoJogo(jogo), formacoes: FORMACOES, pares: paresDaEquipe(jogo, lutam) };
}

// ---------------------------------------------------------------------------
// Perfil, enciclopédia e conquistas (relacoes.js, registro.js)

export function perfilDaCompanion(jogo, dados, chave) {
  return perfilDoMembro(jogo, dados, chave);
}

export function enciclopedia(jogo, dados) {
  return enciclopediaDaPartida(jogo, dados);
}

export function conquistasDaPartida(jogo, dados) {
  return resumoDasConquistas(jogo, dados);
}

// ---------------------------------------------------------------------------
// Melhorias da casa (casa.js): créditos viram linha de ajuste da build.

export function resumoDaCasa(jogo, dados) {
  if (!lugarDaCasa(jogo, dados)) return null;
  const leis = leisDaCasa(jogo, dados);
  const nomes = [...leis].map((id) => (LEIS_DA_CASA[id] ? LEIS_DA_CASA[id].nome : id === 'tax' ? 'Tax Laws' : null)).filter(Boolean);
  return { melhorias: melhoriasDaCasa(jogo, dados), santuario: comodosDaCasa(jogo, dados).has('santuario'), leis: nomes };
}

export function comprarMelhoriaDaCasa(jogo, dados, id) {
  exigirContrato(jogo);
  const m = melhoriasDaCasa(jogo, dados).find((x) => x.id === id);
  if (!m) throw new ErroDaPartida('Melhoria desconhecida.');
  if (!m.disponivel) throw new ErroDaPartida('A casa ainda não comporta isso.');
  if (m.feita) throw new ErroDaPartida('Já está feito.');
  const r = resultadoDaBuild(jogo, dados);
  if (r.conferencia.divida) throw new ErroDaPartida('Com dívida, a Company não paga nada por você.');
  if (r.conferencia.saldoFinal < m.preco) throw new ErroDaPartida('Créditos insuficientes.');
  lancarCreditos(jogo, 'Casa: ' + m.nome, -m.preco);
  registrarMelhoria(jogo, m.id);
  anotar(jogo, 'A casa ganhou: ' + m.nome + '.');
  return m;
}

// ---------------------------------------------------------------------------
// Ação livre (improviso): o que o jogador escreveu e o interpretador (interpretador.js) não ligou a
// nenhuma ação pronta vira um teste curto, com um efeito pequeno e seguro (EFEITOS_DE_IMPROVISO). A
// prévia diz antes quem tenta, a chance e o que pode ganhar; só `improvisar` mexe na partida.

function modeloDeImproviso(dados, id) {
  const lista = ((dados.jogo && dados.jogo.interpretador) || {}).improvisos || [];
  return lista.find((m) => m.id === id) || null;
}

function quemImprovisa(ctx, modelo, chave) {
  const teste = { tipo: modelo.tipo, dificuldade: modelo.dificuldade };
  const escolhida = chave && ctx.membros.find((m) => m.chave === chave && m.ativo && m.pv > 0 && !m.ehContractor);
  if (escolhida && TIPOS_DE_TESTE[modelo.tipo] && TIPOS_DE_TESTE[modelo.tipo].quem !== 'contractor') {
    return infoDoTeste({ ...ctx, membros: ctx.membros.filter((m) => m.chave === escolhida.chave || m.ehContractor).map((m) => (m.ehContractor ? { ...m, ativo: false } : m)) }, teste);
  }
  return infoDoTeste(ctx, teste);
}

function textoDoEfeitoDoImproviso(ef) {
  if (!ef) return 'nada além da experiência da tentativa';
  if (ef.xp) return 'um pouco de experiência';
  if (ef.creditos) return 'alguns créditos';
  if (ef.curar) return 'um descanso que cura o grupo';
  if (ef.afinidadeLocal) return 'a boa vontade de quem vive aqui';
  if (ef.relacao) return 'aproximar o grupo';
  if (ef.pista) return 'uma pista anotada no diário';
  return 'um pequeno ganho';
}

export function previaDoImproviso(jogo, dados, { modelo: id, companion = null } = {}) {
  exigirContractorVivo(jogo);
  const modelo = modeloDeImproviso(dados, id);
  if (!modelo) throw new ErroDaPartida('Não sei como tentar isso.');
  const ctx = contextoDoJogo(jogo, dados);
  const t = quemImprovisa(ctx, modelo, companion);
  return {
    nome: modelo.nome,
    tipo: modelo.tipo,
    teste: t.nome,
    chance: t.chance,
    membro: t.membro.nome,
    ganho: textoDoEfeitoDoImproviso(modelo.efeito),
    gastaPeriodo: true,
    texto: 'Tentar: ' + modelo.nome + '. ' + t.membro.nome + ' tenta (' + t.nome + ', ' + Math.round(t.chance * 100) + '%). Se der certo: ' + textoDoEfeitoDoImproviso(modelo.efeito) + '. Gasta um período; falhar não tem outro custo.',
  };
}

function efeitosDoImproviso(ctx, ef, sucessoTexto) {
  if (!ef) return [];
  if (ef.xp) return [{ xp: Math.max(1, Math.min(10, Number(ef.xp) || 1)) }];
  if (ef.creditos) return [{ creditos: typeof ef.creditos === 'number' ? Math.min(10, ef.creditos) : ef.creditos === 'dr/2' ? 'dr / 2' : 'dr' }];
  if (ef.curar) return [{ curar: Math.max(5, Math.min(25, Number(ef.curar) || 5)) }];
  if (ef.relacao) return ctx.companion ? [{ relacao: { ...ef.relacao, quem: 'companion' } }] : [];
  if (ef.pista) return [{ diario: 'Pista em ' + ctx.lugar.nome + ': ' + sucessoTexto }];
  if (ef.afinidadeLocal) return [{ lembrar: { tipo: 'ajuda', texto: 'O grupo ajudou o pessoal de ' + ctx.lugar.nome + '.', chave: 'improviso:' + ctx.lugar.id, eco: 'Em {lugar}, ainda comentam a ajuda do grupo.', peso: 1 } }];
  return [];
}

export function improvisar(jogo, dados, { modelo: id, companion = null } = {}) {
  exigirContractorVivo(jogo);
  if (jogo.cena) throw new ErroDaPartida('Já há uma cena em andamento.');
  const modelo = modeloDeImproviso(dados, id);
  if (!modelo) throw new ErroDaPartida('Não sei como tentar isso.');
  const ctx0 = contextoDoJogo(jogo, dados);
  const t = quemImprovisa(ctx0, modelo, companion);
  const ctx = { ...ctx0, companion: t.membro.ehContractor ? null : t.membro };
  const sucesso = passouNaChance(jogo.sorte, t.chance);
  jogo.cena = { tipo: 'situacao', id: null, improviso: modelo.id, titulo: modelo.nome, fase: 'escolha', gastaPeriodo: true, categoria: 'build' };
  const vars = variaveisDoTexto(ctx);
  const sucessoTexto = paragrafos(modelo.sucesso, vars, ctx).join(' ');
  const niveis = darExperiencia(jogo, [t.membro.chave], Math.max(1, Math.round(t.dificuldade)) * (sucesso ? 2 : 1), { [t.membro.chave]: t.membro.nome });
  aplicarRamo(ctx, { texto: [modelo.texto, sucesso ? modelo.sucesso : modelo.falha], efeitos: sucesso ? efeitosDoImproviso(ctx, modelo.efeito, sucessoTexto) : [] });
  const cena = jogo.cena;
  cena.escolha = modelo.nome;
  cena.teste = { nome: t.nome, tipo: t.tipo, chance: t.chance, sucesso, membro: t.membro.nome, chave: t.membro.chave };
  cena.mudancas = cena.mudancas.concat(niveis);
  cena.mudancas.push(...mensagensDeEventos(ctx, registrarEvento(jogo, { tipo: 'teste', teste: t.tipo, sucesso, local: ctx.local.mundo })));
  cena.vozes = vozDoResultado(jogo, dados, cena, ctx0);
  anotar(jogo, modelo.nome + ' (' + t.nome + ', ' + (sucesso ? 'sucesso' : 'falha') + ')');
  return cena;
}

// ---------------------------------------------------------------------------
// Para a tela: o painel da aventura, o mapa, a crônica e o contexto do interpretador de texto livre.

const NOME_DO_HUMOR = { ferida: 'ferida', distante: 'distante', proxima: 'próxima', neutra: 'tranquila' };

export function painelDaAventura(jogo, dados) {
  const ctx = contextoDoJogo(jogo, dados);
  const h = resumoDaHistoria(jogo, dados);
  const tema = ctx.mapa.tema || null;
  return {
    mundo: ctx.local.mundo,
    condicao: ctx.local.condicao || '',
    dr: ctx.local.dr,
    clima: tema && tema.clima ? tema.clima : '',
    tema,
    lugar: { id: ctx.lugar.id, nome: ctx.lugar.nome, tags: ctx.lugar.tags || [] },
    dia: jogo.dia,
    periodo: ctx.periodo,
    historia: h && !h.concluida ? { titulo: h.titulo, capitulo: h.capitulo, numero: h.numero, total: h.total, podeSeguir: h.podeSeguir } : h ? { titulo: h.titulo, concluida: true, final: h.final } : null,
    fios: fiosDaHistoria(jogo, ctx),
    grupo: ctx.membros.filter((m) => m.ativo).map((m) => ({
      chave: m.chave,
      nome: m.nome,
      ehContractor: !!m.ehContractor,
      pv: m.pv,
      pvMax: m.atributos.pvMax,
      nivel: m.nivel,
      humor: m.ehContractor ? null : NOME_DO_HUMOR[humorDaCompanion(jogo, dados, m)] || null,
    })),
    porPerto: quemEstaAqui(ctx.mapa, ctx.lugar.id, ctx.periodo).filter((n) => !estaNaBuild(jogo, n, ctx.mapa.obra || '')),
    eventos: eventosHoje(ctx.mapa, jogo.dia, ctx).map((e) => e.nome),
    tensao: estadoDoDiretor(jogo).tensao,
    missoes: jogo.missoes.filter((m) => m.situacao === 'andamento').map((m) => ({ id: m.id, titulo: m.titulo, prazo: m.prazo })),
  };
}

export function mapaDaPartida(jogo, dados) {
  const ctx = contextoDoJogo(jogo, dados);
  const h = resumoDaHistoria(jogo, dados);
  const daHistoria = new Set(h && !h.concluida ? h.lugares.map((l) => l.id) : []);
  const eventos = eventosHoje(ctx.mapa, jogo.dia, ctx);
  const casa = lugarDaCasa(jogo, dados);
  const visiveis = ctx.mapa.lugares.filter((l) => (!l.quando || avaliarCondicao(l.quando, ctx)) && lugarDescoberto(jogo, ctx.local, l)).concat(casa ? [casa] : []);
  const lugares = visiveis.map((l) => ({
    id: l.id,
    nome: l.nome,
    descricao: l.descricao || '',
    tags: l.tags || [],
    aqui: l.id === ctx.lugar.id,
    historia: daHistoria.has(l.id),
    escondido: !!l.escondido,
    casa: !!l.casa,
    gente: quemEstaAqui(ctx.mapa, l.id, ctx.periodo).filter((n) => !estaNaBuild(jogo, n, ctx.mapa.obra || '')).slice(0, 4),
    eventos: eventos.filter((e) => nomeDoLugarDoEvento(ctx.mapa, e) === l.nome).map((e) => e.nome),
    lembrancas: fatosLembrados(jogo, { mundo: chaveDoMundo(ctx.local), limite: 200 }).filter((f) => f.lugar === l.id && f.peso >= 2).length,
  }));
  return { mundo: ctx.local.mundo, generico: !!ctx.mapa.generico, porDescobrir: escondidosPorDescobrir(jogo, ctx.local, ctx.mapa).length || 0, lugares, tema: ctx.mapa.tema || null };
}

export function cronicaDaPartida(jogo, dados) {
  const ctx = contextoDoJogo(jogo, dados);
  const contractor = ctx.membros.find((m) => m.ehContractor);
  return {
    resumo: resumoDaAventura(jogo, { contractor: contractor ? contractor.nome : 'O contractor', mundoAtual: ctx.local.mundo }),
    cronica: cronicaDaAventura(jogo),
    marcantes: pessoasMarcantes(jogo),
  };
}

// O contexto que o interpretador de texto livre (interpretador.js) recebe: só nomes, ids e números
// do que está na tela agora. Nada da build vai junto.
export function contextoParaInterpretar(jogo, dados, { combate = null } = {}) {
  const ctx = contextoDoJogo(jogo, dados);
  const c = jogo.cena;
  const tela = !c ? 'base' : c.tipo === 'combate' ? 'combate' : 'cena';
  const h = !c ? resumoDaHistoria(jogo, dados) : null;
  const visiveis = ctx.mapa.lugares.filter((l) => (!l.quando || avaliarCondicao(l.quando, ctx)) && lugarDescoberto(jogo, ctx.local, l));
  const out = {
    tela,
    lugarAtual: ctx.lugar.id,
    lugares: visiveis.map((l) => ({ id: l.id, nome: l.nome, tags: l.tags || [] })),
    sequito: ctx.membros.filter((m) => !m.ehContractor).map((m) => ({ chave: m.chave, nome: m.nome, ativo: !!m.ativo, tags: m.tags || [] })),
    pessoasAqui: quemEstaAqui(ctx.mapa, ctx.lugar.id, ctx.periodo),
    escolhas: [],
    acoesDeCombate: [],
    alvosDeCombate: [],
    podeSeguirHistoria: !!(h && h.podeSeguir),
    missoes: jogo.missoes.filter((m) => m.situacao === 'andamento').map((m) => ({ id: m.id, titulo: m.titulo })),
    contractor: (ctx.membros.find((m) => m.ehContractor) || {}).nome || '',
  };
  if (tela === 'cena' && c.fase === 'escolha') {
    out.escolhas = escolhasDaCena(ctx).map((e) => ({ indice: e.indice, texto: e.texto, teste: e.teste ? { tipo: e.teste.tipo, nome: e.teste.nome, chance: e.teste.chance } : undefined }));
  }
  if (tela === 'combate' && combate) {
    out.acoesDeCombate = combate.acoes.map((a) => ({ id: a.id, nome: a.nome }));
    out.alvosDeCombate = c.combate.combatentes.filter((x) => x.lado === 'inimigos' && !x.fora && !x.capturado).map((x) => ({ indice: x.id, nome: x.nome, pv: x.pv }));
  }
  return out;
}
