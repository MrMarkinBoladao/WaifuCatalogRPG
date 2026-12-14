// A página: telas, botões e gravação automática. Toda regra mora nos módulos puros; aqui só se
// desenha o estado e se chamam as funções de jogo.js.
import {
  lerBuild, novaPartida, resumoDaBase, resumoDaHistoria, explorar, seguirHistoria, irPara, escolherNaCena, continuar,
  acaoNoCombate, combateAutomatico, descansar, alternarAtivo, trocarNoGrupo, quemFicaForaDaLuta, pedirRideNoApp, resumoDaEquipe, definirFormacao, comprarMelhoriaDaCasa, perfilDaCompanion, enciclopedia, conquistasDaPartida,
  resumoDoPvp, irAoClube, desafiarContractor, invadirMundo, atenderChamado, recusarChamado, venderMembro, categoriasDaLoja, opcoesDaLoja, precoNaLoja, comprarNaLoja, buscarPessoas,
  precoDePessoa, comprarPessoaDoBanco, mestresPossiveis, trocarImgPorCreditos, erguerBastionAqui, abrirTunelDoStronghold, atravessarTunel, trocarPoder, fazerMetaShift, abrirParaleloNovo, ligarParaOSuporte, ofertasDeMissao, aceitarOferta, desistirDaMissao, viajarPeloPortal, ficarNoMundo,
  exportarBuild, ErroDaPartida, pedirEmprestimo, quitarEmprestimo, devolverNaLoja, devolverMembro, recomprarIntensity,
  abrirPortalAgora, usarRainbowBridge, usarServicoAqui, conversarCom, definirRomance, dedicarAoStronghold, comandanteDoStronghold,
  definirAdministrador, ajustarComoAdministrador, trocarBuildComoAdministrador, idadeComoAdministrador, painelDoAdministrador,
  construirNoStronghold, atravessarGateway, renovarMissoes, recusarItemDaMissao, situacaoDasMissoes, tatuarMembro, vigiarConhecido, chantagearConhecido, prepararORitual, amarrarConhecido, treinar, conviverCom,
  painelDaAventura, mapaDaPartida, cronicaDaPartida, contextoParaInterpretar, previaDoImproviso, improvisar,
} from './jogo.js';
import { acompanharCena, registrarJogador, registrarSistema, registrarNaConversa, estadoDaConversa } from './narrativa.js';
import { interpretarTexto } from './interpretador.js';
import { nomeDaCategoria } from './diretor.js';
import { CONVIVIOS, conviviosDaBuild } from './lures.js';
import { FORMACOES } from './equipe.js';

const FORMACOES_DA_TELA = Object.fromEntries(Object.entries(FORMACOES).map(([k, f]) => [k, f.nome]));
import { resumoDosVinculos } from './vinculos.js';
import { dinheiro, moedaDoMundo } from './servicos.js';
import { resumoDasRelacoes } from './relacoes.js';
import { separarFala } from './textos.js';
import { mundoEhDaObra } from './leitura.js';
import { estaNaBuild, estaNoSequito } from './escrita.js';
import { resumoDoContrato, opcoesDevolviveis, devolucaoDePessoa } from './contrato.js';
import { NOME_DA_DIMENSAO, MAX_ATIVOS, CHANCE_DE_MORTE, custoDaAmarracao, COMPLIANCES_PARA_CAPTURA, CONDICOES_DE_MISSAO, MAX_MISSOES_ATIVAS } from './regras.js';
import { listarPartidas, gravarPartida, abrirPartidaGuardada, apagarPartida, ultimaPartida, codigoDaPartida, lerCodigoDaPartida, pareceCodigoDaPartida } from './gravacao.js';
import { escolhasDaCena, contextoDoJogo } from './situacoes.js';
import { acoesDoAtor, atorAtual, chanceDeCapturaDe, ESTADOS_DE_COMBATE } from './combate.js';
import { descreverObjetivo } from './missoes.js';
import { calcular } from '../vendor/builder/fonte/motor.js';
import { VERSAO_JOGO, ATRIBUTOS, experienciaParaSubir, tierComoTexto, PROGRESSO_DO_PORTAL, NOME_DO_PERIODO } from './regras.js';

const SERVICOS = [
  ['emprestimo', 'Empréstimo'],
  ['devolucao', 'Devolver compras'],
  ['img', 'Trocar IMG por créditos'],
  ['contrato', 'Contrato e Intensity'],
];

// As oito seções. No celular, as quatro primeiras ficam na barra de baixo e o resto numa folha ("Mais");
// do tablet deitado para cima, todas ficam no trilho da esquerda.
const ABAS = [
  { id: 'aventura', nome: 'Aventura', ico: '✦' },
  { id: 'mapa', nome: 'Mapa', ico: '⌖' },
  { id: 'sequito', nome: 'Séquito', ico: '♥' },
  { id: 'missoes', nome: 'Missões', ico: '✉' },
  { id: 'diario', nome: 'Diário', ico: '☰', extra: true },
  { id: 'loja', nome: 'Inventário', ico: '◈', extra: true },
  { id: 'enciclopedia', nome: 'Enciclopédia', ico: '❖', extra: true },
  { id: 'config', nome: 'Saves e ajustes', curto: 'Ajustes', ico: '⚙', extra: true },
];

// Telas que o interpretador de texto livre sabe abrir (interpretador.js) e a aba de cada uma.
const ABA_DA_TELA_LIVRE = { diario: 'diario', mapa: 'mapa', sequito: 'sequito', missoes: 'missoes', inventario: 'loja', enciclopedia: 'enciclopedia', configuracoes: 'config', resumo: 'diario' };

// Ações que o texto livre pode fazer sem pedir confirmação quando a leitura é clara: nenhuma delas
// decide uma cena, ataca ou gasta créditos. Escolhas, golpes e tentativas improvisadas sempre mostram antes.
const LIVRE_DIRETO = ['explorar', 'ir', 'conversar', 'abrir', 'resumo', 'ajuda', 'seguirHistoria', 'descansar', 'treinar'];

const EXEMPLOS_DO_TEXTO_LIVRE = [
  'explorar o porto',
  'ir para a taverna',
  'conversar com (nome de alguém do séquito)',
  '(nome) tenta convencer o guarda',
  'procurar pistas no beco',
  'escolho a segunda opção',
  'atacar o mais forte',
  'abrir o mapa · o que aconteceu até agora?',
];

const PREFERENCIAS_PADRAO = { digitar: true, velocidade: 'normal' };
const VELOCIDADE_DE_DIGITAR = { lenta: 1, normal: 2, rapida: 5 };

// Cor estável a partir de um nome (avatar das falas e tema dos mundos sem tema próprio).
function matizDoNome(nome) {
  let h = 0;
  for (const ch of String(nome || '')) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return h % 360;
}

function iniciaisDoNome(nome) {
  const partes = String(nome || '?').replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return '?';
  return (partes[0][0] + (partes.length > 1 ? partes[partes.length - 1][0] : '')).toUpperCase();
}

function corValidaDoTema(c) {
  return typeof c === 'string' && /^#[0-9a-f]{3,8}$/i.test(c) ? c : null;
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function pct(p) {
  return Math.round(p * 100) + '%';
}

function abrirArmazem() {
  try {
    const t = '__wcrpg_teste';
    window.localStorage.setItem(t, '1');
    window.localStorage.removeItem(t);
    return window.localStorage;
  } catch (e) {
    const m = new Map();
    return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), temporario: true };
  }
}

function barraDeVida(pv, max) {
  const f = Math.max(0, Math.min(1, pv / Math.max(1, max)));
  const cls = f < 0.3 ? ' pv-baixo' : f < 0.6 ? ' pv-medio' : '';
  return '<div class="barra' + cls + '"><i style="width:' + Math.round(f * 100) + '%"></i></div>';
}

function chipsDeTags(tags, dados) {
  const t = (dados.jogo.tags && dados.jogo.tags.tags) || {};
  return (tags || []).map((s) => '<span class="chip" title="' + esc(t[s] ? t[s].poder : '') + '">' + esc(t[s] ? t[s].nome : s) + '</span>').join(' ');
}

export function iniciarInterface(doc, dados) {
  const armazem = abrirArmazem();
  const el = {
    app: doc.getElementById('app'),
    topo: doc.getElementById('topo'),
    tela: doc.getElementById('tela'),
    abas: doc.getElementById('abas'),
    aviso: doc.getElementById('aviso'),
    painel: doc.getElementById('painel'),
    folha: doc.getElementById('folha'),
    veu: doc.getElementById('veu'),
  };
  const ui = {
    jogo: null,
    tela: 'inicio',
    leitura: null, // { estado, avisos, origem, texto }
    msgsBase: [],
    selecao: null, // combate: { acao, alvo: 'inimigo' | 'aliado' }
    loja: { cat: 'talents', busca: '', sel: null, simulacao: null, escolha: '', pessoas: '', pessoaSel: null },
    exportado: '',
    codigo: '',
    perfil: null, // chave da companion cujo perfil está aberto no Séquito
    diarioAba: 'cronica', // 'cronica' | 'diario' | 'conquistas'
    livre: null, // { texto, opcoes, entendido }: o que o texto livre entendeu e espera confirmação
    feedTodos: false, // mostrar a conversa inteira (até 160 entradas) em vez das últimas 30
    digitadoAte: 0, // n da última entrada da conversa que já apareceu (o efeito de digitar só vale para as novas)
    lugarVisto: null, // lugar destacado no mapa
    prefs: lerPreferencias(),
  };
  let digitacao = null; // { timer, alvos } enquanto o efeito de digitar roda

  function lerPreferencias() {
    try {
      return { ...PREFERENCIAS_PADRAO, ...JSON.parse(armazem.getItem('wcrpg_preferencias') || '{}') };
    } catch (e) {
      return { ...PREFERENCIAS_PADRAO };
    }
  }

  function gravarPreferencias() {
    try {
      armazem.setItem('wcrpg_preferencias', JSON.stringify(ui.prefs));
    } catch (e) {
      // Sem armazenamento: vale só nesta visita.
    }
  }
  let avisoTimer = null;

  function avisar(texto) {
    el.aviso.textContent = texto;
    el.aviso.hidden = false;
    clearTimeout(avisoTimer);
    avisoTimer = setTimeout(() => {
      el.aviso.hidden = true;
    }, 2600);
  }

  function gravar() {
    if (!ui.jogo) return;
    try {
      gravarPartida(armazem, ui.jogo);
    } catch (e) {
      avisar('Não consegui gravar a partida neste navegador.');
    }
  }

  function erro(e) {
    console.error(e);
    avisar(e instanceof ErroDaPartida ? e.message : 'Algo deu errado: ' + (e.message || e));
  }

  // -------------------------------------------------------------------------
  // Topo e abas

  // Cores do mundo atual: as do "tema" do mapa ou, sem tema, um par tirado do nome do mundo.
  function aplicarTemaDoMundo(p) {
    const raiz = doc.documentElement;
    if (!p) {
      raiz.style.removeProperty('--destaque');
      raiz.style.removeProperty('--segunda');
      return;
    }
    const tema = p.tema || {};
    const h = matizDoNome(p.mundo);
    raiz.style.setProperty('--destaque', corValidaDoTema(tema.destaque) || 'hsl(' + h + ' 62% 64%)');
    raiz.style.setProperty('--segunda', corValidaDoTema(tema.segunda) || 'hsl(' + ((h + 150) % 360) + ' 52% 58%)');
  }

  function desenharTopo(p) {
    if (!ui.jogo) {
      el.topo.innerHTML = '<div class="topo-texto"><div class="topo-linha"><span class="marca">Waifu Catalog <b>RPG</b></span><span class="apagado">v' + esc(VERSAO_JOGO) + '</span></div></div>';
      medirTopo();
      return;
    }
    const b = resumoDaBase(ui.jogo, dados);
    el.topo.innerHTML =
      '<div class="topo-texto"><div class="topo-linha"><span class="marca">' + esc(b.contractor) + '</span><span class="creditos">' + b.creditos + ' créditos' + (b.img ? ' · ' + b.img + ' IMG' : '') + (ui.jogo.homebrew && ui.jogo.homebrew.desde != null ? ' · homebrew' : '') + '</span></div>' +
      '<div class="topo-sub"><span class="mundo">' + esc(b.local.mundo) + '</span><span>' + esc(b.lugar.nome) + '</span><span>Dia ' + b.dia + ', ' + esc(NOME_DO_PERIODO[b.periodo]) + '</span></div></div>' +
      '<button class="botao-painel pequeno" data-acao="painel" aria-label="Abrir o painel da aventura">Painel' + (p && p.fios.some((f) => f.urgente) ? ' •' : '') + '</button>';
    medirTopo();
  }

  // O trilho e o painel grudam logo abaixo do topo. O topo muda de altura (duas linhas, quebra no celular),
  // então a medida vem da página e não de um número fixo no CSS; sem isso o painel fica com o começo escondido.
  function medirTopo() {
    const h = el.topo.offsetHeight;
    if (h > 0) doc.documentElement.style.setProperty('--topo-h', h + 'px');
  }

  function desenharAbas() {
    if (!ui.jogo) {
      el.abas.hidden = true;
      return;
    }
    el.abas.hidden = false;
    const extraAtual = ABAS.some((a) => a.extra && a.id === ui.tela);
    el.abas.innerHTML =
      '<div class="abas-dentro">' +
      ABAS.map((a) => '<button' + (a.extra ? ' class="so-largo"' : '') + ' data-aba="' + a.id + '" aria-current="' + (ui.tela === a.id) + '"><span class="ico" aria-hidden="true">' + a.ico + '</span>' + esc(a.curto || a.nome) + '</button>').join('') +
      '<button class="so-estreito" data-acao="folha" aria-current="' + extraAtual + '"><span class="ico" aria-hidden="true">⋯</span>Mais</button>' +
      '</div>';
  }

  // Folha "Mais" do celular: as seções que não cabem na barra de baixo.
  function desenharFolha() {
    if (!ui.folha) {
      el.folha.hidden = true;
      el.app.classList.remove('folha-aberta');
      return;
    }
    el.folha.hidden = false;
    el.app.classList.add('folha-aberta');
    el.folha.innerHTML = '<div class="alca"></div><div class="grade-folha">' +
      ABAS.filter((a) => a.extra).map((a) => '<button data-aba="' + a.id + '"><span class="ico" aria-hidden="true">' + a.ico + '</span>' + esc(a.nome) + '</button>').join('') +
      '<button data-acao="painel"><span class="ico" aria-hidden="true">◐</span>Painel da aventura</button>' +
      '</div>';
  }

  // Painel da aventura: mundo, lugar, período, história, fios soltos, grupo, gente por perto e missões.
  function desenharPainel(p) {
    if (!ui.jogo || !p) {
      el.painel.hidden = true;
      el.app.classList.remove('painel-aberto');
      return;
    }
    el.painel.hidden = false;
    let h = '<button class="pequeno fantasma fechar-painel" data-acao="painel" aria-label="Fechar o painel">✕</button>';
    h += '<div class="painel-bloco"><div class="painel-titulo">Mundo</div><div class="painel-mundo">' + esc(p.mundo) + '</div>' +
      '<div class="apagado">' + (p.condicao ? esc(p.condicao) + ' · ' : '') + 'DR ' + p.dr + '</div>' +
      (p.clima ? '<p class="sub" style="font-style:italic;margin:6px 0 0">' + esc(p.clima) + '</p>' : '') + '</div>';
    h += '<div class="painel-bloco"><div class="painel-titulo">Agora</div><div><b>' + esc(p.lugar.nome) + '</b></div><div class="apagado">Dia ' + p.dia + ', ' + esc(NOME_DO_PERIODO[p.periodo]) + '</div>' +
      (p.eventos.length ? '<div class="evento" style="font-size:.88rem">Hoje: ' + p.eventos.map(esc).join(', ') + '</div>' : '') +
      (p.porPerto.length ? '<div class="apagado" style="margin-top:4px">Por perto: ' + p.porPerto.map(esc).join(', ') + '</div>' : '<div class="apagado" style="margin-top:4px">Ninguém conhecido costuma estar aqui a esta hora.</div>') + '</div>';
    if (p.historia) {
      h += '<div class="painel-bloco"><div class="painel-titulo">História</div>' + (p.historia.concluida ? '<div>' + esc(p.historia.titulo) + ' <span class="chip bom">concluída</span></div>' :
        '<div>' + esc(p.historia.titulo) + '</div><div class="apagado">Capítulo ' + p.historia.numero + ' de ' + p.historia.total + ': ' + esc(p.historia.capitulo) + '</div><div class="barra xp" style="margin-top:6px"><i style="width:' + Math.round(((p.historia.numero - 1) / p.historia.total) * 100) + '%"></i></div>') + '</div>';
    }
    h += '<div class="painel-bloco"><div class="painel-titulo">Fios soltos</div>' + (p.fios.length ? p.fios.slice(0, 6).map((f) => '<div class="fio' + (f.urgente ? ' urgente' : '') + '">' + esc(f.texto) + (f.detalhe ? '<div class="apagado">' + esc(f.detalhe) + '</div>' : '') + '</div>').join('') :
      '<div class="apagado">Nenhuma promessa, dívida ou desafeto pendente. O que ficar para depois aparece aqui.</div>') + '</div>';
    h += '<div class="painel-bloco"><div class="painel-titulo">Grupo</div>' + p.grupo.map((m) => '<div class="membro-mini"><div class="linha entre"><span>' + esc(m.nome) + (m.humor ? ' <span class="humor ' + esc(m.humor === 'próxima' ? 'proxima' : m.humor) + '">' + esc(m.humor) + '</span>' : '') + '</span><span class="apagado">' + m.pv + '/' + m.pvMax + '</span></div>' + barraDeVida(m.pv, m.pvMax) + '</div>').join('') + '</div>';
    h += '<div class="painel-bloco"><div class="painel-titulo">Missões</div>' + (p.missoes.length ? '<ul class="painel-lista">' + p.missoes.map((m) => '<li><span>' + esc(m.titulo) + '</span><span class="apagado">dia ' + m.prazo + '</span></li>').join('') + '</ul>' :
      '<div class="apagado">Nenhuma em andamento. O app da Company oferece novas na aba Missões.</div>') + '</div>';
    h += '<div class="painel-bloco"><div class="painel-titulo">Clima da aventura</div><div class="tensao"><i style="left:calc(' + Math.max(0, Math.min(100, p.tensao)) + '% - 2px)"></i></div><div class="apagado">' + (p.tensao >= 70 ? 'Tenso: o mundo está reagindo ao grupo.' : p.tensao >= 40 ? 'Movimentado.' : 'Calmo: bom para conversar e descansar.') + '</div></div>';
    el.painel.innerHTML = h;
  }

  // -------------------------------------------------------------------------
  // Início

  function telaInicio() {
    const partidas = listarPartidas(armazem);
    const mundos = ((dados.jogo && dados.jogo.mundos) || []).filter((m, i, l) => !m.generico && (m.campanhas || []).length && l.findIndex((x) => x.obra === m.obra) === i);
    let h = '<div class="inicio-heroi"><div class="marca-grande">Waifu Catalog RPG</div><h1>Jogue a sua build</h1><p class="sub">Cole a build do Waifu Catalog Builder e viva a aventura com aquele contractor, aquele séquito, naquele mundo. Tudo o que acontecer volta para a build.</p>' +
      (mundos.length ? '<div class="mundos-vitrine">' + mundos.map((m) => '<span class="chip" style="border-color:' + esc(corValidaDoTema(m.tema && m.tema.destaque) || 'hsl(' + matizDoNome(m.obra) + ' 50% 50%)') + '">' + esc(m.obra) + '</span>').join('') + '</div><p class="apagado">' + mundos.length + ' mundos com mapa e campanha próprios. Os outros usam um mapa genérico.</p>' : '') + '</div>';
    if (armazem.temporario) h += '<p class="apagado">Este navegador não deixa gravar: a partida some ao fechar a página. Use o código da partida (em Mais) para guardar.</p>';
    if (partidas.length) {
      h += '<h2>Continuar</h2>';
      for (const p of partidas) {
        h += '<div class="cartao fino linha entre"><div><div>' + esc(p.nome) + '</div><div class="apagado">' + esc(new Date(p.atualizadaEm).toLocaleString('pt-BR')) + '</div></div>' +
          '<div class="linha"><button class="principal pequeno" data-acao="abrir" data-id="' + esc(p.id) + '">Continuar</button><button class="pequeno perigo" data-acao="apagar" data-id="' + esc(p.id) + '">Apagar</button></div></div>';
      }
    }
    h += '<h2>Nova partida</h2><div class="cartao">';
    if (!ui.leitura) {
      h += '<label class="rotulo" for="build">Texto da build (o completo, o curto de "Copiar build" ou o código WCB1.)</label>' +
        '<textarea id="build" spellcheck="false" placeholder="WAIFU CATALOG BUILD&#10;Formato: wcb/1&#10;…"></textarea>' +
        '<div class="linha" style="margin-top:8px"><button class="principal" data-acao="ler-build">Ler a build</button></div>' +
        '<hr><div class="apagado">Ou jogue com uma build de exemplo:</div><div class="linha" style="margin-top:6px">' +
        (dados.exemplos || []).map((x) => '<button class="pequeno" data-acao="exemplo" data-id="' + esc(x.id) + '">' + esc(rotuloDoExemplo(x)) + '</button>').join('') +
        '</div>';
    } else {
      h += desenharLeitura(ui.leitura);
    }
    h += '</div><h2>Código de partida</h2><div class="cartao"><label class="rotulo" for="codigo-partida">Cole um código WCRPG1. para continuar uma partida de outro aparelho</label><input type="text" id="codigo-partida" spellcheck="false"><div class="linha" style="margin-top:8px"><button data-acao="abrir-codigo">Abrir partida</button></div></div>';
    return h;
  }

  function rotuloDoExemplo(x) {
    const c = /^Contractor:\s*(.*)$/m.exec(x.texto);
    const m = /^(?:Starting World|Mundo inicial):[ \t]*([^([\n]+)/m.exec(x.texto);
    return (c ? c[1].trim() : x.id) + (m ? ' — ' + m[1].trim() : '');
  }

  function desenharLeitura(l) {
    const r = calcular(l.estado, dados);
    const comps = (l.estado.companions || []).filter((c) => (c.estado || 'no séquito') === 'no séquito');
    const erros = (l.avisos || []).filter((a) => a.etiqueta === 'ERRO');
    const outros = (l.avisos || []).filter((a) => a.etiqueta !== 'ERRO' && a.etiqueta !== 'INFO');
    let h = '<h3>' + esc(l.estado.contractor || 'Contractor') + '</h3>' +
      '<p class="sub">' + esc(l.estado.mundo || '?') + (l.estado.condicao ? ' · ' + esc(l.estado.condicao) : '') + ' · DR ' + esc(l.estado.dr) + ' · Intensity ' + r.resumo.intensity + '</p>' +
      '<p>Lida do ' + esc(l.origem) + '. <span class="creditos">' + r.conferencia.saldoFinal + ' créditos</span> para começar, ' + (l.estado.compras || []).length + ' compras, ' + comps.length + ' no séquito.</p>';
    if (comps.length) h += '<p class="sub">Séquito: ' + comps.map((c) => esc(c.nome) + ' (T' + esc(c.tier) + ')').join(', ') + '</p>';
    if (erros.length) h += '<details open><summary class="erro">' + erros.length + ' erro(s) na build</summary><ul>' + erros.map((a) => '<li>' + esc(a.texto) + '</li>').join('') + '</ul><p class="apagado">Dá para jogar assim mesmo, mas vale corrigir no Builder.</p></details>';
    if (outros.length) h += '<details><summary>' + outros.length + ' aviso(s)</summary><ul>' + outros.map((a) => '<li>' + esc(a.texto) + '</li>').join('') + '</ul></details>';
    h += '<div class="linha" style="margin-top:10px"><button class="principal" data-acao="comecar">Começar a jornada</button><button data-acao="trocar-build">Outra build</button></div>';
    return h;
  }

  // -------------------------------------------------------------------------
  // Jogo: base, cena e combate

  // -------------------------------------------------------------------------
  // Aventura: o herói do mundo, a conversa (cenas, falas, escolhas, avisos), o palco com o que dá
  // para fazer agora e a caixa de texto livre.

  function telaAventura(p) {
    let h = heroiDoMundo(p);
    h += feedDaConversa();
    h += '<div class="palco">' + palcoDaAventura() + '</div>';
    if (ui.livre) h += cartaoDaInterpretacao();
    h += caixaDeTextoLivre();
    return h;
  }

  function heroiDoMundo(p) {
    return '<section class="heroi"><div class="mundo">' + esc(p.mundo) + (p.condicao ? ' · ' + esc(p.condicao) : '') + ' · DR ' + p.dr + '</div>' +
      '<div class="lugar-nome">' + esc(p.lugar.nome) + '</div>' +
      (p.clima ? '<p class="clima">' + esc(p.clima) + '</p>' : '') +
      '<div class="quando"><span>Dia ' + p.dia + ', ' + esc(NOME_DO_PERIODO[p.periodo]) + '</span>' +
      (p.historia && !p.historia.concluida ? '<span>' + esc(p.historia.titulo) + ' · cap. ' + p.historia.numero + '/' + p.historia.total + '</span>' : '') +
      (p.eventos.length ? '<span>Hoje: ' + p.eventos.map(esc).join(', ') + '</span>' : '') + '</div></section>';
  }

  function balaoDeFala(quem, texto, novo) {
    return '<div class="balao" style="--cor:hsl(' + matizDoNome(quem) + ' 55% 52%)"><span class="avatar" aria-hidden="true">' + esc(iniciaisDoNome(quem)) + '</span>' +
      '<div class="corpo"><span class="quem">' + esc(quem) + '</span><p' + (novo ? ' data-digitar' : '') + '>' + esc(texto) + '</p></div></div>';
  }

  function vozesDaEntrada(vozes, novo) {
    return (vozes || []).filter((v) => v && v.texto).map((v) => balaoDeFala(v.fala || '', v.texto, novo)).join('');
  }

  function paragrafosDaEntrada(lista, novo) {
    return (lista || []).map((t) => {
      const f = separarFala(t);
      if (f) return balaoDeFala(f.quem, f.texto, novo);
      return '<p' + (novo ? ' data-digitar' : '') + '>' + esc(t) + '</p>';
    }).join('');
  }

  // Uma entrada de jogo.conversa (narrativa.js) em HTML. As falas soltas da narrativa viram balões.
  function htmlDaEntrada(e, novo, marcar) {
    const marcaNovo = marcar ? ' data-novo' : '';
    if (e.tipo === 'jogador') {
      return '<div class="balao jogador"' + marcaNovo + '><span class="avatar" aria-hidden="true">' + esc(iniciaisDoNome(ui.jogo.build.contractor || 'Você')) + '</span><div class="corpo"><p>' + esc(e.texto) + '</p>' +
        (e.entendido ? '<div class="entendido">Entendido: ' + esc(e.entendido) + '</div>' : '') + '</div></div>';
    }
    if (e.tipo === 'sistema') {
      return '<div class="nota-sistema"' + marcaNovo + '>' + (e.titulo ? '<b>' + esc(e.titulo) + '</b>' : '') + (e.linhas || []).map((l) => '<div>' + esc(l) + '</div>').join('') + '</div>';
    }
    if (e.tipo === 'luta') {
      return '<div class="bloco-cena luta"' + marcaNovo + '><div class="rotulo-historia">Luta</div><div class="cena-titulo">' + esc(e.titulo) + '</div>' +
        (e.inimigos && e.inimigos.length ? '<p class="apagado" style="margin:0">Contra ' + e.inimigos.map(esc).join(', ') + '.</p>' : '') + '</div>' + vozesDaEntrada(e.vozes, novo);
    }
    if (e.tipo === 'cena') {
      const etiquetas = [];
      if (e.capitulo) etiquetas.push('<span class="chip rosa">Capítulo ' + esc(e.capitulo) + '</span>');
      if (e.categoria && e.categoria !== 'campanha') etiquetas.push('<span class="chip">' + esc(nomeDaCategoria(e.categoria)) + '</span>');
      if (e.alvo) etiquetas.push('<span class="chip azul">' + esc(e.alvo) + '</span>');
      return '<div class="bloco-cena"' + marcaNovo + '>' + (etiquetas.length ? '<div class="etiquetas">' + etiquetas.join('') + '</div>' : '') +
        '<div class="cena-titulo">' + esc(e.titulo) + '</div>' +
        (e.retorno ? '<p class="evento" style="margin-top:0">' + esc(e.retorno) + '</p>' : '') +
        (e.eco ? '<p class="sub" style="font-style:italic">' + esc(e.eco) + '</p>' : '') +
        '<div class="narrativa">' + paragrafosDaEntrada(e.paragrafos, novo) + '</div>' +
        (e.avisos && e.avisos.length ? '<ul class="mudancas avisos-base">' + e.avisos.map((m) => '<li>' + esc(m) + '</li>').join('') + '</ul>' : '') + '</div>' +
        vozesDaEntrada(e.vozes, novo);
    }
    // Resultado de uma escolha, de uma tentativa livre ou de uma luta.
    let h = '';
    if (e.escolha) h += '<div class="balao jogador"' + marcaNovo + '><span class="avatar" aria-hidden="true">' + esc(iniciaisDoNome(ui.jogo.build.contractor || 'Você')) + '</span><div class="corpo"><p>' + esc(e.escolha) + '</p></div></div>';
    h += '<div class="bloco-cena"' + (e.escolha ? '' : marcaNovo) + '>';
    if (e.teste) h += '<div class="teste-resultado ' + (e.teste.sucesso ? 'ok' : 'falha') + '">' + esc(e.teste.nome) + ' · ' + esc(e.teste.membro) + ' · ' + pct(e.teste.chance) + ': ' + (e.teste.sucesso ? 'sucesso' : 'falha') + '</div>';
    if (e.fim) h += '<div class="teste-resultado ' + (e.fim === 'vitoria' ? 'ok' : 'falha') + '">' + ({ vitoria: 'Vitória', derrota: 'Derrota', fuga: 'Fuga' }[e.fim] || '') + '</div>';
    h += '<div class="narrativa">' + paragrafosDaEntrada(e.paragrafos, novo) + '</div>';
    if (e.mudancas && e.mudancas.length) h += '<ul class="mudancas">' + e.mudancas.map((m) => '<li>' + esc(m) + '</li>').join('') + '</ul>';
    if (e.avisos && e.avisos.length) h += '<ul class="mudancas avisos-base">' + e.avisos.map((m) => '<li>' + esc(m) + '</li>').join('') + '</ul>';
    return h + '</div>' + vozesDaEntrada(e.vozes, novo);
  }

  function feedDaConversa() {
    const todas = estadoDaConversa(ui.jogo);
    const lista = ui.feedTodos ? todas : todas.slice(-30);
    let h = '<div class="feed" aria-live="polite">';
    if (todas.length > lista.length) h += '<button class="pequeno feed-mais" data-acao="feed-mais">Ver a conversa desde o começo (' + todas.length + ')</button>';
    let ultimoDia = null;
    let primeiroNovo = true;
    for (const e of lista) {
      const marco = e.dia + '|' + e.periodo;
      if (marco !== ultimoDia) {
        h += '<div class="marco">Dia ' + e.dia + ' · ' + esc(NOME_DO_PERIODO[e.periodo] || e.periodo) + '</div>';
        ultimoDia = marco;
      }
      const novo = (e.n || 0) > ui.digitadoAte;
      h += htmlDaEntrada(e, novo, novo && primeiroNovo);
      if (novo) primeiroNovo = false;
    }
    return h + '</div>';
  }

  // O que dá para fazer agora: as escolhas da cena, a luta, o Continuar ou as ações da base.
  function palcoDaAventura() {
    const c = ui.jogo.cena;
    if (!c) return telaBase();
    if (c.tipo === 'combate') return telaCombate(c);
    return telaCena(c);
  }

  function caixaDeTextoLivre() {
    return '<form class="livre" id="livre" autocomplete="off"><label for="livre-texto" class="apagado" style="position:absolute;left:-9999px">O que você faz?</label>' +
      '<input type="text" id="livre-texto" maxlength="200" enterkeyhint="send" placeholder="O que você faz? Ex.: ' + esc(EXEMPLOS_DO_TEXTO_LIVRE[(ui.jogo.dia + (ui.jogo.periodo || 0)) % EXEMPLOS_DO_TEXTO_LIVRE.length]) + '">' +
      '<button class="principal" type="submit">Fazer</button></form>';
  }

  function explicacaoDaOpcao(o) {
    if (o.acao !== 'improvisar' || o.indisponivel) return o.explicacao;
    try {
      return previaDoImproviso(ui.jogo, dados, { modelo: o.params.modelo, companion: o.params.companion }).texto;
    } catch (e) {
      return o.explicacao;
    }
  }

  function cartaoDaInterpretacao() {
    const l = ui.livre;
    let h = '<div class="cartao interpretacao" id="interpretacao"><div class="linha entre"><span class="rotulo-historia">Você escreveu</span><button class="pequeno fantasma" data-acao="livre-cancelar">Cancelar</button></div>' +
      '<p style="margin:4px 0 8px">“' + esc(l.texto) + '”</p>';
    if (!l.entendido) {
      h += '<p class="sub">Não consegui ler isso como uma ação. O jogo entende frases curtas com um verbo e, se quiser, um lugar, uma pessoa ou uma escolha. Exemplos:</p><ul>' + EXEMPLOS_DO_TEXTO_LIVRE.map((x) => '<li class="apagado">' + esc(x) + '</li>').join('') + '</ul>';
      return h + '</div>';
    }
    h += '<p class="apagado" style="margin:0 0 4px">' + (l.opcoes.length > 1 ? 'Pode ser mais de uma coisa. Qual delas?' : 'Confira antes:') + '</p>';
    l.opcoes.forEach((o, i) => {
      if (o.acao === 'ajuda') return;
      h += '<div class="opcao-livre"><div class="linha entre"><b>' + esc(o.rotulo) + '</b><span class="confianca">' + Math.round((o.confianca || 0) * 100) + '% de certeza</span></div>' +
        '<div class="explicacao">' + esc(explicacaoDaOpcao(o)) + '</div>' +
        (o.irreversivel ? '<div class="aviso-irreversivel">Não dá para desfazer depois de fazer.</div>' : '') +
        (o.indisponivel ? '<div class="apagado">Não dá para fazer isso agora.</div>' : '<button class="pequeno' + (i === 0 ? ' principal' : '') + '" data-acao="livre-fazer" data-i="' + i + '">' + (o.acao === 'improvisar' ? 'Tentar' : 'Fazer isso') + '</button>') + '</div>';
    });
    return h + '</div>';
  }

  function cartaoDaHistoria(h, b) {
    if (!h) {
      return b.mapaGenerico ? '<div class="cartao fino"><div class="apagado">Este mundo ainda não tem uma história própria no jogo. Explore livremente.</div></div>' : '';
    }
    if (h.concluida) {
      return '<div class="cartao fino historia"><div class="rotulo-historia">' + esc(h.titulo) + ' · concluída' + (h.final ? ' · final: ' + esc(h.final) : '') + '</div>' + h.fim.map((p) => '<p class="sub">' + esc(p) + '</p>').join('') + '</div>';
    }
    let x = '<div class="cartao historia"><div class="rotulo-historia">' + esc(h.titulo) + ' · capítulo ' + h.numero + ' de ' + h.total + '</div>' +
      '<h3>' + esc(h.capitulo) + '</h3>' + h.objetivo.map((p) => '<p>' + esc(p) + '</p>').join('');
    if (h.podeSeguir) x += '<button class="principal largo" data-acao="seguir">Seguir a história</button>';
    else if (h.aqui && h.periodoCerto) x += '<p class="apagado">Isso só acontece ' + (h.periodoCerto === 'noite' ? 'à noite' : 'de ' + esc(NOME_DO_PERIODO[h.periodoCerto])) + '. Explore ou espere a hora certa.</p>';
    else if (!h.aqui && h.lugares.length) {
      x += '<div class="pilha">' + h.lugares.map((l) => '<button class="largo" data-acao="ir" data-id="' + esc(l.id) + '">Ir para ' + esc(l.nome) + '</button>').join('') + '</div>';
    } else if (!h.aqui) x += '<p class="apagado">Acontece em qualquer lugar aberto.</p>';
    return x + '</div>';
  }

  function cartaoDaMorte(b) {
    const m = b.morte;
    if (m.encerrada) {
      return '<div class="cartao historia"><div class="rotulo-historia">Fim do contrato · dia ' + m.encerrada.dia + '</div><h2>Fim de jogo: o contrato acabou</h2><p>' + esc(m.encerrada.motivo) + '</p><p class="apagado">O diário e a build continuam aqui: em Mais, dá para levar a build para o Builder. Para jogar de novo, volte para o início.</p></div>';
    }
    if (!m.rip) return '';
    let x = '<div class="cartao historia"><div class="rotulo-historia">R.I.P.</div><h2>' + esc(b.contractor) + ' morreu</h2>' +
      '<p>' + (m.rip.periodosRestantes ? 'O séquito tem ' + m.rip.periodosRestantes + ' período(s) para trazê-lo de volta. Explorar e seguir a história ficam parados; andar pelo mapa e dormir gastam o prazo.' : 'Não há tempo nenhum: só o que se faz agora, sem passar o tempo, salva o contrato.') + '</p>' +
      '<p class="sub">O app de compras mostra quem consegue ressuscitá-lo:</p><div class="pilha">';
    for (const p of m.rip.ressuscitadores) {
      if (p.tier == null) continue;
      const s = precoDePessoa(ui.jogo, dados, { nome: p.nome, obra: p.obra, tier: p.tier });
      x += '<button class="largo" data-acao="ressuscitar" data-nome="' + esc(p.nome) + '"' + (s.pode ? '' : ' disabled') + '><span class="linha entre"><b>' + esc(p.nome) + '</b><span class="preco">' + (s.custo || '—') + '</span></span><span class="apagado">' + esc(p.obra) + ' · T' + esc(p.tier) + (s.pode ? '' : ' · ' + esc(s.erros.join(' '))) + '</span></button>';
    }
    return x + '</div><p class="apagado" style="margin-top:8px">Sem crédito? O empréstimo fica na Loja, em Serviços da Company.</p></div>';
  }

  // Fala de personagem: um balão com o nome de quem fala (cena no estilo visual novel).
  function paragrafoDaCena(p) {
    const f = separarFala(p);
    if (!f) return '<p>' + esc(p) + '</p>';
    return '<div class="fala"><span class="quem">' + esc(f.quem) + '</span><p>' + esc(f.texto) + '</p></div>';
  }

  function cartaoDoStronghold(b) {
    const sh = b.stronghold;
    let x = '<div class="cartao"><div class="linha entre"><h3>Stronghold</h3><span class="preco">' + sh.livre + ' / ' + sh.total + ' DP</span></div>';
    x += '<p class="sub">Quem se dedica à Citadel fica lá, fora das lutas, e dá Devotion Points (o preço do tier). Layers custam 10 DP; um Gateway, 5 DP e uma semana.</p>';
    if (sh.linhas.length) x += '<p class="apagado">Dedicadas: ' + sh.linhas.map((l) => esc(l.nome) + ' (' + l.dp + ')').join(', ') + (sh.multiplicador > 1 ? ' · Commander x' + sh.multiplicador : '') + '</p>';
    if (sh.camadas.length) x += '<p>' + sh.camadas.map((c) => '<b>' + esc(c.nome) + '</b>: ' + esc(c.descricao)).join('<br>') + '</p>';
    for (const g of sh.gateways) x += '<p class="apagado">Gateway ' + (g.pronto <= b.dia ? 'pronto' : 'se formando, pronto no dia ' + g.pronto) + '.</p>';
    x += '<div class="linha" style="margin-top:6px"><select id="sh-comodo">' + Object.entries(sh.comodos).map(([k, c]) => '<option value="' + k + '">' + esc(c.nome) + '</option>').join('') + '</select><button class="pequeno" data-acao="construir"' + (sh.livre >= 10 ? '' : ' disabled') + '>Layer</button><button class="pequeno" data-acao="construir" data-oque="gateway"' + (sh.livre >= 5 ? '' : ' disabled') + '>Gateway</button></div>';
    if (b.gatewayPronto && !b.portal) x += '<button class="largo" style="margin-top:8px" data-acao="gateway">Atravessar o Gateway</button>';
    if (b.temas.length) x += '<p class="apagado">Tema: ' + esc(b.temas.join(', ')) + '.</p>';
    // Bastions e Tunnels: 5 DP cada.
    if (sh.bastioes.length) {
      x += '<h3 style="margin-top:10px">Bastions</h3>';
      for (const bs of sh.bastioes) {
        const pronto = bs.pronto <= b.dia;
        x += '<div class="linha entre" style="margin-top:4px"><span>' + esc(bs.nomeDoLugar) + ' <span class="apagado">(' + esc(bs.mundo) + (pronto ? '' : ', pronto no dia ' + bs.pronto) + ')</span></span>';
        if (pronto && !bs.tunel) x += '<button class="pequeno" data-acao="tunel" data-i="' + bs.indice + '"' + (sh.livre >= 5 ? '' : ' disabled') + '>Tunnel (5 DP)</button>';
        else if (bs.tunel && (b.emCasa || (b.bastiaoAqui && b.bastiaoAqui.indice === bs.indice))) x += '<button class="pequeno" data-acao="atravessar-tunel" data-i="' + bs.indice + '">' + (b.emCasa ? 'Ir pelo Tunnel' : 'Voltar à Citadel') + '</button>';
        x += '</div>';
      }
    }
    if (!b.emCasa && !b.bastiaoAqui) x += '<button class="pequeno" style="margin-top:8px" data-acao="bastion"' + (sh.livre >= 5 ? '' : ' disabled') + '>Erguer um Bastion aqui (5 DP, uma semana)</button>';
    return x + '</div>';
  }

  function textoDaNoite(n) {
    const p = [];
    if (n.amizade || n.confianca) p.push([n.amizade ? 'amizade +' + n.amizade : '', n.confianca ? 'confiança +' + n.confianca : ''].filter(Boolean).join(' e ') + ' com todo o séquito');
    if (n.lacoAmizade) p.push('laços de amizade do séquito +' + n.lacoAmizade);
    if (n.lacoRivalidade) p.push('rivalidades ' + n.lacoRivalidade);
    if (n.cura) p.push('+' + n.cura + '% de cura');
    return p.length ? 'Cada noite: ' + p.join('; ') + '.' : '';
  }

  function cartaoDeServicos(b) {
    const conhecidos = Object.entries(ui.jogo.relacoes).filter(([, r]) => !r.capturada && mundoEhDaObra(dados, b.local.mundo, r.obra));
    const moeda = moedaDoMundo(ui.jogo, dados);
    let x = '<div class="cartao"><div class="linha entre"><h3>Serviços aqui</h3><span class="apagado">Salário: ' + esc(dinheiro(b.salario, moeda)) + '</span></div>';
    for (const sv of b.servicos) {
      const preco = sv.moeda === 'creditos' ? sv.custo + ' créditos' : dinheiro(sv.custo, moeda);
      let extra = '';
      const doSequito = b.membros.filter((m) => !m.ehContractor);
      if (sv.efeito.presente) {
        if (!conhecidos.length && !doSequito.length) extra = '<p class="apagado">Ninguém para presentear ainda.</p>';
        else extra = '<select id="sv-' + sv.id + '-alvo">' +
          (doSequito.length ? '<optgroup label="Séquito">' + doSequito.map((m) => '<option value="membro:' + esc(m.chave) + '">' + esc(m.nome) + '</option>').join('') + '</optgroup>' : '') +
          (conhecidos.length ? '<optgroup label="Conhecidos">' + conhecidos.map(([k, r]) => '<option value="' + esc(k) + '">' + esc(r.nome) + ' (' + r.afinidade + ')</option>').join('') + '</optgroup>' : '') + '</select>';
      }
      if (sv.efeito.equipamento) {
        extra = '<div class="linha"><select id="sv-' + sv.id + '-membro">' + b.membros.map((m) => '<option value="' + esc(m.chave) + '">' + esc(m.nome) + '</option>').join('') + '</select>' +
          '<select id="sv-' + sv.id + '-atributo">' + Object.entries(ATRIBUTOS).map(([k, n]) => '<option value="' + k + '">' + esc(n) + '</option>').join('') + '</select></div>';
      }
      const bloqueado = sv.usadoHoje || (sv.efeito.presente && !conhecidos.length && !doSequito.length);
      x += '<div class="item" style="margin-top:8px"><div class="linha entre"><b>' + esc(sv.nome) + '</b><span class="preco">' + esc(preco) + '</span></div><div class="apagado">' + esc(sv.descricao) + (sv.gastaPeriodo ? ' Gasta um período.' : '') + '</div>' + extra +
        '<button class="pequeno" style="margin-top:6px" data-acao="servico" data-id="' + esc(sv.id) + '"' + (bloqueado ? ' disabled' : '') + '>' + (sv.usadoHoje ? 'Já usado hoje' : 'Usar') + '</button></div>';
    }
    return x + '</div>';
  }

  function telaBase() {
    const b = resumoDaBase(ui.jogo, dados);
    const h = resumoDaHistoria(ui.jogo, dados);
    let x = '';
    if (b.morte.encerrada) return x + cartaoDaMorte(b);
    if (b.morte.rip) x += cartaoDaMorte(b);
    if (!b.morte.rip) x += cartaoDaHistoria(h, b);
    if (b.divida) x += '<p class="erro">Saldo abaixo de zero: a Company não vende nada e desligou Bindings, Lures e Other Controls até a dívida acabar. Há uma missão obrigatória em Missões.</p>';
    if (b.entregas.length) {
      x += '<div class="cartao fino"><div class="rotulo-historia">A caminho</div>' + b.entregas.map((e) => '<p>' + esc(e.texto) + (e.lugar ? (e.chega <= b.dia ? ' espera em <b>' + esc(e.nomeDoLugar) + '</b>' : ' chega por Yeet no dia ' + e.chega + ', em ' + esc(e.nomeDoLugar)) : ' chega no dia ' + e.chega) + '.</p>').join('') + '</div>';
    }
    x += '<div class="cartao"><div class="rotulo-historia">Aqui agora</div><p class="sub" style="margin-top:4px">' + esc(b.lugar.descricao) + '</p>' +
      '<p class="apagado">Dia ' + b.dia + ' (' + esc(b.calendario.semana) + ', ' + esc(b.calendario.estacao) + '), ' + esc(NOME_DO_PERIODO[b.periodo]) + '. Explorar e ir a outro lugar gastam um período; depois da noite vem um dia novo.</p>' +
      b.eventos.map((e) => '<p class="evento"><b>Hoje: ' + esc(e.nome) + '</b>' + (e.nomeDoLugar ? ' (' + esc(e.nomeDoLugar) + ')' : '') + '. ' + esc(e.descricao || '') + '</p>').join('') +
      (b.aquiAgora && b.aquiAgora.length ? '<p class="apagado">Costuma estar aqui a esta hora: ' + b.aquiAgora.map(esc).join(', ') + '.</p>' : '') +
      (b.reputacao.length ? '<p class="apagado">Reputação: ' + b.reputacao.map((r) => esc(r.nome) + ' ' + (r.valor > 0 ? '+' : '') + r.valor).join(' · ') + '</p>' : '') +
      '<div class="acoes-base">' + (b.morte.rip ? '' : '<button class="' + (h && h.podeSeguir ? '' : 'principal') + '" data-acao="explorar">' + (b.lugar.casa ? 'Passar o tempo em casa' : 'Explorar ' + esc(b.lugar.nome)) + '</button>') + '<button data-acao="descansar">' + (b.morte.rip ? 'Esperar até amanhã' : 'Dormir até amanhã') + '</button></div>';
    const vin = resumoDosVinculos(ui.jogo, dados);
    if (!b.morte.rip) {
      x += '<div class="acoes-base" style="margin-top:8px"><button data-acao="treinar">Treinar</button>' + (vin.recursos.ressonancia ? '<button data-acao="ritual">Preparar o ritual</button>' : '') + (b.ponte && !b.portal ? '<button data-acao="ponte">Sala de portais</button>' : '') + '</div>';
    }
    if (!b.morte.rip) {
      const extras = [];
      if (b.metaShift) extras.push('<button data-acao="meta-shift"' + (b.metaShift.pode ? '' : ' disabled title="' + esc(b.metaShift.motivo) + '"') + '>Sacrificar material (Meta Shift)</button>');
      if (b.blankSlate && !b.portal) extras.push('<button data-acao="paralelo">Paralelo novo (Blank Slate)</button>');
      extras.push('<button data-acao="suporte">Ligar para o suporte</button>');
      if (extras.length) x += '<div class="acoes-base" style="margin-top:8px">' + extras.join('') + '</div>';
      if (b.metaShift && !b.metaShift.pode) x += '<p class="apagado">' + esc(b.metaShift.motivo) + '</p>';
      if (b.potencial && b.potencial.compradas) x += '<p class="apagado">Added Potential: ' + b.potencial.despertas + ' de ' + b.potencial.compradas + ' habilidade(s) desperta(s)' + (b.potencial.faltam ? '; a próxima desperta em ' + b.potencial.faltam + ' treino(s)' : '') + '.</p>';
      if (b.rastreio && b.rastreio.length) x += '<div class="cartao fino"><div class="rotulo-historia">Target Tracker</div>' + b.rastreio.map((r) => '<p>' + esc(r.nome) + ': ' + (r.lugar ? esc(r.lugar) : '<span class="apagado">sem paradeiro fixo agora</span>') + '</p>').join('') + '</div>';
    }
    if (!b.morte.rip && b.servicos.length) x += cartaoDeServicos(b);
    if (!b.morte.rip && b.casa && b.casa.melhorias.length) {
      x += '<div class="cartao"><h3>Melhorias da casa</h3><p class="sub">Valem para cada noite passada em casa. Pagas em créditos.</p>' + b.casa.melhorias.map((m) => '<div class="item" style="margin-top:8px"><div class="linha entre"><b>' + esc(m.nome) + '</b><span class="preco">' + (m.feita ? 'feito' : m.preco + ' créditos') + '</span></div><div class="apagado">' + esc(m.descricao) + ' ' + esc(textoDaNoite(m.noite)) + '</div>' +
        (m.feita ? '' : m.disponivel ? '<button class="pequeno" style="margin-top:6px" data-acao="melhoria" data-id="' + esc(m.id) + '">Fazer</button>' : '<p class="apagado" style="margin:4px 0 0">Pede uma casa maior (Sweet Home ou mais).</p>') + '</div>').join('') + '</div>';
    }
    if (!b.morte.rip && b.casa && b.casa.santuario) x += '<div class="cartao"><h3>Sanctuary</h3><p class="sub">Quem ataca o grupo aqui dentro perde um tier de força.</p>' + (b.casa.leis.length ? '<p>Laws em vigor: ' + esc(b.casa.leis.join(', ')) + '.</p>' : '<p class="apagado">Nenhuma Law comprada.</p>') + '</div>';
    if (!b.morte.rip && b.stronghold) x += cartaoDoStronghold(b);
    const recursos = [];
    if (vin.joias != null) recursos.push('Joias: ' + vin.joias + '/' + vin.joiasMax);
    if (vin.ressonancia != null) recursos.push('Ressonância: ' + vin.ressonancia + '/' + vin.recursos.ressonancia.maximo);
    if (vin.emAndamento.length) recursos.push('Capturas em andamento: ' + vin.emAndamento.map((y) => y.nome + ' (dia ' + y.dia + ')').join(', '));
    if (recursos.length) x += '<p class="apagado" style="margin-top:8px">' + recursos.map(esc).join(' · ') + '</p>';
    if (b.progressoPortal != null) x += '<p class="apagado" style="margin-top:10px">' + (b.grupo.viagem.includes('portal') ? 'Exit Stage Left' : 'Barra para um mundo novo') + ': ' + b.progressoPortal + '/' + PROGRESSO_DO_PORTAL + '</p><div class="barra xp"><i style="width:' + Math.round((b.progressoPortal / PROGRESSO_DO_PORTAL) * 100) + '%"></i></div>';
    if (b.portalAVontade && !b.portal) x += '<button class="largo" style="margin-top:10px" data-acao="abrir-portal">Abrir o portal (Open Exploration)</button>';
    if (b.aniversarios.length) x += '<p class="ok" style="margin:10px 0 0">Hoje é aniversário de ' + b.aniversarios.map(esc).join(' e ') + '.</p>';
    if (b.variacoes.length) x += '<details style="margin-top:10px"><summary>Como este mundo difere do cânone (' + b.variacoes.length + ')</summary>' + b.variacoes.map((d) => '<p class="apagado" style="margin:6px 0 0">' + esc(d.texto) + '</p>').join('') + '</details>';
    x += '</div>';
    if (b.portal) {
      x += '<div class="cartao"><h3>' + (b.portal.motivo === 'missao' ? 'A Company abriu um caminho para outro mundo' : b.portal.motivo === 'ponte' ? 'A sala de portais (Rainbow Bridge)' : b.portal.motivo === 'paralelo' ? 'Paralelos intocados (Blank Slate)' : b.portal.motivo === 'gateway' ? 'O Gateway da Citadel' : b.portal.motivo === 'ressonancia' ? 'Um portal de ressonância' : 'Um portal se abriu') + '</h3><div class="pilha">' +
        b.portal.opcoes.map((o, i) => '<button class="largo" data-acao="viajar" data-i="' + i + '">' + esc(o.mundo) + (o.condicao ? ' · ' + esc(o.condicao) : '') + ' <span class="chip">DR ' + o.dr + '</span>' + (o.visitado ? ' <span class="chip">já visitado</span>' : '') + '</button>').join('') +
        '<button class="largo" data-acao="ficar">Ficar em ' + esc(b.local.mundo) + '</button></div></div>';
    }
    const outros = b.lugares.filter((l) => l.id !== b.lugar.id);
    if (outros.length && !b.morte.encerrada) x += '<button class="largo" style="margin-top:4px" data-aba="mapa">Ver o mapa (' + outros.length + ' outro' + (outros.length > 1 ? 's lugares' : ' lugar') + ')</button>';
    return x;
  }

  function cartaoDoAlvo(alvo) {
    if (!alvo) return '';
    const rel = ui.jogo.relacoes[alvo.chave];
    const af = rel ? rel.afinidade : 0;
    return '<div class="cartao fino"><div class="linha entre"><b>' + esc(alvo.nome) + '</b><span class="chip tier">T' + esc(alvo.tier) + '</span></div>' +
      '<div class="apagado">' + esc(subVisivel(alvo)) + '</div>' +
      (alvo.tags && alvo.tags.length ? '<div style="margin-top:6px">' + chipsDeTags(alvo.tags, dados) + '</div>' : '') +
      // Quem já está na build (a cena de atalho da campanha) não tem afinidade a ganhar.
      (estaNaBuild(ui.jogo, alvo.nome, alvo.obra) ? '<div class="apagado" style="margin-top:6px">' + (estaNoSequito(ui.jogo, alvo.nome, alvo.obra) ? 'No seu séquito.' : 'Já não está neste mundo.') + '</div></div>' :
        '<div class="apagado" style="margin-top:6px">Afinidade ' + af + '/100</div><div class="barra afinidade"><i style="width:' + af + '%"></i></div></div>');
  }

  function telaCena(c) {
    let h = '';
    if (c.alvo) h += cartaoDoAlvo(c.alvo);
    if (c.fase === 'escolha') {
      const es = escolhasDaCena(contextoDoJogo(ui.jogo, dados));
      const sugestao = (c.vozes || []).find((v) => v.momento === 'sugestao' && v.indice != null);
      h += '<div class="palco-titulo">O que fazer</div><div class="escolhas">';
      for (const e of es) {
        let lado = '';
        if (e.teste) lado = '<span class="chance">' + esc(e.teste.nome) + ' · ' + pct(e.teste.chance) + '<br>' + esc(e.teste.membro.nome) + '</span>';
        const sugerida = sugestao && sugestao.indice === e.indice;
        h += '<button data-acao="escolher" data-i="' + e.indice + '"' + (sugerida ? ' class="sugerida"' : '') + '><span>' + esc(e.texto) + (e.dica ? '<span class="dica">' + esc(e.dica) + '</span>' : '') +
          (sugerida ? '<span class="sugestao">' + esc(sugestao.fala) + ' sugere isto</span>' : '') + '</span>' + lado + '</button>';
      }
      h += '</div><p class="apagado" style="margin-top:8px">Ou escreva o que quer fazer, com as suas palavras, na caixa abaixo.</p>';
      return h;
    }
    if (c.logDoCombate && c.logDoCombate.length) h += '<details class="cartao fino"><summary>Como foi a luta (' + c.logDoCombate.length + ' lances)</summary><div class="log">' + c.logDoCombate.map((l) => '<div>' + esc(l) + '</div>').join('') + '</div></details>';
    const pend = c.pendente && c.pendente.tipo === 'combate';
    h += '<div class="escolhas"><button class="principal" data-acao="continuar">' + (pend ? 'Lutar!' : 'Continuar') + '</button></div>';
    return h;
  }

  function cartaoCombatente(x, comb, ator, selecionavel) {
    const estados = Object.keys(x.estados || {}).map((k) => '<span class="chip ' + (ESTADOS_DE_COMBATE[k] && ESTADOS_DE_COMBATE[k].ruim ? 'ruim' : 'bom') + '">' + esc(ESTADOS_DE_COMBATE[k] ? ESTADOS_DE_COMBATE[k].nome : k) + '</span>').join(' ');
    const cls = ['combatente'];
    if (ator && ator.id === x.id) cls.push('vez');
    if (x.fora || x.capturado) cls.push('fora');
    if (selecionavel) cls.push('selecionavel');
    let extra = '';
    if (x.capturado) extra = ' <span class="chip rosa">capturado</span>';
    else if (x.capturavel && comb.meiosDeCaptura.length && !x.fora) extra = ' <span class="chip rosa">captura ' + pct(chanceDeCapturaDe(comb, x)) + '</span>';
    const tag = selecionavel ? 'button' : 'div';
    return '<' + tag + ' class="' + cls.join(' ') + '"' + (selecionavel ? ' data-acao="alvo" data-id="' + x.id + '"' : '') + '>' +
      '<div class="linha entre"><span class="nome">' + esc(x.nome) + ' <span class="chip tier">T' + esc(tierComoTexto(x.tier)) + '</span>' + extra + '</span><span class="pv">' + x.pv + '/' + x.pvMax + '</span></div>' +
      barraDeVida(x.pv, x.pvMax) + (estados ? '<div style="margin-top:4px">' + estados + '</div>' : '') + '</' + tag + '>';
  }

  function telaCombate(c) {
    const comb = c.combate;
    const ator = atorAtual(comb);
    const sel = ui.selecao;
    let h = '<div class="palco-titulo">Luta: ' + esc(c.titulo) + '</div>';
    if (comb.foraDaLuta && comb.foraDaLuta.length) h += '<p class="apagado letal">Fora desta luta: ' + comb.foraDaLuta.map((f) => esc(f.nome) + ' (' + esc(f.motivo) + ')').join('; ') + '.</p>';
    const etiquetasDaLuta = [comb.formacao && comb.formacao !== 'equilibrada' ? '<span class="chip azul">Formação ' + esc(FORMACOES_DA_TELA[comb.formacao] || comb.formacao) + '</span>' : ''].concat((comb.sinergias || []).map((x) => '<span class="chip rosa">' + esc(x) + '</span>'));
    const pares = Object.entries(comb.parceiros || {}).filter(([, l]) => l && l.length).length;
    if (pares) etiquetasDaLuta.push('<span class="chip bom">Ataque conjunto disponível</span>');
    if (etiquetasDaLuta.some(Boolean)) h += '<div class="sinergias">' + etiquetasDaLuta.filter(Boolean).join('') + '</div>';
    if (comb.letal) h += '<p class="erro letal">Luta de verdade: se o grupo perder, cada um que caiu pode morrer (' + Math.round((comb.chanceDeMorte != null ? comb.chanceDeMorte : CHANCE_DE_MORTE) * 100) + '%). Se o contractor morrer e ninguém trouxer de volta, é fim de jogo. Fugir ainda é possível.</p>';
    h += '<div class="arena"><div><div class="lado-titulo">Inimigos</div>';
    for (const x of comb.combatentes.filter((y) => y.lado === 'inimigos')) {
      const pode = sel && sel.alvo === 'inimigo' && !x.fora && !x.capturado && (sel.acao !== 'capturar' || x.capturavel);
      h += cartaoCombatente(x, comb, ator, pode);
    }
    h += '</div><div><div class="lado-titulo">Séquito</div>';
    for (const x of comb.combatentes.filter((y) => y.lado === 'grupo')) {
      const pode = sel && sel.alvo === 'aliado' && !x.fora;
      h += cartaoCombatente(x, comb, ator, pode);
    }
    h += '</div></div>';
    if (ator && ator.lado === 'grupo') {
      const acoes = acoesDoAtor(comb, ator, dados);
      h += '<div class="cartao fino"><div class="linha entre"><b>Vez de ' + esc(ator.nome) + '</b>' + (sel ? '<button class="pequeno" data-acao="cancelar-alvo">Cancelar</button>' : '') + '</div>';
      if (sel) h += '<p class="apagado" style="margin:6px 0 0">Toque em ' + (sel.alvo === 'aliado' ? 'um aliado' : 'um inimigo') + ' para ' + esc((acoes.find((a) => a.id === sel.acao) || {}).nome || sel.acao).toLowerCase() + '.</p>';
      // Botões fixos: Atacar, Defender, Capturar e Fugir ficam sempre no mesmo lugar, para qualquer
      // membro (desligados quando não valem). As habilidades de cada um vêm embaixo, separadas.
      const botao = (a, rotuloFixo) => {
        if (!a) return '<button disabled>' + esc(rotuloFixo) + '</button>';
        let rot = esc(a.nome);
        if (a.recarga > 0) rot += ' (' + a.recarga + ')';
        if (a.chance != null) rot += ' · ' + pct(a.chance);
        const classes = [sel && sel.acao === a.id ? 'marcada' : '', a.id === 'conjunto' ? 'conjunto' : ''].filter(Boolean).join(' ');
        if (a.id === 'conjunto' && a.parceira) rot = 'Ataque conjunto com ' + esc(a.parceira);
        return '<button data-acao="agir" data-id="' + esc(a.id) + '"' + (a.pronta ? '' : ' disabled') + (classes ? ' class="' + classes + '"' : '') + ' title="' + esc(a.descricao) + '">' + rot + '</button>';
      };
      const FIXAS = [['atacar', 'Atacar'], ['defender', 'Defender'], ['capturar', 'Capturar'], ['fugir', 'Fugir']];
      h += '<div class="acoes-fixas">' + FIXAS.map(([id, rot]) => botao(acoes.find((a) => a.id === id), rot)).join('') + '</div>';
      const habilidades = acoes.filter((a) => !FIXAS.some(([id]) => id === a.id));
      if (habilidades.length) {
        h += '<div class="lado-titulo" style="margin-top:10px">Habilidades de ' + esc(ator.nome) + '</div><div class="acoes-combate">';
        for (const a of habilidades) h += botao(a);
      }
      else h += '<div>';
      h += '</div><button class="largo" style="margin-top:8px" data-acao="automatico">Automático até o fim</button></div>';
    }
    if (comb.log.length) h += '<div class="lado-titulo">Lances</div><div class="log" id="log-da-luta">' + comb.log.slice(-14).map((l) => '<div>' + esc(l) + '</div>').join('') + '</div>';
    return h;
  }

  // -------------------------------------------------------------------------
  // Mapa: os lugares conhecidos ao redor de onde o grupo está, e um cartão para cada um.

  function svgDoMapa(m) {
    const aqui = m.lugares.find((l) => l.aqui) || m.lugares[0];
    const outros = m.lugares.filter((l) => l !== aqui);
    const W = 360;
    const H = outros.length > 6 ? 300 : 260;
    const cx = W / 2;
    const cy = H / 2;
    const rx = W / 2 - 52;
    const ry = H / 2 - 34;
    const pos = new Map([[aqui.id, [cx, cy]]]);
    outros.forEach((l, i) => {
      const ang = -Math.PI / 2 + (i / outros.length) * Math.PI * 2;
      pos.set(l.id, [cx + Math.cos(ang) * rx, cy + Math.sin(ang) * ry]);
    });
    let svg = '<svg class="mapa-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Mapa de ' + esc(m.mundo) + '">';
    outros.forEach((l, i) => {
      const [x, y] = pos.get(l.id);
      svg += '<line class="ligacao daqui" x1="' + cx + '" y1="' + cy + '" x2="' + x.toFixed(1) + '" y2="' + y.toFixed(1) + '"/>';
      const prox = outros[(i + 1) % outros.length];
      if (outros.length > 2 && prox !== l) {
        const [x2, y2] = pos.get(prox.id);
        svg += '<line class="ligacao" x1="' + x.toFixed(1) + '" y1="' + y.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) + '"/>';
      }
    });
    for (const l of m.lugares) {
      const [x, y] = pos.get(l.id);
      const cls = ['no', l.aqui ? 'aqui' : '', l.historia ? 'historia' : '', l.escondido ? 'secreto' : ''].filter(Boolean).join(' ');
      const nome = l.nome.length > 22 ? l.nome.slice(0, 21) + '…' : l.nome;
      svg += '<g class="' + cls + '" data-acao="ver-lugar" data-id="' + esc(l.id) + '" tabindex="0" role="button" aria-label="' + esc(l.nome) + '"><circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + (l.aqui ? 11 : 8) + '"/>' +
        '<text x="' + x.toFixed(1) + '" y="' + (y + (l.aqui ? 26 : 22)).toFixed(1) + '">' + esc(nome) + '</text></g>';
    }
    return svg + '</svg>';
  }

  function telaMapa(p) {
    const m = mapaDaPartida(ui.jogo, dados);
    const emCena = !!ui.jogo.cena;
    let h = heroiDoMundo(p);
    h += '<h1>Mapa</h1>';
    if (m.generico) h += '<p class="apagado">Este mundo ainda não tem um mapa próprio no jogo: estes são lugares comuns a qualquer mundo.</p>';
    h += '<div class="cartao fino">' + svgDoMapa(m) + '<p class="apagado" style="margin:0;text-align:center">Toque num lugar para ver o que há lá. Contorno dourado: a história passa por ali.' + (m.porDescobrir ? ' Ainda há ' + (m.porDescobrir > 1 ? m.porDescobrir + ' lugares escondidos' : 'um lugar escondido') + ' por descobrir.' : '') + '</p></div>';
    if (emCena) h += '<p class="evento">Termine a cena atual na Aventura antes de viajar.</p>';
    h += '<div class="lugares-grade">';
    const ordem = m.lugares.slice().sort((a, b) => (b.aqui - a.aqui) || (b.historia - a.historia));
    for (const l of ordem) {
      const chips = [l.aqui ? '<span class="chip grupo">você está aqui</span>' : '', l.historia ? '<span class="chip rosa">história</span>' : '', l.escondido ? '<span class="chip azul">secreto</span>' : '', l.casa ? '<span class="chip">casa</span>' : ''].filter(Boolean).join(' ');
      h += '<div class="cartao cartao-lugar' + (l.aqui ? ' aqui' : '') + '" id="lugar-' + esc(l.id) + '"' + (ui.lugarVisto === l.id ? ' style="box-shadow:0 0 0 2px var(--destaque)"' : '') + '>' +
        '<div class="linha entre"><h3 style="margin:0">' + esc(l.nome) + '</h3></div>' + (chips ? '<div>' + chips + '</div>' : '') +
        (l.descricao ? '<p class="descricao">' + esc(l.descricao) + '</p>' : '') +
        (l.tags.length ? '<div>' + chipsDeTags(l.tags, dados) + '</div>' : '') +
        (l.eventos.length ? '<div class="evento" style="margin:0">Hoje: ' + l.eventos.map(esc).join(', ') + '</div>' : '') +
        (l.gente.length ? '<div class="apagado">Costuma estar lá agora: ' + l.gente.map(esc).join(', ') + '</div>' : '') +
        (l.lembrancas ? '<div class="apagado">O grupo tem ' + l.lembrancas + ' lembrança' + (l.lembrancas > 1 ? 's' : '') + ' daqui.</div>' : '') +
        (l.aqui ? '<button data-acao="explorar-aqui"' + (emCena ? ' disabled' : '') + '>' + (l.casa ? 'Passar o tempo em casa' : 'Explorar aqui') + '</button>' :
          '<button class="principal" data-acao="ir" data-id="' + esc(l.id) + '"' + (emCena ? ' disabled' : '') + '>Viajar para cá</button>') + '</div>';
    }
    return h + '</div>';
  }

  // -------------------------------------------------------------------------
  // Séquito

  // Sub-grupo do banco para a tela. O banco marca obras inteiras com rótulo de conteúdo adulto
  // ("Hentai"); o jogo só usa o material para todas as idades, então mostra a obra no lugar.
  function subVisivel(p) {
    return p.sub && !/^hentai$/i.test(String(p.sub).trim()) ? p.sub : p.obra;
  }

  function telaPerfil(p) {
    const INT = (dados.jogo.personalidades && dados.jogo.personalidades.interesses) || {};
    let h = '<button class="pequeno" data-acao="fechar-perfil">← Séquito</button>';
    h += '<h1 style="margin-top:10px">' + esc(p.nome) + '</h1><p class="sub">' + esc(p.obra) + ' · T' + esc(tierComoTexto(p.tier)) + ' · ' + esc(p.papel) + '</p>';
    h += '<div class="cartao fino">';
    h += '<p style="margin:0 0 6px"><b>Idade:</b> ' + esc(p.idade.texto) + ' <span class="apagado">(' + esc(p.idade.motivo) + (p.idade.fonte ? ' Fonte: ' + esc(p.idade.fonte) : '') + ')</span></p>';
    h += p.tracos.length ? '<p style="margin:0"><b>Jeito:</b> ' + p.tracos.map((t) => '<span class="chip">' + esc(t) + '</span>').join(' ') + '</p>' : '<p class="apagado" style="margin:0">Sem traço de personalidade registrado: reage do jeito padrão.</p>';
    if (p.interesses.length) h += '<p style="margin:6px 0 0"><b>Gosta de:</b> ' + p.interesses.map((t) => esc(t) + (INT[t] ? ' <span class="apagado">(' + esc(INT[t].descricao) + ')</span>' : '')).join(', ') + '</p>';
    h += '</div><h2>O que sente por ' + esc(ui.jogo.build.contractor || 'você') + '</h2><div class="cartao fino">';
    const dims = ['amizade', 'confianca', 'respeito', 'lealdade'].concat(p.relacao.rivalidade ? ['rivalidade'] : [], p.romancePossivel ? ['romance'] : []);
    for (const k of dims) h += '<div class="linha entre"><span>' + esc(NOME_DA_DIMENSAO[k]) + '</span><span>' + (p.relacao[k] || 0) + '</span></div><div class="barra afinidade"><i style="width:' + (p.relacao[k] || 0) + '%"></i></div>';
    h += '</div>';
    if (p.lacos.length) {
      h += '<h2>Com o resto do séquito</h2><div class="cartao fino">' + p.lacos.map((l) => '<div class="linha entre"><span>' + esc(l.nome) + '</span><span class="apagado">' + (l.rivalidade > l.amizade ? 'rival · ' + l.rivalidade : 'amizade ' + l.amizade + (l.rivalidade ? ' · rivalidade ' + l.rivalidade : '')) + '</span></div>').join('') + '</div>';
    }
    h += '<h2>Histórico</h2><div class="cartao fino">' + (p.ficha.length ? p.ficha.map((f) => '<p style="margin:4px 0"><span class="apagado">Dia ' + f.dia + ':</span> ' + esc(f.texto) + '</p>').join('') : '<p class="apagado" style="margin:0">Nada marcante ainda. Conversas, presentes e cenas juntos ficam aqui.</p>') + '</div>';
    return h;
  }

  function telaSequito() {
    if (ui.perfil) {
      const p = perfilDaCompanion(ui.jogo, dados, ui.perfil);
      if (p) return telaPerfil(p);
      ui.perfil = null;
    }
    const b = resumoDaBase(ui.jogo, dados);
    const acoes = (dados.jogo.acoes && dados.jogo.acoes.acoes) || {};
    const rels = resumoDasRelacoes(ui.jogo, dados);
    const noGrupo = b.membros.filter((m) => m.ativo);
    const naReserva = b.membros.filter((m) => !m.ativo);
    const cheio = noGrupo.length >= MAX_ATIVOS;
    let h = '<h1>Séquito</h1>';
    // Quem luta, num relance: 4 vagas, o contractor sempre na primeira.
    h += '<div class="cartao fino"><div class="linha entre"><b>Grupo ativo</b><span class="chip grupo">' + noGrupo.length + '/' + MAX_ATIVOS + '</span></div><div class="vagas">';
    for (let i = 0; i < MAX_ATIVOS; i++) {
      const m = noGrupo[i];
      h += m ? '<div class="vaga"><b>' + esc(m.nome) + '</b><span class="apagado">T' + esc(tierComoTexto(m.tierNum)) + '</span></div>' : '<div class="vaga vazia">vaga livre</div>';
    }
    const foraAqui = quemFicaForaDaLuta(ui.jogo, dados);
    if (foraAqui.length) h += '</div><p class="erro" style="margin:6px 0 0">Neste mundo não lutam: ' + foraAqui.map((f) => esc(f.nome) + ' (' + esc(f.motivo) + ')').join('; ') + '. Veja em Missões.</p><div>';
    h += '</div><p class="apagado" style="margin:4px 0 0">Só quem está no grupo luta. ' + (cheio ? 'Grupo cheio: na reserva, toque em "Trocar com…" para pôr alguém no lugar de outro.' : 'Na reserva, toque em "Pôr no grupo".') + '</p></div>';
    const secao = (titulo, lista) => (lista.length ? '<h2>' + titulo + ' <span class="apagado" style="font-size:.85rem">(' + lista.length + ')</span></h2>' : '');
    const cartoes = [];
    for (const m of noGrupo.concat(naReserva)) {
      if (m === noGrupo[0]) cartoes.push(secao('No grupo', noGrupo));
      if (m === naReserva[0]) cartoes.push(secao('Na reserva', naReserva));
      let botoes = '';
      if (!m.ehContractor && m.ativo) botoes = '<button class="pequeno" data-acao="ativo" data-id="' + esc(m.chave) + '">Mandar para a reserva</button>';
      else if (!m.ehContractor && !m.dedicado) {
        if (!cheio) botoes = '<button class="pequeno principal" data-acao="ativo" data-id="' + esc(m.chave) + '">Pôr no grupo</button>';
        else botoes = '<div class="trocas">' + noGrupo.filter((x) => !x.ehContractor).map((x) => '<button class="pequeno" data-acao="trocar-grupo" data-id="' + esc(m.chave) + '" data-sai="' + esc(x.chave) + '">Trocar com ' + esc(x.nome) + '</button>').join('') + '</div>';
      }
      const xpMax = experienciaParaSubir(m.nivel);
      let h = '';
      h += '<div class="cartao ' + (m.ativo ? 'sequito-grupo' : 'sequito-reserva') + '"><div class="linha entre"><div><b>' + esc(m.nome) + '</b> <span class="chip tier">T' + esc(tierComoTexto(m.tierNum)) + '</span> <span class="chip">' + esc(m.ehContractor ? 'contractor' : m.papel) + '</span></div>' +
        (m.ativo ? '<span class="chip grupo">no grupo</span>' : '<span class="chip">' + (m.dedicado ? 'na Citadel' : 'reserva') + '</span>') + '</div>' +
        (botoes ? (botoes.startsWith('<div') ? botoes : '<div class="trocas">' + botoes + '</div>') : '') +
        '<div class="apagado">' + esc(m.ehContractor ? (m.corpo ? 'No corpo de ' + m.corpo : 'Contractor') : m.obra) + '</div>' +
        '<div class="linha entre" style="margin-top:6px"><span class="apagado">Vida ' + m.pv + '/' + m.atributos.pvMax + '</span><span class="apagado">Nível ' + m.nivel + ' · ' + m.xp + '/' + xpMax + ' XP</span></div>' +
        barraDeVida(m.pv, m.atributos.pvMax) +
        '<div class="atributos">' + Object.entries(ATRIBUTOS).map(([k, n]) => '<div><b>' + m.atributos[k] + '</b><span>' + n + '</span></div>').join('') + '</div>';
      if (m.tags.length) h += '<div style="margin-top:8px">' + chipsDeTags(m.tags, dados) + '</div>';
      if (m.acoes.length) h += '<div class="apagado" style="margin-top:6px">Habilidades: ' + m.acoes.map((a) => esc(acoes[a] ? acoes[a].nome : a)).join(', ') + '</div>';
      if (m.fontes.length) h += '<div class="apagado">' + m.fontes.map(esc).join(' · ') + '</div>';
      const rel = !m.ehContractor && rels.membros.find((x) => x.chave === m.chave);
      if (rel) {
        const dims = ['amizade', 'confianca', 'respeito', 'lealdade'].concat(rel.relacao.rivalidade ? ['rivalidade'] : [], rel.romancePossivel ? ['romance'] : []);
        if (rel.tracos.length) h += '<div style="margin-top:6px">' + rel.tracos.map((t) => '<span class="chip">' + esc(t) + '</span>').join(' ') + '</div>';
        h += '<div class="apagado" style="margin-top:6px">' + esc(rel.idade.texto) + ' · ' + dims.map((k) => esc(NOME_DA_DIMENSAO[k]) + ' ' + rel.relacao[k]).join(' · ') + '</div>';
        if (rel.recusa) h += '<p class="erro">Ainda não confia em ' + esc(ui.jogo.build.contractor || 'você') + ' para lutar junto (lealdade baixa: use Conversar).</p>';
        h += '<button class="pequeno" style="margin-top:6px;margin-right:6px" data-acao="perfil" data-id="' + esc(m.chave) + '">Perfil</button>';
        if (!b.morte.rip) h += '<button class="pequeno" style="margin-top:6px" data-acao="conversar" data-id="' + esc(m.chave) + '"' + (rel.conversouHoje ? ' disabled' : '') + '>' + (rel.conversouHoje ? 'Já conversaram hoje' : 'Conversar') + '</button>';
        if (b.stronghold) {
          const sh = b.stronghold;
          h += '<div class="linha" style="margin-top:6px">' + (m.dedicado ? '<span class="chip">na Citadel' + (sh.comandante === m.chave ? ' · Commander' : '') + '</span><button class="pequeno" data-acao="dedicar" data-sim="" data-id="' + esc(m.chave) + '">Voltar ao séquito</button>' + (sh.podeComandante && sh.comandante !== m.chave ? '<button class="pequeno" data-acao="comandante" data-id="' + esc(m.chave) + '">Nomear Commander</button>' : '') : '<button class="pequeno" data-acao="dedicar" data-sim="1" data-id="' + esc(m.chave) + '">Dedicar à Citadel</button>') + '</div>';
        }
      }
      const tat = resumoDosVinculos(ui.jogo, dados).recursos.tatuagem;
      const feitas = ((ui.jogo.membros[m.chave] || {}).tatuagens || []).length;
      if (tat && feitas < tat.vagas && !b.morte.rip) {
        h += '<div class="linha" style="margin-top:8px"><select id="tat-' + esc(m.chave) + '">' + Object.entries(ATRIBUTOS).map(([k, n]) => '<option value="' + k + '">' + esc(n) + ' +' + tat.percentual + '%</option>').join('') + '</select><button class="pequeno" data-acao="tatuar" data-id="' + esc(m.chave) + '">Tatuar (' + (tat.vagas - feitas) + ')</button></div>';
      }
      if (!b.morte.rip) {
        h += '<details style="margin-top:8px"><summary class="apagado">Power Swap</summary><p class="apagado">Troca o poder pelo de outra pessoa: o tier passa a ser o do dono original. A Company cobra a diferença de preço' + (m.ehContractor ? '' : ', mais 20% do tier antigo') + '.</p><div class="linha"><select id="ps-' + esc(m.chave) + '">' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((t) => '<option value="' + t + '">Tier ' + t + '</option>').join('') + '</select><button class="pequeno" data-acao="power-swap" data-id="' + esc(m.chave) + '">Trocar</button></div></details>';
      }
      if (!m.ehContractor) {
        const dv = m.entrada === 'compra' ? devolucaoDePessoa(ui.jogo, dados, m.chave) : null;
        h += '<div class="linha" style="margin-top:8px"><button class="pequeno perigo" data-acao="vender" data-id="' + esc(m.chave) + '">Vender para a Company</button>' +
          (dv && dv.pode ? '<button class="pequeno" data-acao="devolver-pessoa" data-id="' + esc(m.chave) + '">Devolver (' + dv.reembolso + (dv.cheio ? ', preço cheio' : ', 80%') + ')</button>' : '') + '</div>';
      }
      h += '</div>';
      cartoes.push(h);
    }
    h += cartoes.join('');
    for (const e of b.morte.espiritos) h += '<div class="cartao fino"><b>' + esc(e.nome) + '</b> <span class="chip">espírito</span><div class="apagado">Sem corpo, segura pela Fatality Defense. Volta no dia ' + e.ate + '.</div></div>';
    for (const r of b.morte.renascimentos) h += '<div class="cartao fino"><b>' + esc(r.nome) + '</b> <span class="chip">sem corpo</span><div class="apagado">A garantia da Company entrega um corpo novo no dia ' + r.dia + '.</div></div>';
    const g = b.grupo;
    const t = (dados.jogo.tags && dados.jogo.tags.tags) || {};
    const eq = resumoDaEquipe(ui.jogo, dados);
    h += '<h2>Formação e equipe</h2><div class="cartao fino"><div class="linha" style="flex-wrap:wrap;gap:6px">' +
      Object.entries(eq.formacoes).map(([id, f]) => '<button class="pequeno' + (eq.formacao === id ? ' principal' : '') + '" data-acao="formacao" data-id="' + id + '" aria-pressed="' + (eq.formacao === id) + '">' + esc(f.nome) + '</button>').join('') + '</div>' +
      '<p class="apagado" style="margin:6px 0 0">' + esc(eq.formacoes[eq.formacao].descricao) + '</p>';
    const PAR = { afinadas: 'dupla afinada (+10% de ataque)', rivais: 'rivais que se empurram (+5% de ataque)', conjunto: 'ataque conjunto' };
    h += eq.pares.length ? '<p style="margin:8px 0 0"><b>No grupo ativo</b></p>' + eq.pares.map((p) => '<p class="apagado" style="margin:2px 0">' + esc(p.nomes.join(' e ')) + ': ' + p.tipos.map((t) => PAR[t]).join(', ') + '</p>').join('') :
      '<p class="apagado" style="margin:8px 0 0">Ninguém no grupo ativo luta em dupla ainda. Amizade 40 entre duas companions libera o ataque conjunto; 60, a sinergia.</p>';
    h += '</div>';
    const rd = b.rides;
    if (rd.acesso || rd.atual) {
      const TIPO = { terra: 'terra', ar: 'ar', agua: 'água', espaco: 'espaço' };
      h += '<h2>Garagem (Shipwright)</h2><div class="cartao fino">';
      h += rd.atual ? '<p style="margin:0"><b>' + esc(rd.atual.nome) + '</b> <span class="chip">' + TIPO[rd.atual.tipo] + ' · Grade ' + rd.atual.grade + '</span></p><p class="apagado" style="margin:4px 0 0">Ir de um lugar a outro não gasta período' + (rd.atual.tipo === 'agua' ? ' (entre lugares com água)' : '') + '; fugir fica ' + rd.atual.grade * 4 * (rd.tripulacao ? 2 : 1) + '% mais fácil' + (rd.atual.grade >= 2 ? '; +1 nos testes de exploração' : '') + '.</p>' : '<p class="apagado" style="margin:0">Nenhuma Ride ainda.</p>';
      if (rd.pedido) h += '<p class="apagado" style="margin:6px 0 0">A caminho: ' + esc(rd.pedido.nome) + '.</p>';
      else if (rd.acesso) {
        h += '<div class="linha" style="margin-top:8px"><select id="ride-modelo">' + rd.modelos.map((m) => '<option value="' + esc(m.id) + '">' + esc(m.nome) + ' (' + TIPO[m.tipo] + ', G' + m.grade + (m.prazo === 0 ? ', na hora' : m.prazo <= 2 ? ', 12 h' : ', ' + Math.ceil(m.prazo / 3) + ' dias') + ')</option>').join('') + '</select><button class="pequeno" data-acao="pedir-ride"' + (rd.espera > 0 ? ' disabled' : '') + '>Pedir</button></div>';
        if (rd.espera > 0) h += '<p class="apagado" style="margin:4px 0 0">Próximo pedido em 12 horas desde o último.</p>';
      }
      h += '</div>';
    }
    h += '<h2>Proteções</h2><div class="cartao fino">';
    const defs = Object.entries(g.defesas);
    h += defs.length ? defs.map(([s, n]) => '<span class="chip ' + (n >= 2 ? 'bom' : '') + '">' + esc(t[s] ? t[s].nome : s) + ' · ' + (n >= 2 ? 'imune' : 'resiste') + '</span>').join(' ') : '<span class="apagado">Nenhuma Defense.</span>';
    const vinG = resumoDosVinculos(ui.jogo, dados).recursos;
    const fora = [vinG.chantagem ? 'chantagem (Tormentor’s Toolbox)' : '', vinG.ressonancia ? 'amarração (Tantric Arts)' : ''].filter(Boolean);
    h += '<div class="apagado" style="margin-top:8px">Captura em combate: ' + (g.captura.length ? g.captura.map((c) => esc(c.nome) + (c.metodo === 'selo' ? ' (72 horas)' : c.metodo === 'joia' ? ' (3 dias)' : '')).join(', ') : 'nenhum meio') + (fora.length ? '. Fora da luta: ' + fora.join(', ') + ', em Conhecidos' : '') + '. A confissão (afinidade 100) sempre captura.</div></div>';
    h += '<h2>A build no jogo</h2><div class="cartao fino lista-opcoes">';
    const r = contextoDoJogo(ui.jogo, dados).r;
    const mapa = dados.jogo.efeitos.opcoes;
    const cats = dados.jogo.efeitos.categorias || {};
    for (const [id, q] of Object.entries(r.posse)) {
      if (!(q > 0) || id.startsWith('intensity/')) continue;
      const op = Object.values(dados.categorias).flatMap((c) => c.opcoes).find((o) => o.id === id);
      const def = mapa[id] || cats[id.split('/')[0]];
      h += '<div class="item"><b>' + esc(op ? op.nome : id) + '</b>' + (q > 1 ? ' x' + q : '') + '<div class="' + (def && def.descricao ? 'sub' : 'apagado') + '">' + esc(def && def.descricao ? def.descricao : 'Sem efeito de jogo ainda; vale para as situações.') + '</div></div>';
    }
    h += '</div>';
    const fortes = rels.lacos.filter((l) => l.amizade >= 40 || l.rivalidade >= 30);
    if (fortes.length) {
      h += '<h2>Laços no séquito</h2><div class="cartao fino">' + fortes.map((l) => '<p>' + esc(l.a) + ' e ' + esc(l.b) + ': ' + (l.rivalidade > l.amizade ? 'rivais (' + l.rivalidade + ')' : 'amigas (' + l.amizade + ')') + '</p>').join('') + '</div>';
    }
    const vin = resumoDosVinculos(ui.jogo, dados);
    if (vin.emAndamento.length) {
      h += '<h2>Capturas em andamento</h2>';
      for (const x of vin.emAndamento) h += '<div class="cartao fino"><b>' + esc(x.nome) + '</b> <span class="chip">' + (x.metodo === 'joia' ? 'joia' : 'selo') + '</span><div class="apagado">' + esc(x.obra) + ' · completa no dia ' + x.dia + '.</div></div>';
    }
    const conhecidosAqui = Object.values(ui.jogo.relacoes).filter((x) => !x.capturada).sort((a, b) => b.afinidade - a.afinidade);
    if (conhecidosAqui.length) {
      h += '<h2>Conhecidos</h2>';
      const mundo = b.local.mundo;
      for (const x of conhecidosAqui.slice(0, 30)) {
        const chave = Object.keys(ui.jogo.relacoes).find((k) => ui.jogo.relacoes[k] === x);
        const aqui = mundoEhDaObra(dados, mundo, x.obra) && !b.morte.rip;
        let acoesDoConhecido = '';
        if (aqui && vin.recursos.chantagem) {
          acoesDoConhecido += '<button class="pequeno" data-acao="vigiar" data-id="' + esc(chave) + '">Vigiar (' + (vin.registros[chave] || 0) + ' registros)</button>' +
            '<button class="pequeno" data-acao="chantagear" data-id="' + esc(chave) + '">Chantagear (' + (vin.compliances[chave] || 0) + '/' + COMPLIANCES_PARA_CAPTURA + ')</button>';
        }
        if (aqui) {
          const conv = conviviosDaBuild(ui.jogo, dados);
          for (const [acao, def] of Object.entries(CONVIVIOS)) {
            if (!conv[acao]) continue;
            const feito = (ui.jogo.convivio || {})[chave + '|' + acao] === ui.jogo.dia;
            acoesDoConhecido += '<button class="pequeno" data-acao="conviver" data-conv="' + acao + '" data-id="' + esc(chave) + '"' + (feito ? ' disabled' : '') + '>' + esc(def.nome) + '</button>';
          }
        }
        if (aqui && vin.recursos.ressonancia) {
          const custo = custoDaAmarracao(x.tier);
          acoesDoConhecido += '<button class="pequeno" data-acao="amarrar" data-id="' + esc(chave) + '"' + (vin.ressonancia >= custo ? '' : ' disabled') + '>Amarração (' + custo + ' de Ressonância)</button>';
        }
        h += '<div class="cartao fino"><div class="linha entre"><span>' + esc(x.nome) + ' <span class="chip tier">T' + esc(x.tier) + '</span></span><span class="apagado">' + esc(x.obra) + '</span></div><div class="barra afinidade" style="margin-top:6px"><i style="width:' + x.afinidade + '%"></i></div><div class="apagado">Afinidade ' + x.afinidade + '/100 · ' + x.encontros + ' encontro(s)</div>' +
          (acoesDoConhecido ? '<div class="linha" style="margin-top:6px;flex-wrap:wrap">' + acoesDoConhecido + '</div>' : '') + '</div>';
      }
    }
    return h;
  }

  // -------------------------------------------------------------------------
  // Loja

  // A opção pede uma escolha (Talent, mundo, nome) antes de ter preço?
  function opcaoPrecisaDeEscolha(id) {
    const o = opcoesDaLoja(ui.jogo, dados, ui.loja.cat).find((x) => x.id === id);
    return !!(o && o.escolha);
  }

  function telaLoja() {
    const L = ui.loja;
    const b = resumoDaBase(ui.jogo, dados);
    let h = '<h1>Loja da Company</h1><p class="sub">O preço sai do motor do Builder, com descontos e requisitos. Saldo: <span class="creditos">' + b.creditos + (b.img ? ' · ' + b.img + ' IMG' : '') + '</span></p>';
    h += '<div class="grade2"><select id="loja-cat">' + categoriasDaLoja(dados).map((c) => '<option value="' + esc(c.id) + '"' + (c.id === L.cat ? ' selected' : '') + '>' + esc(c.titulo) + '</option>').join('') + '<option value="pessoas"' + (L.cat === 'pessoas' ? ' selected' : '') + '>Pessoas</option>' +
      '<optgroup label="Serviços da Company">' + SERVICOS.map(([id, nome]) => '<option value="' + id + '"' + (L.cat === id ? ' selected' : '') + '>' + nome + '</option>').join('') + '</optgroup></select>' +
      '<input type="search" id="loja-busca" placeholder="Buscar" value="' + esc(L.cat === 'pessoas' ? L.pessoas : L.busca) + '"></div>';
    if (L.cat === 'pessoas') return h + listaDePessoas();
    if (L.cat === 'emprestimo') return h + telaEmprestimo();
    if (L.cat === 'devolucao') return h + telaDevolucao();
    if (L.cat === 'img') return h + telaTrocaDeImg(b);
    if (L.cat === 'contrato') return h + telaContrato();
    const ops = opcoesDaLoja(ui.jogo, dados, L.cat, L.busca);
    h += '<div class="cartao fino lista-opcoes">';
    if (!ops.length) h += '<p class="apagado">Nada encontrado.</p>';
    for (const o of ops) {
      const aberto = L.sel === o.id;
      const cabeca = '<div class="linha entre"><b>' + esc(o.nome) + '</b><span class="preco">' + (o.precoDeLista == null ? '—' : o.precoDeLista) + '</span></div>' +
        '<div class="apagado">' + (o.possui ? 'Tem ' + o.possui + (o.max > 1 ? ' de ' + o.max : '') + ' · ' : '') + esc(o.efeitoNoJogo || 'Sem efeito de jogo ainda') + '</div>';
      if (!aberto) {
        // A linha inteira abre o item com o preço já calculado: um toque para ver, outro para comprar.
        h += o.esgotada ? '<div class="item">' + cabeca + '</div>' : '<button class="item opcao-loja" data-acao="abrir-opcao" data-id="' + esc(o.id) + '">' + cabeca + '</button>';
        continue;
      }
      h += '<div class="item aberto">' + cabeca + '<p class="sub" style="margin-top:6px">' + esc(o.resumo) + '</p>';
      if (o.escolha) {
        const lista = o.escolha.opcoes || [];
        h += '<label class="rotulo">' + esc(o.escolha.rotulo || 'Escolha') + '</label>';
        if (o.escolha.vazia != null && !lista.length) h += '<p class="apagado">' + esc(o.escolha.vazia) + '</p>';
        else if (o.escolha.vazia != null) {
          // Lista para tocar: cada item mostra o que faz, e tocar já mostra o preço.
          h += '<div class="lista-escolha">' + lista.map((a) => '<button class="escolha-item' + (L.escolha === a.valor ? ' marcada' : '') + '" data-acao="escolher-opcao" data-id="' + esc(o.id) + '" data-valor="' + esc(a.valor) + '"><b>' + esc(a.valor) + '</b>' + (a.resumo ? '<span>' + esc(a.resumo) + '</span>' : '') + '</button>').join('') + '</div>';
        } else h += (lista.length ? '<select id="loja-escolha" data-id="' + esc(o.id) + '"><option value="">—</option>' + lista.map((a) => '<option' + (L.escolha === a.valor ? ' selected' : '') + '>' + esc(a.valor) + '</option>').join('') + '</select>' : '<input type="text" id="loja-escolha" data-id="' + esc(o.id) + '" value="' + esc(L.escolha) + '">');
      }
      const s = L.simulacao;
      if (s) {
        h += '<p style="margin-top:8px">' + (s.pode ? 'Custa <span class="preco">' + s.custo + '</span>; sobram ' + s.saldoDepois + '.' : '<span class="erro">' + esc(s.erros.length ? s.erros.join(' ') : 'Créditos insuficientes (faltam ' + -s.saldoDepois + ').') + '</span>') + '</p>';
        if (s.troca) h += '<p class="apagado">Uma binding por vez: ' + esc(s.troca.antiga.join(', ')) + ' volta para a Company (' + s.troca.reembolso + ' créditos de volta, já na conta acima).</p>';
      } else if (o.escolha && o.escolha.vazia == null) h += '<p class="apagado" style="margin-top:8px">Escolha acima e o preço aparece aqui.</p>';
      // Comprar fica livre quando o preço já está na tela e cabe no saldo; com campo de texto,
      // o toque em Comprar lê o campo, calcula e compra de uma vez.
      const livre = s ? s.pode : !!(o.escolha && o.escolha.vazia == null && !(o.escolha.opcoes || []).length);
      h += '<div class="linha" style="margin-top:6px"><button class="pequeno principal" data-acao="comprar" data-id="' + esc(o.id) + '"' + (livre ? '' : ' disabled') + '>' + (s && s.pode ? 'Comprar por ' + s.custo : 'Comprar') + '</button><button class="pequeno" data-acao="fechar-opcao">Fechar</button></div></div>';
    }
    h += '</div>';
    return h;
  }

  function telaEmprestimo() {
    const c = resumoDoContrato(ui.jogo, dados);
    const e = c.emprestimo;
    let h = '<div class="cartao"><h3>Empréstimo</h3><p class="sub">O empréstimo é um saldo à parte, com juros de ' + String(Math.round(e.taxa * 1000) / 10).replace('.', ',') + '% a cada 30 dias. Sem crédito para os juros, eles entram no empréstimo; passando do limite, viram dívida.' + (e.semIsencao ? ' Interest Enforced: os juros vêm todo mês.' : ' Se você pagar do principal no mês o dobro dos juros, o mês sai sem juros.') + '</p>' +
      '<div class="atributos"><div><b>' + e.devedor + '</b><span>Devedor</span></div><div><b>' + e.limite + '</b><span>Limite</span></div><div><b>' + e.disponivel + '</b><span>Disponível</span></div><div><b>' + (e.devedor ? e.jurosPrevistos : 0) + '</b><span>Juros no dia ' + e.proximaCobranca + '</span></div></div>' +
      (e.acimaDoTeto ? '<p class="erro">Acima do limite: nada de empréstimo novo até baixar o saldo devedor.</p>' : '') +
      '<label class="rotulo" for="valor-emprestimo">Valor</label><input type="number" id="valor-emprestimo" min="1" inputmode="numeric" value="' + Math.min(50, e.disponivel || e.devedor || 50) + '">' +
      '<div class="linha" style="margin-top:8px"><button class="pequeno principal" data-acao="emprestimo"' + (e.disponivel ? '' : ' disabled') + '>Pegar</button><button class="pequeno" data-acao="pagar-emprestimo"' + (e.devedor ? '' : ' disabled') + '>Pagar</button></div></div>';
    return h;
  }

  function telaTrocaDeImg(b) {
    let h = '<div class="cartao"><h3>Trocar IMG por créditos</h3><p class="sub">IMG (Imaginary Tickets) vem de capturar ou vender gente de tier X, Y ou Z e de algumas missões. O que sobra pode virar créditos: cada IMG vale 1.000. Não tem volta.</p>' +
      '<div class="atributos"><div><b>' + b.img + '</b><span>IMG</span></div><div><b>' + b.img * 1000 + '</b><span>Créditos possíveis</span></div></div>';
    if (b.img > 0) h += '<label class="rotulo" for="valor-img">Quantos IMG</label><input type="number" id="valor-img" min="1" max="' + b.img + '" inputmode="numeric" value="1"><div class="linha" style="margin-top:8px"><button class="pequeno principal" data-acao="trocar-img">Trocar</button></div>';
    else h += '<p class="apagado">Não há IMG para trocar.</p>';
    return h + '</div>';
  }

  function telaDevolucao() {
    const lista = opcoesDevolviveis(ui.jogo, dados);
    let h = '<p class="apagado" style="margin-top:8px">Bindings, Lures, Other Controls, Sanctuaries, Talents, Defenses e Other Perks voltam por 80% do que foi pago. Origem e Heritage não têm reembolso. Pessoas compradas se devolvem pelo Séquito.</p><div class="cartao fino lista-opcoes">';
    if (!lista.length) h += '<p class="apagado">Nada para devolver.</p>';
    for (const o of lista) {
      h += '<div class="item"><div class="linha entre"><b>' + esc(o.nome) + '</b><span class="preco">' + (o.motivo ? '—' : o.reembolso) + '</span></div>' + (o.escolha ? '<div class="apagado">' + esc(o.escolha) + '</div>' : '') +
        (o.motivo ? '<div class="apagado">' + esc(o.motivo) + '</div>' : '<div class="apagado">Pago ' + o.pago + '; volta ' + o.reembolso + '.</div><button class="pequeno" style="margin-top:6px" data-acao="devolver-opcao" data-i="' + o.indice + '">Devolver</button>') + '</div>';
    }
    return h + '</div>';
  }

  function telaContrato() {
    const c = resumoDoContrato(ui.jogo, dados);
    let h = '<div class="cartao"><h3>O que o contrato muda no jogo</h3>';
    h += c.clausulas.length ? c.clausulas.map((x) => '<p><b>' + esc(x.nome) + '.</b> ' + esc(x.descricao) + '</p>').join('') : '<p class="apagado">Nenhuma cláusula de Intensity com efeito no jogo.</p>';
    if (c.recompradas.length) h += '<p class="apagado">Recompradas: ' + c.recompradas.map(esc).join(', ') + '.</p>';
    h += '</div><div class="cartao"><h3>Recompra de Intensity</h3><p class="sub">Depois de 180 dias de contrato, cada ponto de Intensity se desfaz por 500 créditos, mais 500 por ponto já recomprado. Os valores de captura e venda não mudam.</p>';
    if (c.diasParaRecompra > 0) h += '<p class="apagado">Abre em ' + c.diasParaRecompra + ' dia(s).</p>';
    for (const r of c.recompras) {
      h += '<div class="linha entre" style="margin-top:6px"><span>' + esc(r.nome) + ' <span class="chip">+' + r.pontos + '</span></span>' + (r.liberada ? '<button class="pequeno" data-acao="recomprar" data-id="' + esc(r.id) + '">' + r.preco + '</button>' : '<span class="preco">' + r.preco + '</span>') + '</div>';
    }
    if (!c.recompras.length) h += '<p class="apagado">Nenhuma cláusula com efeito no jogo para recomprar.</p>';
    h += '<p class="apagado" style="margin-top:8px">As cláusulas que só mudam o que a loja vende (como Twilight Zone) ficam na build e continuam valendo.</p>';
    return h + '</div>';
  }

  function listaDePessoas() {
    const L = ui.loja;
    const lista = buscarPessoas(ui.jogo, dados, L.pessoas);
    let h = '<p class="apagado" style="margin-top:8px">Busque pelo nome ou pela obra (pelo menos 2 letras). Comprar uma pessoa custa o preço do tier.</p><div class="cartao fino lista-opcoes">';
    if (!lista.length) h += '<p class="apagado">Nada para mostrar.</p>';
    lista.forEach((p, i) => {
      const sel = L.pessoaSel && L.pessoaSel.i === i;
      h += '<div class="item"><div class="linha entre"><span><b>' + esc(p.nome) + '</b> <span class="chip tier">T' + p.tier + '</span></span><span class="preco">' + (p.preco == null ? '—' : p.preco) + '</span></div><div class="apagado">' + esc(subVisivel(p)) + '</div>';
      if (p.naBuild) h += '<div class="apagado">Já está na build.</div>';
      else if (sel) {
        const s = L.pessoaSel.sim;
        const y = L.pessoaSel.simYeet;
        h += '<p>' + (s.pode ? 'Custa <span class="preco">' + s.custo + '</span>; sobram ' + s.saldoDepois + '.' : '<span class="erro">' + esc(s.erros.join(' ')) + '</span>') + (s.yeet ? ' <span class="apagado">Por Yeet: chega solta em algum lugar deste mundo, e é preciso ir buscar.</span>' : '') + '</p>' +
          '<div class="linha"><button class="pequeno principal" data-acao="comprar-pessoa" data-i="' + i + '"' + (s.pode ? '' : ' disabled') + '>Comprar</button>' +
          (y ? '<button class="pequeno" data-acao="comprar-pessoa" data-yeet="1" data-i="' + i + '"' + (y.pode ? '' : ' disabled') + '>Por Yeet (' + y.custo + ')</button>' : '') +
          (L.pessoaSel.simUsado ? '<button class="pequeno" data-acao="comprar-pessoa" data-usado="1" data-i="' + i + '"' + (L.pessoaSel.simUsado.pode ? '' : ' disabled') + '>Usada (' + L.pessoaSel.simUsado.custo + ')</button>' : '') + '</div>' +
          (L.pessoaSel.followers.length ? '<p class="apagado" style="margin-top:6px">Como follower (metade do preço), de:</p><div class="linha">' + L.pessoaSel.followers.map((f) => '<button class="pequeno" data-acao="comprar-pessoa" data-mestre="' + esc(f.nome) + '" data-i="' + i + '"' + (f.sim.pode ? '' : ' disabled') + '>' + esc(f.nome) + ' (' + f.sim.custo + ')</button>').join('') + '</div>' : '') +
          (L.pessoaSel.simUsado ? '<p class="apagado">Usada (Slightly Used): vem de outro contractor, mais barata e mais desconfiada no começo.</p>' : '');
      } else h += '<button class="pequeno" style="margin-top:6px" data-acao="ver-pessoa" data-i="' + i + '">Ver preço</button>';
      h += '</div>';
    });
    return h + '</div>';
  }

  // -------------------------------------------------------------------------
  // Missões, diário, mais

  function extrasDaMissao(m) {
    let x = '<p class="apagado" style="margin-top:6px">Time Limit: ' + m.prazoDias + ' dias.' + (m.condicoes || []).map((c) => ' ' + esc(CONDICOES_DE_MISSAO[c] || c)).join('') + '</p>';
    if (m.item) x += '<p class="sub">Recompensa extra: <b>' + esc(m.item.nome) + '</b>' + (m.item.tipo === 'companion' ? ' (' + esc(m.item.obra) + ', T' + esc(m.item.tier) + ')' : '') + ', ou 80% do preço em créditos.</p>';
    return x;
  }

  function telaMissoes() {
    const ofertas = ofertasDeMissao(ui.jogo, dados);
    const ativas = ui.jogo.missoes.filter((m) => m.situacao === 'andamento');
    const sm = situacaoDasMissoes(ui.jogo);
    let h = '<h1>Missões da Company</h1>';
    h += '<h2>Em andamento (' + sm.ativas + '/' + MAX_MISSOES_ATIVAS + ')</h2>';
    if (!ativas.length) h += '<p class="apagado">Nenhuma.</p>';
    for (const m of ativas) {
      h += '<div class="cartao"><div class="linha entre"><b>' + esc(m.titulo) + '</b><span class="preco">' + m.recompensa + '</span></div><div class="apagado">' + esc(m.escopo) + ' · ' + esc(m.categoria) + ' · ' + esc(m.local) + ' · até o dia ' + m.prazo + '</div>' +
        m.descricao.map((p) => '<p class="sub" style="margin-top:6px">' + esc(p) + '</p>').join('') +
        '<ul>' + m.objetivos.map((o) => '<li>' + esc(descreverObjetivo(o, ui.jogo, m)) + '</li>').join('') + '</ul>' + extrasDaMissao(m) +
        (m.obrigatoria ? '<p class="erro">Obrigatória: a dívida cresce se falhar.</p>' : '<button class="pequeno perigo" data-acao="desistir" data-id="' + esc(m.id) + '">Desistir</button>') + '</div>';
    }
    h += '<h2>No app</h2>';
    h += '<div class="linha entre"><span class="apagado">Até ' + MAX_MISSOES_ATIVAS + ' ao mesmo tempo. A lista muda sozinha a cada 3 dias.</span><button class="pequeno" data-acao="renovar"' + (sm.renovacoes > 0 && sm.ativas < MAX_MISSOES_ATIVAS ? '' : ' disabled') + '>Renovar (' + sm.renovacoes + ')</button></div>';
    if (!ofertas.length) h += '<p class="apagado">Nenhuma oferta agora. Volte em outro dia.</p>';
    for (const m of ofertas) {
      h += '<div class="cartao"><div class="linha entre"><b>' + esc(m.titulo) + '</b><span class="preco">' + m.recompensa + '</span></div><div class="apagado">' + esc(m.escopo) + ' · ' + esc(m.categoria) + ' · ' + m.prazoDias + ' dias</div>' +
        m.descricao.map((p) => '<p class="sub" style="margin-top:6px">' + esc(p) + '</p>').join('') +
        '<ul>' + m.objetivos.map((o) => '<li>' + esc(o.descricao || o.tipo) + ' (' + (o.quantidade || 1) + ')</li>').join('') + '</ul>' + extrasDaMissao(m) +
        '<button class="pequeno principal" data-acao="aceitar" data-id="' + esc(m.id) + '"' + (sm.ativas < MAX_MISSOES_ATIVAS ? '' : ' disabled') + '>Aceitar</button></div>';
    }
    const fim = ui.jogo.missoes.filter((m) => m.situacao !== 'andamento');
    if (fim.length) {
      h += '<h2>Histórico</h2>' + fim.slice().reverse().map((m) => '<div class="cartao fino"><div class="linha entre"><span>' + esc(m.titulo) + '</span><span class="' + (m.situacao === 'concluida' ? 'ok' : 'erro') + '">' + (m.situacao === 'concluida' ? '+' + m.recompensa : 'falhou') + '</span></div>' +
        (m.situacao === 'concluida' && m.item ? (m.itemRecusado ? '<div class="apagado">' + esc(m.item.nome) + ' trocado por créditos.</div>' : '<div class="linha entre" style="margin-top:6px"><span class="apagado">Recompensa: ' + esc(m.item.nome) + '</span><button class="pequeno" data-acao="recusar-item" data-id="' + esc(m.id) + '">Trocar por 80%</button></div>') : '') + '</div>').join('');
    }
    return h;
  }

  function telaCronica() {
    const c = cronicaDaPartida(ui.jogo, dados);
    let h = '<div class="cartao historia"><div class="rotulo-historia">A aventura até aqui</div>' + c.resumo.map((f) => '<p style="margin:6px 0 0">' + esc(f) + '</p>').join('') + '</div>';
    const pessoa = (x) => '<li><span>' + esc(x.nome) + '</span><span class="apagado">' + [x.ajudas ? x.ajudas + ' ajuda' + (x.ajudas > 1 ? 's' : '') : '', x.ofensas ? x.ofensas + ' ofensa' + (x.ofensas > 1 ? 's' : '') : '', x.promessasQuebradas ? x.promessasQuebradas + ' promessa quebrada' : ''].filter(Boolean).join(', ') + '</span></li>';
    if (c.marcantes.aliados.length || c.marcantes.desafetos.length) {
      h += '<div class="grade2">' +
        '<div class="cartao fino"><div class="painel-titulo">Quem lembra bem do grupo</div>' + (c.marcantes.aliados.length ? '<ul class="painel-lista">' + c.marcantes.aliados.map(pessoa).join('') + '</ul>' : '<p class="apagado" style="margin:0">Ninguém ainda.</p>') + '</div>' +
        '<div class="cartao fino"><div class="painel-titulo">Quem guarda rancor</div>' + (c.marcantes.desafetos.length ? '<ul class="painel-lista">' + c.marcantes.desafetos.map(pessoa).join('') + '</ul>' : '<p class="apagado" style="margin:0">Ninguém, por enquanto.</p>') + '</div></div>';
    }
    if (!c.cronica.length) return h + '<p class="apagado">Os momentos marcantes (capítulos, alianças, traições, promessas) entram aqui conforme acontecem.</p>';
    for (const w of c.cronica.slice().reverse()) {
      h += '<div class="cronica-mundo"><h3 style="margin:0 0 4px">' + esc(w.mundo) + '</h3><div class="apagado">Dias ' + w.primeiroDia + (w.ultimoDia !== w.primeiroDia ? ' a ' + w.ultimoDia : '') + '</div>' +
        w.fatos.slice().reverse().map((f) => '<div class="cronica-fato"><span class="quando">Dia ' + f.dia + '<br>' + esc(f.nomeDoTipo || '') + '</span><span>' + esc(f.texto) + '</span></div>').join('') + '</div>';
    }
    return h;
  }

  function telaDiario() {
    const ABAS_DO_DIARIO = [['cronica', 'Crônica'], ['diario', 'Diário de bordo'], ['conquistas', 'Conquistas']];
    let h = '<h1>Diário</h1><div class="abas-internas">' + ABAS_DO_DIARIO.map(([id, n]) => '<button class="pequeno' + (ui.diarioAba === id ? ' principal' : '') + '" data-acao="diario-aba" data-id="' + id + '">' + n + '</button>').join('') + '</div>';
    if (ui.diarioAba === 'cronica') return h + telaCronica();
    if (ui.diarioAba === 'conquistas') return h + telaConquistas();
    let dia = null;
    for (const e of ui.jogo.diario.slice().reverse()) {
      if (e.dia !== dia) {
        if (dia !== null) h += '</div>';
        h += '<h3>Dia ' + e.dia + '</h3><div class="cartao fino">';
        dia = e.dia;
      }
      h += '<p>' + esc(e.texto) + '</p>';
    }
    if (dia !== null) h += '</div>';
    return h;
  }

  function telaEnciclopedia() {
    let h = '';
    for (const w of enciclopedia(ui.jogo, dados)) {
      h += '<details class="cartao fino"' + (w.atual ? ' open' : '') + '><summary><b>' + esc(w.mundo) + '</b>' + (w.condicao ? ' <span class="apagado">· ' + esc(w.condicao) + '</span>' : '') + ' <span class="chip">DR ' + w.dr + '</span>' + (w.atual ? ' <span class="chip grupo">aqui</span>' : '') + '</summary>';
      h += '<h3>Lugares (' + w.lugares.filter((l) => l.visto).length + '/' + w.lugares.length + ')</h3>' + w.lugares.map((l) => l.visto ? '<p style="margin:4px 0"><b>' + esc(l.nome) + '</b><br><span class="apagado">' + esc(l.descricao) + '</span></p>' : '<p class="apagado" style="margin:4px 0">' + esc(l.nome) + ' (ainda não visitado)</p>').join('');
      if (w.historias.length) h += '<h3>Histórias</h3>' + w.historias.map((s) => '<p style="margin:4px 0">' + esc(s.titulo) + ' <span class="apagado">· ' + (s.concluida ? 'concluída' : s.emAndamento ? 'em andamento' : 'ainda não começou') + '</span></p>').join('');
      if (w.faccoes.length) h += '<h3>Facções</h3>' + w.faccoes.map((f) => '<div class="linha entre"><span>' + esc(f.nome) + '</span><span class="' + (f.reputacao > 0 ? 'ok' : f.reputacao < 0 ? 'erro' : 'apagado') + '">' + (f.reputacao > 0 ? '+' : '') + f.reputacao + '</span></div>').join('');
      h += '<h3>Gente conhecida (' + w.conhecidos.length + ')</h3>' + (w.conhecidos.length ? '<p class="apagado" style="margin:4px 0">' + w.conhecidos.map((c) => esc(c.nome) + (c.capturada ? ' (no séquito)' : ' (' + c.afinidade + ')')).join(', ') + '</p>' : '<p class="apagado">Ninguém ainda.</p>');
      h += '</details>';
    }
    return h;
  }

  function telaConquistas() {
    const lista = conquistasDaPartida(ui.jogo, dados);
    const feitas = lista.filter((c) => c.dia != null);
    let h = '<p class="sub">' + feitas.length + ' de ' + lista.length + '.</p>';
    for (const c of feitas.concat(lista.filter((x) => x.dia == null))) {
      h += '<div class="cartao fino"' + (c.dia == null ? ' style="opacity:.6"' : '') + '><div class="linha entre"><b>' + esc(c.nome) + '</b><span class="apagado">' + (c.dia != null ? 'dia ' + c.dia : 'a conquistar') + '</span></div><div class="apagado">' + esc(c.descricao) + '</div></div>';
    }
    return h;
  }

  // Modo administrador (homebrew): só desta partida.
  function cartaoDoAdministrador() {
    const a = painelDoAdministrador(ui.jogo, dados);
    let h = '<div class="cartao"><h3>Administrador (homebrew)</h3>';
    if (!a.ativo) {
      h += '<p class="sub">Ferramentas para personalizar esta partida fora das regras: créditos e IMG, a build inteira (opções, Intensity, companions, mundos) e a idade de quem a obra não registra. Vale só para esta partida; as outras gravadas no navegador não mudam.' + (a.homebrew ? ' Esta partida já é homebrew (desde o dia ' + a.desde + ').' : ' Ligar marca esta partida como homebrew para sempre.') + '</p>';
      return h + '<button class="pequeno" data-acao="adm-ligar">Ligar o modo administrador</button></div>';
    }
    h += '<p class="sub">Partida homebrew desde o dia ' + a.desde + ' · ' + a.usos + ' mudanças. Cada uma fica no diário.</p>';
    h += '<h4>Créditos e IMG</h4><input type="number" id="adm-creditos" inputmode="numeric" placeholder="créditos (+ ou -)">' +
      '<input type="number" id="adm-img" inputmode="numeric" placeholder="IMG (+ ou -)" style="margin-top:6px"><input type="text" id="adm-motivo" placeholder="motivo (aparece na build)" style="margin-top:6px"><button class="pequeno" style="margin-top:6px" data-acao="adm-ajustar">Lançar</button>';
    h += '<h4>Build da partida</h4><p class="apagado" style="margin:0 0 6px">Edite o texto do Builder (opções, Intensity, companions, mundos, missões) e aplique. O motor do Builder recalcula tudo; relações, dia e diário ficam.</p>';
    h += ui.admBuild == null ? '<button class="pequeno" data-acao="adm-carregar-build">Carregar a build para editar</button>' :
      '<textarea id="adm-build" style="min-height:220px">' + esc(ui.admBuild) + '</textarea><div class="trocas" style="margin-top:6px"><button class="pequeno principal" data-acao="adm-aplicar-build">Aplicar a build</button><button class="pequeno" data-acao="adm-fechar-build">Cancelar</button></div>';
    if (ui.admAvisos && ui.admAvisos.length) h += '<details style="margin-top:6px"><summary>Avisos do Builder (' + ui.admAvisos.length + ')</summary><p class="apagado">' + ui.admAvisos.map(esc).join('<br>') + '</p></details>';
    h += '<h4>Idades</h4><p class="apagado" style="margin:0 0 6px">Quem a obra registra (com fonte) não muda à mão: menor, colegial e corpo de criança continuam bloqueados. Quem depende da versão pode ganhar a época de que veio; quem não tem registro pode ganhar uma idade, com a fonte que você conferiu.</p>';
    for (const p of a.pessoas) {
      h += '<div style="border-top:1px solid #ddd;padding:6px 0"><b>' + esc(p.nome) + '</b> <span class="apagado">(' + esc(p.obra) + ') · ' + esc(p.texto) + '</span>';
      if (p.pode === 'versao') {
        h += '<div class="linha" style="margin-top:4px"><select id="adm-era-' + esc(p.chave) + '">' + p.eras.map((e) => '<option value="' + esc(e.id) + '"' + (p.manual && p.manual.era === e.id ? ' selected' : '') + '>' + esc(e.nome) + '</option>').join('') + '</select> <button class="pequeno" data-acao="adm-idade" data-id="' + esc(p.chave) + '" data-modo="versao">Usar esta versão</button></div>';
      } else if (p.pode === 'idade') {
        h += '<input type="number" id="adm-idade-' + esc(p.chave) + '" inputmode="numeric" placeholder="idade" style="margin-top:4px" value="' + (p.manual && p.manual.idade != null ? p.manual.idade : '') + '"><input type="text" id="adm-fonte-' + esc(p.chave) + '" placeholder="fonte (onde a obra diz)" style="margin-top:6px" value="' + esc((p.manual && p.manual.fonte) || '') + '">' +
          '<label class="apagado"><input type="checkbox" id="adm-colegial-' + esc(p.chave) + '"' + (p.manual && p.manual.colegial ? ' checked' : '') + '> a obra a mostra no colegial</label> <button class="pequeno" data-acao="adm-idade" data-id="' + esc(p.chave) + '" data-modo="idade">Salvar idade</button>';
      } else {
        h += '<div class="apagado">' + esc(p.motivo) + '</div>';
      }
      if (p.manual) h += ' <button class="pequeno" data-acao="adm-idade-apagar" data-id="' + esc(p.chave) + '">Voltar ao dado da obra</button>';
      h += '</div>';
    }
    if (!a.pessoas.length) h += '<p class="apagado">Ninguém no séquito ainda.</p>';
    return h + '<button class="pequeno" style="margin-top:8px" data-acao="adm-desligar">Desligar o modo administrador</button></div>';
  }

  function telaMais() {
    const e = ui.jogo.estatisticas;
    let h = '<h1>Saves e ajustes</h1>';
    h += '<div class="cartao"><h3>Leitura</h3>' +
      '<label class="ajuste"><span>Texto aparecendo aos poucos<br><span class="apagado">Só nas falas e cenas novas. Um toque ou o botão Pular mostra tudo.</span></span><input type="checkbox" data-pref="digitar"' + (ui.prefs.digitar ? ' checked' : '') + '></label>' +
      '<label class="ajuste"><span>Velocidade</span><select data-pref="velocidade">' + [['lenta', 'Lenta'], ['normal', 'Normal'], ['rapida', 'Rápida']].map(([v, n]) => '<option value="' + v + '"' + (ui.prefs.velocidade === v ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></label></div>';
    const partidas = listarPartidas(armazem);
    h += '<div class="cartao"><h3>Partidas neste navegador</h3>' + (partidas.length ? partidas.map((x) => '<div class="linha entre" style="padding:6px 0;border-top:1px solid var(--borda)"><div><div>' + esc(x.nome) + (x.id === ui.jogo.id ? ' <span class="chip grupo">jogando</span>' : '') + '</div><div class="apagado">' + esc(new Date(x.atualizadaEm).toLocaleString('pt-BR')) + '</div></div>' +
      (x.id === ui.jogo.id ? '' : '<div class="linha"><button class="pequeno" data-acao="abrir" data-id="' + esc(x.id) + '">Abrir</button><button class="pequeno perigo" data-acao="apagar" data-id="' + esc(x.id) + '">Apagar</button></div>') + '</div>').join('') : '<p class="apagado">Só a partida atual.</p>') +
      '<p class="apagado" style="margin:8px 0 0">A partida grava sozinha a cada ação.' + (armazem.temporario ? ' Este navegador não deixa gravar: use o código da partida abaixo.' : '') + '</p></div>';
    h += '<div class="cartao"><h3>Levar a build para o Builder</h3><p class="sub">O texto completo, com capturas, vendas, missões, compras e mundos novos. Cole no Builder para ver tudo no Caderno.</p>' +
      '<button data-acao="exportar">Gerar texto da build</button>' +
      (ui.exportado ? '<textarea readonly id="exportado" style="margin-top:8px">' + esc(ui.exportado) + '</textarea><button class="pequeno" data-acao="copiar" data-alvo="exportado">Copiar</button>' : '') + '</div>';
    h += '<div class="cartao"><h3>Levar a partida para outro aparelho</h3><p class="sub">Um código com a partida inteira. Cole na tela inicial do outro aparelho.</p>' +
      '<button data-acao="gerar-codigo">Gerar código da partida</button>' +
      (ui.codigo ? '<textarea readonly id="codigo" style="margin-top:8px;min-height:90px">' + esc(ui.codigo) + '</textarea><button class="pequeno" data-acao="copiar" data-alvo="codigo">Copiar</button>' : '') + '</div>';
    const pv = resumoDoPvp(ui.jogo, dados);
    if (pv.algum) {
      h += '<div class="cartao"><h3>Outros contractors (Eye Orbs)</h3><p class="sub">PvP Asset Value de quem luta: ' + pv.valor + '.</p>';
      if (pv.orbes.verde) h += '<button class="largo" data-acao="pvp-clube"' + (pv.clubeHoje ? ' disabled' : '') + '>' + (pv.clubeHoje ? 'O grupo já foi ao clube hoje' : 'Ir ao clube (Green Eye Orb)') + '</button>';
      if (pv.orbes.azul) {
        h += '<p class="apagado" style="margin:10px 0 4px">Duelo amistoso (Blue Eye Orb):</p>';
        h += pv.conhecidos.length ? '<div class="trocas">' + pv.conhecidos.map((c) => '<button class="pequeno" data-acao="pvp-duelo" data-id="' + esc(c.id) + '">' + esc(c.nome) + ' · ' + c.valor + '</button>').join('') + '</div>' : '<p class="apagado" style="margin:0">Ninguém conhecido ainda: o clube (Green Eye Orb) apresenta outros contractors.</p>';
      }
      if (pv.orbes.vermelho) h += '<button class="largo" style="margin-top:10px" data-acao="pvp-invadir"' + (pv.esperaInvasao > 0 ? ' disabled' : '') + '>' + (pv.esperaInvasao > 0 ? 'Próxima invasão em ' + pv.esperaInvasao + ' dias' : 'Invadir outro mundo (Red Eye Orb)') + '</button><p class="apagado" style="margin:4px 0 0">Luta de verdade. Depois, uma semana de risco de contra-invasão.</p>';
      if (pv.orbes.branco) {
        h += '<p class="apagado" style="margin:10px 0 4px">Chamados (White Eye Orb): ' + pv.chamados + ' atendidos, ' + pv.vitoriasEmChamados + ' vitórias' + (pv.gold ? ' · Gold' : '') + '.</p>';
        if (pv.chamado) h += '<div class="trocas"><button class="pequeno principal" data-acao="pvp-atender">Atender ' + esc(pv.chamado.quem) + '</button>' + (pv.gold ? '' : '<button class="pequeno" data-acao="pvp-recusar">Recusar</button>') + '</div>';
        else h += '<p class="apagado" style="margin:0">Nenhum chamado hoje.</p>';
      }
      h += '</div>';
    }
    const rs = resumoDasRelacoes(ui.jogo, dados).membros;
    const porEstado = (e) => rs.filter((m) => m.idade.estado === e);
    const obrasComIdade = (dados.jogo.idades || []).map((a) => a.obra);
    h += '<div class="cartao"><h3>Romance</h3><p class="sub">Opcional, consensual e nunca explícito. Mesmo ligado, só vale para quem tem 18 anos ou mais (19, se a obra a mostra no colegial) na versão dela. Se não dá para saber de que época ela veio, precisa ser adulta em toda versão; idade desconhecida não libera. A idade avança com os dias do jogo: quem faz 18 passa a poder, e nada do que já viveram se perde. Com amizade 50 ou mais, conversar faz o romance crescer, e cenas especiais aparecem.</p>' +
      (rs.length ? '<p class="apagado" style="margin:0 0 6px">No séquito: ' + [['maior', 'adultas'], ['menor', 'menores ou no colegial'], ['depende-da-versao', 'dependem da versão'], ['desconhecida', 'com idade desconhecida']].map(([e, n]) => porEstado(e).length + ' ' + n).join(' · ') + '.</p>' : '') +
      '<details><summary>Obras com idade registrada</summary><p class="apagado">' + obrasComIdade.map(esc).join(', ') + '. Idade vem de fato da obra, com fonte (dados/idades). As outras obras ficam com idade desconhecida até ganharem dados.</p></details>' +
      '<button class="pequeno" data-acao="romance">' + (ui.jogo.opcoes && ui.jogo.opcoes.romance ? 'Desligar o romance' : 'Ligar o romance') + '</button></div>';
    h += cartaoDoAdministrador();
    h += '<div class="cartao"><h3>Números</h3><p class="sub">' + e.situacoes + ' situações · ' + e.lutas + ' lutas (' + e.vitorias + ' vitórias, ' + e.derrotas + ' derrotas) · ' + e.capturas + ' capturas</p></div>';
    h += '<div class="cartao"><button class="largo" data-acao="sair">Voltar para o início</button><p class="apagado" style="margin-top:8px">A partida fica gravada neste navegador.</p></div>';
    h += '<p class="apagado">Waifu Catalog RPG v' + esc(VERSAO_JOGO) + '. Projeto de fã, sem ligação oficial com o Waifu Catalog. Regras do Main Sourcebook; dados do Waifu Catalog Builder.</p>';
    return h;
  }

  // -------------------------------------------------------------------------
  // Desenhar

  function desenhar() {
    pararDigitacao();
    const p = ui.jogo ? painelDaAventura(ui.jogo, dados) : null;
    aplicarTemaDoMundo(p);
    desenharTopo(p);
    desenharAbas();
    desenharPainel(p);
    desenharFolha();
    let h;
    if (!ui.jogo) h = telaInicio();
    else if (ui.tela === 'sequito') h = telaSequito();
    else if (ui.tela === 'loja') h = telaLoja();
    else if (ui.tela === 'missoes') h = telaMissoes();
    else if (ui.tela === 'diario') h = telaDiario();
    else if (ui.tela === 'enciclopedia') h = '<h1>Enciclopédia</h1><p class="sub">Os mundos por onde o grupo passou: lugares vistos, histórias, facções e gente conhecida.</p>' + telaEnciclopedia();
    else if (ui.tela === 'config') h = telaMais();
    else if (ui.tela === 'mapa') h = telaMapa(p);
    else h = telaAventura(p);
    el.tela.innerHTML = h;
    const log = doc.getElementById('log-da-luta');
    if (log) log.scrollTop = log.scrollHeight;
    if (ui.jogo && ui.tela === 'aventura') comecarDigitacao();
  }

  // Leva para a conversa o que aconteceu (avisos da base e a cena nova), grava e desenha.
  function depoisDaAcao({ topo = true } = {}) {
    if (ui.jogo) {
      if (ui.msgsBase.length) registrarSistema(ui.jogo, ui.msgsBase);
      ui.msgsBase = [];
      acompanharCena(ui.jogo);
    }
    gravar();
    desenhar();
    if (ui.jogo && ui.tela === 'aventura') rolarParaONovo();
    else if (topo) window.scrollTo({ top: 0 });
  }

  // Na Aventura, a tela vai até o começo do que acabou de acontecer (ou o fim da conversa).
  function rolarParaONovo() {
    const novo = el.tela.querySelector('[data-novo]') || el.tela.querySelector('.palco');
    if (novo) novo.scrollIntoView({ block: 'start', behavior: 'auto' });
    window.scrollBy({ top: -70 });
  }

  // -------------------------------------------------------------------------
  // Efeito de digitar: só nas entradas novas, pulável com um toque ou com o botão "Pular".

  function pararDigitacao() {
    if (!digitacao) return;
    clearInterval(digitacao.timer);
    for (const a of digitacao.alvos) {
      a.el.textContent = a.texto;
      a.el.classList.remove('digitando');
    }
    if (digitacao.botao) digitacao.botao.remove();
    digitacao = null;
  }

  function comecarDigitacao() {
    const alvos = [...el.tela.querySelectorAll('[data-digitar]')].map((e) => ({ el: e, texto: e.textContent }));
    const ultimo = estadoDaConversa(ui.jogo).reduce((m, e) => Math.max(m, e.n || 0), 0);
    ui.digitadoAte = Math.max(ui.digitadoAte, ultimo);
    const reduzir = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!alvos.length || !ui.prefs.digitar || reduzir) return;
    for (const a of alvos) a.el.textContent = '';
    const botao = doc.createElement('button');
    botao.className = 'pular pequeno';
    botao.dataset.acao = 'pular';
    botao.textContent = 'Pular ▸▸';
    el.tela.appendChild(botao);
    const passo = VELOCIDADE_DE_DIGITAR[ui.prefs.velocidade] || 2;
    let i = 0;
    let pos = 0;
    alvos[0].el.classList.add('digitando');
    digitacao = {
      alvos,
      botao,
      timer: setInterval(() => {
        const a = alvos[i];
        pos += passo;
        a.el.textContent = a.texto.slice(0, pos);
        if (pos >= a.texto.length) {
          a.el.classList.remove('digitando');
          i += 1;
          pos = 0;
          if (i >= alvos.length) return pararDigitacao();
          alvos[i].el.classList.add('digitando');
        }
      }, 16),
    };
  }

  // -------------------------------------------------------------------------
  // Ações

  function comecarComEstado(estado) {
    ui.jogo = novaPartida(estado, dados, { semente: (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0 });
    ui.leitura = null;
    ui.tela = 'aventura';
    ui.msgsBase = ['A jornada começa. Explore para encontrar situações, pessoas e missões.'];
    depoisDaAcao();
  }

  // Partida aberta (gravada ou por código): a conversa ganha um resumo se estiver vazia (partida de
  // antes da conversa existir) e o que já estava na tela não é digitado de novo.
  function prepararConversa() {
    if (!ui.jogo) return;
    if (!estadoDaConversa(ui.jogo).length) registrarSistema(ui.jogo, cronicaDaPartida(ui.jogo, dados).resumo, 'Retomando a aventura');
    acompanharCena(ui.jogo);
    ui.digitadoAte = estadoDaConversa(ui.jogo).reduce((m, e) => Math.max(m, e.n || 0), 0);
    ui.livre = null;
    ui.feedTodos = false;
  }

  function conversarNaAventura(chave) {
    const r = conversarCom(ui.jogo, dados, chave);
    if (!r.ok) {
      avisar(r.motivo);
      return r;
    }
    registrarNaConversa(ui.jogo, { tipo: 'resultado', titulo: 'Conversa', paragrafos: [r.mensagens[0]], mudancas: r.mensagens.slice(1), vozes: r.falas || [] });
    return r;
  }

  // -------------------------------------------------------------------------
  // Texto livre: lê a frase com o interpretador local (interpretador.js). Se a leitura é clara e a
  // ação não decide nada que não dá para desfazer, faz direto; senão mostra as leituras para escolher.

  function acoesDoCombateParaOTexto() {
    const c = ui.jogo.cena;
    if (!c || c.tipo !== 'combate') return null;
    const ator = atorAtual(c.combate);
    return ator && ator.lado === 'grupo' ? { acoes: acoesDoAtor(c.combate, ator, dados) } : null;
  }

  function lerTextoLivre(bruto) {
    const texto = String(bruto || '').trim();
    if (!texto || !ui.jogo) return;
    const ctx = contextoParaInterpretar(ui.jogo, dados, { combate: acoesDoCombateParaOTexto() });
    const r = interpretarTexto(texto, ctx, dados);
    const validas = r.opcoes.filter((o) => o.acao !== 'ajuda' && !o.indisponivel);
    const a = validas[0];
    // Abrir uma tela não muda nada no jogo, então basta ser a única leitura.
    const minimo = a && a.acao === 'abrir' ? 0.5 : 0.75;
    const clara = a && r.entendido && !r.ambiguo && !a.irreversivel && LIVRE_DIRETO.includes(a.acao) && (a.confianca || 0) >= minimo && (validas.length === 1 || (validas[1].confianca || 0) <= a.confianca - 0.15);
    if (clara) {
      ui.livre = { texto };
      executarOpcaoLivre(a);
      return;
    }
    ui.livre = { texto, opcoes: r.opcoes.filter((o) => o.acao !== 'ajuda').slice(0, 4), entendido: r.entendido && r.opcoes.some((o) => o.acao !== 'ajuda') };
    desenhar();
    const c = doc.getElementById('interpretacao');
    if (c) c.scrollIntoView({ block: 'center' });
  }

  function executarOpcaoLivre(o) {
    const texto = ui.livre ? ui.livre.texto : '';
    ui.livre = null;
    if (!o || o.indisponivel) return desenhar();
    if (o.acao === 'abrir') {
      ui.tela = ABA_DA_TELA_LIVRE[o.params.tela] || 'aventura';
      if (o.params.tela === 'resumo') ui.diarioAba = 'cronica';
      desenhar();
      window.scrollTo({ top: 0 });
      return;
    }
    registrarJogador(ui.jogo, texto, o.rotulo);
    ui.tela = 'aventura';
    try {
      const pr = o.params || {};
      if (o.acao === 'explorar') explorar(ui.jogo, dados);
      else if (o.acao === 'ir') ui.msgsBase = irPara(ui.jogo, dados, pr.lugar);
      else if (o.acao === 'descansar') ui.msgsBase = descansar(ui.jogo, dados);
      else if (o.acao === 'treinar') ui.msgsBase = treinar(ui.jogo, dados);
      else if (o.acao === 'seguirHistoria') seguirHistoria(ui.jogo, dados);
      else if (o.acao === 'conversar') conversarNaAventura(pr.chave);
      else if (o.acao === 'escolha') escolherNaCena(ui.jogo, dados, Number(pr.indice));
      else if (o.acao === 'improvisar') improvisar(ui.jogo, dados, { modelo: pr.modelo, companion: pr.companion });
      else if (o.acao === 'resumo') registrarSistema(ui.jogo, cronicaDaPartida(ui.jogo, dados).resumo, 'A aventura até aqui');
      else if (o.acao === 'ajuda') registrarSistema(ui.jogo, EXEMPLOS_DO_TEXTO_LIVRE, 'O que dá para escrever');
      else if (o.acao === 'combate') {
        const comb = ui.jogo.cena && ui.jogo.cena.combate;
        const ator = comb && atorAtual(comb);
        const a = ator && acoesDoAtor(comb, ator, dados).find((x) => x.id === pr.acao);
        if (!a || !a.pronta) throw new ErroDaPartida('Essa ação não está disponível agora.');
        let alvo = pr.alvo;
        if (alvo == null && a.alvo === 'inimigo') {
          const vivos = comb.combatentes.filter((x) => x.lado === 'inimigos' && !x.fora && !x.capturado && (a.id !== 'capturar' || x.capturavel));
          if (vivos.length === 1) alvo = vivos[0].id;
          else {
            ui.selecao = { acao: a.id, alvo: 'inimigo' };
            return depoisDaAcao({ topo: false });
          }
        }
        if (alvo == null && a.alvo === 'aliado') {
          ui.selecao = { acao: a.id, alvo: 'aliado' };
          return depoisDaAcao({ topo: false });
        }
        ui.selecao = null;
        acaoNoCombate(ui.jogo, dados, { acao: a.id, alvo: alvo != null ? alvo : ator.id });
      }
    } catch (e) {
      erro(e);
    }
    depoisDaAcao();
  }

  function agirNoCombate(acao, alvo) {
    ui.selecao = null;
    acaoNoCombate(ui.jogo, dados, { acao, alvo });
    depoisDaAcao({ topo: false });
  }

  const ACOES = {
    async 'ler-build'() {
      const t = doc.getElementById('build').value;
      try {
        ui.leitura = { ...(await lerBuild(t, dados)), texto: t };
        desenhar();
      } catch (e) {
        erro(e);
      }
    },
    async exemplo(d) {
      const x = (dados.exemplos || []).find((y) => y.id === d.id);
      if (!x) return;
      try {
        ui.leitura = { ...(await lerBuild(x.texto, dados)), texto: x.texto };
        desenhar();
      } catch (e) {
        erro(e);
      }
    },
    'trocar-build'() {
      ui.leitura = null;
      desenhar();
    },
    comecar() {
      comecarComEstado(ui.leitura.estado);
    },
    abrir(d) {
      try {
        ui.jogo = abrirPartidaGuardada(armazem, d.id);
        ui.tela = 'aventura';
        ui.msgsBase = [];
        prepararConversa();
        depoisDaAcao();
      } catch (e) {
        erro(e);
      }
    },
    apagar(d) {
      if (!window.confirm('Apagar esta partida? Não dá para desfazer.')) return;
      apagarPartida(armazem, d.id);
      desenhar();
    },
    async 'abrir-codigo'() {
      const t = doc.getElementById('codigo-partida').value;
      try {
        if (!pareceCodigoDaPartida(t)) throw new ErroDaPartida('Isso não é um código de partida: ele começa com WCRPG1.');
        ui.jogo = await lerCodigoDaPartida(t);
        ui.tela = 'aventura';
        prepararConversa();
        ui.msgsBase = ['Partida aberta a partir do código.'];
        depoisDaAcao();
      } catch (e) {
        erro(e);
      }
    },
    explorar() {
      ui.msgsBase = [];
      explorar(ui.jogo, dados);
      depoisDaAcao();
    },
    seguir() {
      ui.msgsBase = [];
      seguirHistoria(ui.jogo, dados);
      depoisDaAcao();
    },
    ir(d) {
      ui.msgsBase = irPara(ui.jogo, dados, d.id);
      ui.tela = 'aventura';
      depoisDaAcao();
    },
    descansar() {
      ui.msgsBase = descansar(ui.jogo, dados);
      depoisDaAcao();
    },
    escolher(d) {
      escolherNaCena(ui.jogo, dados, Number(d.i));
      depoisDaAcao();
    },
    continuar() {
      const r = continuar(ui.jogo, dados);
      ui.msgsBase = r && r.tipo === 'base' ? r.mensagens : [];
      ui.selecao = null;
      depoisDaAcao();
    },
    agir(d) {
      const comb = ui.jogo.cena.combate;
      const ator = atorAtual(comb);
      const a = acoesDoAtor(comb, ator, dados).find((x) => x.id === d.id);
      if (!a || !a.pronta) return;
      if (a.alvo === 'inimigo') {
        const alvos = comb.combatentes.filter((x) => x.lado === 'inimigos' && !x.fora && !x.capturado && (a.id !== 'capturar' || x.capturavel));
        if (alvos.length === 1) return agirNoCombate(a.id, alvos[0].id);
        ui.selecao = { acao: a.id, alvo: 'inimigo' };
        return desenhar();
      }
      if (a.alvo === 'aliado') {
        ui.selecao = { acao: a.id, alvo: 'aliado' };
        return desenhar();
      }
      agirNoCombate(a.id, ator.id);
    },
    alvo(d) {
      if (!ui.selecao) return;
      agirNoCombate(ui.selecao.acao, d.id);
    },
    'cancelar-alvo'() {
      ui.selecao = null;
      desenhar();
    },
    automatico() {
      ui.selecao = null;
      combateAutomatico(ui.jogo, dados);
      depoisDaAcao();
    },
    viajar(d) {
      const destino = viajarPeloPortal(ui.jogo, dados, Number(d.i));
      ui.msgsBase = destino ? ['O grupo atravessa para ' + destino.mundo + (destino.condicao ? ' (' + destino.condicao + ')' : '') + '.'] : [];
      depoisDaAcao();
    },
    ficar() {
      ficarNoMundo(ui.jogo);
      ui.msgsBase = ['O portal se fecha.'];
      depoisDaAcao();
    },
    'pvp-clube'() {
      try { irAoClube(ui.jogo, dados); ui.tela = 'aventura'; } catch (e) { erro(e); }
      depoisDaAcao();
    },
    'pvp-duelo'(d) {
      try { desafiarContractor(ui.jogo, dados, d.id); ui.tela = 'aventura'; } catch (e) { erro(e); }
      depoisDaAcao();
    },
    'pvp-invadir'() {
      try { invadirMundo(ui.jogo, dados); ui.tela = 'aventura'; } catch (e) { erro(e); }
      depoisDaAcao();
    },
    'pvp-atender'() {
      try { atenderChamado(ui.jogo, dados); ui.tela = 'aventura'; } catch (e) { erro(e); }
      depoisDaAcao();
    },
    'pvp-recusar'() {
      try { recusarChamado(ui.jogo); } catch (e) { erro(e); }
      depoisDaAcao({ topo: false });
    },
    'pedir-ride'() {
      const e = doc.getElementById('ride-modelo');
      const r = pedirRideNoApp(ui.jogo, dados, e ? e.value : '');
      avisar(r.ok ? r.mensagens.join(' ') : r.motivo);
      depoisDaAcao({ topo: false });
    },
    formacao(d) {
      try {
        const f = definirFormacao(ui.jogo, dados, d.id);
        avisar('Formação: ' + f.nome + '.');
      } catch (e) {
        avisar(e.message);
      }
      depoisDaAcao({ topo: false });
    },
    melhoria(d) {
      try {
        const m = comprarMelhoriaDaCasa(ui.jogo, dados, d.id);
        avisar('A casa ganhou: ' + m.nome + '.');
      } catch (e) {
        avisar(e.message);
      }
      depoisDaAcao({ topo: false });
    },
    perfil(d) {
      ui.perfil = d.id;
      desenhar();
      window.scrollTo({ top: 0 });
    },
    'fechar-perfil'() {
      ui.perfil = null;
      desenhar();
    },
    'diario-aba'(d) {
      ui.diarioAba = d.id;
      desenhar();
    },
    'trocar-grupo'(d) {
      if (!trocarNoGrupo(ui.jogo, dados, d.id, d.sai)) avisar('Não deu para trocar agora.');
      depoisDaAcao({ topo: false });
    },
    ativo(d) {
      if (!alternarAtivo(ui.jogo, dados, d.id)) avisar('Não deu: o grupo já tem 4, ou falta confiança para lutar junto.');
      depoisDaAcao({ topo: false });
    },
    vender(d) {
      const m = resumoDaBase(ui.jogo, dados).membros.find((x) => x.chave === d.id);
      if (!m || !window.confirm('Vender ' + m.nome + ' para a Company? Sai do séquito.')) return;
      const r = venderMembro(ui.jogo, dados, d.id);
      avisar(r.ok ? ['Venda feita: ' + m.nome + ' (+' + r.ganho + ' créditos).'].concat(r.reacoes || []).join(' ') : r.motivo);
      depoisDaAcao({ topo: false });
    },
    'abrir-opcao'(d) {
      ui.loja.sel = d.id;
      ui.loja.escolha = '';
      // Sem escolha a fazer, o preço já sai calculado ao abrir.
      ui.loja.simulacao = opcaoPrecisaDeEscolha(d.id) ? null : precoNaLoja(ui.jogo, dados, d.id);
      desenhar();
    },
    'fechar-opcao'() {
      ui.loja.sel = null;
      ui.loja.simulacao = null;
      desenhar();
    },
    'escolher-opcao'(d) {
      ui.loja.escolha = d.valor;
      ui.loja.simulacao = precoNaLoja(ui.jogo, dados, d.id, d.valor);
      desenhar();
    },
    comprar(d) {
      const campo = doc.getElementById('loja-escolha');
      if (campo) ui.loja.escolha = campo.value;
      const escolha = ui.loja.escolha || undefined;
      if (opcaoPrecisaDeEscolha(d.id) && !escolha) {
        avisar('Falta escolher antes de comprar.');
        return;
      }
      // Confere o preço de novo na hora: se não cabe, mostra o motivo em vez de comprar.
      const s = precoNaLoja(ui.jogo, dados, d.id, escolha);
      if (!s.pode) {
        ui.loja.simulacao = s;
        desenhar();
        return;
      }
      const r = comprarNaLoja(ui.jogo, dados, d.id, escolha);
      avisar(r.ok ? 'Comprado por ' + r.custo + ' créditos.' : 'Não deu para comprar.');
      ui.loja.sel = null;
      ui.loja.simulacao = null;
      ui.loja.escolha = '';
      depoisDaAcao({ topo: false });
    },
    'ver-pessoa'(d) {
      const p = buscarPessoas(ui.jogo, dados, ui.loja.pessoas)[Number(d.i)];
      const sim = precoDePessoa(ui.jogo, dados, p);
      ui.loja.pessoaSel = {
        i: Number(d.i), p, sim,
        simYeet: sim.yeet ? null : precoDePessoa(ui.jogo, dados, p, { yeet: true }),
        simUsado: sim.yeet ? null : precoDePessoa(ui.jogo, dados, p, { usado: true }),
        followers: mestresPossiveis(ui.jogo, dados, p).slice(0, 4).map((m) => ({ nome: m.nome, sim: precoDePessoa(ui.jogo, dados, p, { mestre: m.nome }) })),
      };
      desenhar();
    },
    'comprar-pessoa'(d) {
      const s = ui.loja.pessoaSel;
      if (!s) return;
      const r = comprarPessoaDoBanco(ui.jogo, dados, s.p, { yeet: !!d.yeet, usado: !!d.usado, mestre: d.mestre || null });
      if (!r.ok) avisar('Não deu para comprar.');
      else if (r.entrega && r.entrega.lugar) avisar(s.p.nome + ' foi solta por Yeet em ' + r.entrega.nomeDoLugar + ' (a partir do dia ' + r.entrega.chega + ').');
      else if (r.entrega) avisar(s.p.nome + ' chega no dia ' + r.entrega.chega + '.');
      else avisar(s.p.nome + ' chega pela entrega da Company.');
      ui.loja.pessoaSel = null;
      depoisDaAcao({ topo: false });
    },
    'trocar-img'() {
      const n = Number((doc.getElementById('valor-img') || {}).value);
      const r = trocarImgPorCreditos(ui.jogo, dados, n);
      avisar(r.ok ? n + ' IMG viraram ' + r.creditos + ' créditos.' : r.motivo);
      depoisDaAcao({ topo: false });
    },
    emprestimo() {
      const v = Number((doc.getElementById('valor-emprestimo') || {}).value);
      const r = pedirEmprestimo(ui.jogo, dados, v);
      avisar(r.ok ? 'Empréstimo de ' + r.valor + ' créditos.' : r.motivo);
      depoisDaAcao({ topo: false });
    },
    'pagar-emprestimo'() {
      const v = Number((doc.getElementById('valor-emprestimo') || {}).value);
      const r = quitarEmprestimo(ui.jogo, dados, v);
      avisar(r.ok ? 'Pagou ' + r.valor + ' do empréstimo.' : r.motivo);
      depoisDaAcao({ topo: false });
    },
    'devolver-opcao'(d) {
      const o = opcoesDevolviveis(ui.jogo, dados).find((x) => x.indice === Number(d.i));
      if (!o || !window.confirm('Devolver ' + o.nome + ' por ' + o.reembolso + ' créditos?')) return;
      const r = devolverNaLoja(ui.jogo, dados, Number(d.i));
      avisar(r.ok ? o.nome + ' devolvido: +' + r.reembolso + ' créditos.' : r.motivo);
      depoisDaAcao({ topo: false });
    },
    'devolver-pessoa'(d) {
      const dv = devolucaoDePessoa(ui.jogo, dados, d.id);
      if (!dv.pode || !window.confirm('Devolver ' + dv.nome + ' à Company por ' + dv.reembolso + ' créditos? Sai do séquito.')) return;
      const r = devolverMembro(ui.jogo, dados, d.id);
      avisar(r.ok ? dv.nome + ' devolvida: +' + r.reembolso + ' créditos.' : r.motivo);
      depoisDaAcao({ topo: false });
    },
    recomprar(d) {
      const it = resumoDoContrato(ui.jogo, dados).recompras.find((x) => x.id === d.id);
      if (!it || !window.confirm('Recomprar ' + it.nome + ' por ' + it.preco + ' créditos? A cláusula deixa de valer.')) return;
      const r = recomprarIntensity(ui.jogo, dados, d.id);
      avisar(r.ok ? 'Recompra feita: ' + r.nome + '.' : r.motivo);
      depoisDaAcao({ topo: false });
    },
    conviver(d) {
      const r = conviverCom(ui.jogo, dados, d.id, d.conv);
      avisar(r.ok ? r.mensagens.slice(0, 2).join(' ') : r.motivo);
      depoisDaAcao({ topo: false });
    },
    tatuar(d) {
      const sel = doc.getElementById('tat-' + d.id);
      const r = tatuarMembro(ui.jogo, dados, d.id, sel ? sel.value : 'ataque');
      avisar(r.ok ? 'Tatuagem feita: +' + r.percentual + '%.' : r.motivo);
      depoisDaAcao({ topo: false });
    },
    vigiar(d) {
      const r = vigiarConhecido(ui.jogo, dados, d.id);
      avisar(r.ok ? r.mensagens[0] : r.motivo);
      depoisDaAcao({ topo: false });
    },
    chantagear(d) {
      const r = chantagearConhecido(ui.jogo, dados, d.id);
      avisar(r.ok ? r.mensagens.slice(0, 2).join(' ') : r.motivo);
      depoisDaAcao({ topo: false });
    },
    amarrar(d) {
      const r = amarrarConhecido(ui.jogo, dados, d.id);
      avisar(r.ok ? r.mensagens.slice(0, 2).join(' ') : r.motivo);
      depoisDaAcao({ topo: false });
    },
    ritual() {
      const r = prepararORitual(ui.jogo, dados);
      ui.msgsBase = r.ok ? r.mensagens : [r.motivo];
      depoisDaAcao();
    },
    servico(d) {
      const v = (sufixo) => (doc.getElementById('sv-' + d.id + '-' + sufixo) || {}).value;
      const r = usarServicoAqui(ui.jogo, dados, d.id, { alvo: v('alvo'), membro: v('membro'), atributo: v('atributo') });
      if (!r.ok) {
        avisar(r.motivo);
        return;
      }
      ui.msgsBase = r.mensagens;
      depoisDaAcao();
    },
    ponte() {
      usarRainbowBridge(ui.jogo, dados);
      depoisDaAcao();
    },
    treinar() {
      ui.msgsBase = treinar(ui.jogo, dados);
      depoisDaAcao();
    },
    dedicar(d) {
      const r = dedicarAoStronghold(ui.jogo, dados, d.id, !!d.sim);
      avisar(r.ok ? r.mensagens.join(' ') : r.motivo);
      depoisDaAcao({ topo: false });
    },
    comandante(d) {
      const r = comandanteDoStronghold(ui.jogo, dados, d.id);
      avisar(r.ok ? 'Commander nomeada.' : r.motivo);
      depoisDaAcao({ topo: false });
    },
    construir(d) {
      const oque = d.oque || (doc.getElementById('sh-comodo') || {}).value;
      const r = construirNoStronghold(ui.jogo, dados, oque);
      avisar(r.ok ? r.mensagens.join(' ') : r.motivo);
      depoisDaAcao({ topo: false });
    },
    gateway() {
      atravessarGateway(ui.jogo, dados);
      depoisDaAcao();
    },
    'power-swap'(d) {
      const para = Number((doc.getElementById('ps-' + d.id) || {}).value);
      const r = trocarPoder(ui.jogo, dados, d.id, para);
      avisar(r.ok ? r.mensagens[0] : r.motivo);
      depoisDaAcao({ topo: false });
    },
    suporte() {
      ui.msgsBase = ligarParaOSuporte(ui.jogo, dados).mensagens;
      desenhar();
    },
    'meta-shift'() {
      const r = fazerMetaShift(ui.jogo, dados);
      avisar(r.ok ? r.mensagens[0] : r.motivo);
      depoisDaAcao({ topo: false });
    },
    paralelo() {
      abrirParaleloNovo(ui.jogo, dados);
      depoisDaAcao();
    },
    bastion() {
      const r = erguerBastionAqui(ui.jogo, dados);
      avisar(r.ok ? r.mensagens.join(' ') : r.motivo);
      depoisDaAcao({ topo: false });
    },
    tunel(d) {
      const r = abrirTunelDoStronghold(ui.jogo, dados, Number(d.i));
      avisar(r.ok ? r.mensagens.join(' ') : r.motivo);
      depoisDaAcao({ topo: false });
    },
    'atravessar-tunel'(d) {
      avisar(atravessarTunel(ui.jogo, dados, Number(d.i)).join(' '));
      depoisDaAcao();
    },
    conversar(d) {
      const r = conversarNaAventura(d.id);
      if (r.ok) avisar(r.mensagens[0] + ' (a conversa está na Aventura)');
      gravar();
      desenhar();
    },
    painel() {
      ui.folha = false;
      el.app.classList.toggle('painel-aberto');
      desenharFolha();
    },
    folha() {
      el.app.classList.remove('painel-aberto');
      ui.folha = !ui.folha;
      desenharFolha();
    },
    pular() {
      pararDigitacao();
    },
    'feed-mais'() {
      ui.feedTodos = true;
      desenhar();
    },
    'ver-lugar'(d) {
      ui.lugarVisto = d.id;
      desenhar();
      const c = doc.getElementById('lugar-' + d.id);
      if (c) c.scrollIntoView({ block: 'center' });
    },
    'explorar-aqui'() {
      ui.tela = 'aventura';
      ACOES.explorar();
    },
    'livre-fazer'(d) {
      if (!ui.livre || !ui.livre.opcoes) return;
      executarOpcaoLivre(ui.livre.opcoes[Number(d.i)]);
    },
    'livre-cancelar'() {
      ui.livre = null;
      desenhar();
    },
    'adm-ligar'() {
      if (!(ui.jogo.homebrew && ui.jogo.homebrew.desde != null) && !window.confirm('Ligar o modo administrador? Esta partida fica marcada como homebrew para sempre. As outras partidas não mudam.')) return;
      definirAdministrador(ui.jogo, true);
      depoisDaAcao({ topo: false });
    },
    'adm-desligar'() {
      definirAdministrador(ui.jogo, false);
      ui.admBuild = null;
      ui.admAvisos = null;
      depoisDaAcao({ topo: false });
    },
    'adm-ajustar'() {
      const val = (id) => (doc.getElementById(id) || {}).value;
      const r = ajustarComoAdministrador(ui.jogo, dados, { creditos: val('adm-creditos'), img: val('adm-img'), motivo: val('adm-motivo') });
      avisar(r.ok ? 'Lançado. Saldo: ' + r.saldo + ' créditos.' : r.motivo);
      depoisDaAcao({ topo: false });
    },
    'adm-carregar-build'() {
      ui.admBuild = exportarBuild(ui.jogo, dados);
      ui.admAvisos = null;
      desenhar();
    },
    'adm-fechar-build'() {
      ui.admBuild = null;
      desenhar();
    },
    'adm-aplicar-build'() {
      const texto = (doc.getElementById('adm-build') || {}).value;
      if (!window.confirm('Trocar a build desta partida pelo texto editado?')) return;
      const r = trocarBuildComoAdministrador(ui.jogo, dados, texto);
      if (!r.ok) {
        ui.admBuild = texto;
        avisar(r.motivo);
        desenhar();
        return;
      }
      ui.admBuild = null;
      ui.admAvisos = r.avisos;
      avisar('Build aplicada. Saldo: ' + r.saldo + ' créditos.');
      depoisDaAcao({ topo: false });
    },
    'adm-idade'(d) {
      const val = (id) => doc.getElementById(id + d.id);
      const escolha = d.modo === 'versao' ? { era: (val('adm-era-') || {}).value } : { idade: (val('adm-idade-') || {}).value, fonte: (val('adm-fonte-') || {}).value, colegial: !!(val('adm-colegial-') || {}).checked };
      const r = idadeComoAdministrador(ui.jogo, dados, d.id, escolha);
      avisar(r.ok ? 'Idade salva.' : r.motivo);
      depoisDaAcao({ topo: false });
    },
    'adm-idade-apagar'(d) {
      const r = idadeComoAdministrador(ui.jogo, dados, d.id, null);
      avisar(r.ok ? 'Volta ao dado da obra.' : r.motivo);
      depoisDaAcao({ topo: false });
    },
    romance() {
      definirRomance(ui.jogo, !(ui.jogo.opcoes && ui.jogo.opcoes.romance));
      depoisDaAcao({ topo: false });
    },
    ressuscitar(d) {
      const p = resumoDaBase(ui.jogo, dados).morte.rip.ressuscitadores.find((x) => x.nome === d.nome);
      if (!p || !window.confirm('Comprar ' + p.nome + ' para trazer ' + (ui.jogo.build.contractor || 'o contractor') + ' de volta?')) return;
      const r = comprarPessoaDoBanco(ui.jogo, dados, { nome: p.nome, obra: p.obra, tier: p.tier });
      ui.msgsBase = r.ok ? (r.mensagens && r.mensagens.length ? r.mensagens : [p.nome + (r.entrega && r.entrega.lugar ? ' foi solta por Yeet em ' + r.entrega.nomeDoLugar + '.' : ' chega no dia ' + (r.entrega ? r.entrega.chega : ui.jogo.dia) + '.')]) : ['Não deu para comprar.'];
      depoisDaAcao();
    },
    'abrir-portal'() {
      abrirPortalAgora(ui.jogo, dados);
      ui.msgsBase = ['O portal se abre.'];
      depoisDaAcao();
    },
    aceitar(d) {
      const r = aceitarOferta(ui.jogo, d.id);
      avisar(r.ok ? 'Missão aceita.' : r.motivo);
      depoisDaAcao({ topo: false });
    },
    renovar() {
      const r = renovarMissoes(ui.jogo, dados);
      avisar(r.ok ? 'Lista renovada.' : r.motivo);
      depoisDaAcao({ topo: false });
    },
    'recusar-item'(d) {
      const m = ui.jogo.missoes.find((x) => x.id === d.id);
      if (!m || !window.confirm('Trocar ' + m.item.nome + ' por 80% do preço em créditos? ' + (m.item.tipo === 'companion' ? 'A pessoa sai do séquito.' : 'A opção sai da build.'))) return;
      const r = recusarItemDaMissao(ui.jogo, dados, d.id);
      avisar(r.ok ? 'Trocado por créditos.' : r.motivo);
      depoisDaAcao({ topo: false });
    },
    desistir(d) {
      if (!window.confirm('Desistir desta missão? Ela conta como falha.')) return;
      desistirDaMissao(ui.jogo, d.id);
      depoisDaAcao({ topo: false });
    },
    exportar() {
      ui.exportado = exportarBuild(ui.jogo, dados);
      desenhar();
    },
    async 'gerar-codigo'() {
      ui.codigo = await codigoDaPartida(ui.jogo);
      desenhar();
    },
    async copiar(d) {
      const t = doc.getElementById(d.alvo);
      if (!t) return;
      try {
        await navigator.clipboard.writeText(t.value);
        avisar('Copiado.');
      } catch (e) {
        t.select();
        avisar('Selecionado: copie com o menu do aparelho.');
      }
    },
    sair() {
      gravar();
      ui.jogo = null;
      ui.tela = 'inicio';
      ui.exportado = '';
      ui.codigo = '';
      desenhar();
    },
  };

  function irParaAba(aba) {
    ui.tela = aba;
    ui.perfil = null;
    ui.exportado = '';
    ui.codigo = '';
    ui.folha = false;
    ui.lugarVisto = null;
    el.app.classList.remove('painel-aberto');
    desenhar();
    if (aba === 'aventura') rolarParaONovo();
    else window.scrollTo({ top: 0 });
  }

  // Um só ouvinte para a página toda: botões com data-acao (tela, topo, painel, folha) e abas (data-aba).
  el.app.addEventListener('click', async (ev) => {
    if (digitacao && ev.target.closest('.feed')) {
      pararDigitacao();
      return;
    }
    if (ev.target === el.veu) {
      ui.folha = false;
      el.app.classList.remove('painel-aberto');
      desenharFolha();
      return;
    }
    const b = ev.target.closest('[data-acao]');
    if (b && !b.disabled) {
      const f = ACOES[b.dataset.acao];
      if (!f) return;
      try {
        await f({ ...b.dataset });
      } catch (e) {
        erro(e);
        desenhar();
      }
      return;
    }
    const a = ev.target.closest('[data-aba]');
    if (a) irParaAba(a.dataset.aba);
  });

  el.app.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && (ui.folha || el.app.classList.contains('painel-aberto'))) {
      ui.folha = false;
      el.app.classList.remove('painel-aberto');
      desenharFolha();
      return;
    }
    const g = ev.target.closest && ev.target.closest('[role="button"][data-acao]');
    if (g && (ev.key === 'Enter' || ev.key === ' ')) {
      ev.preventDefault();
      g.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    }
  });

  el.tela.addEventListener('submit', (ev) => {
    if (ev.target.id !== 'livre') return;
    ev.preventDefault();
    const campo = doc.getElementById('livre-texto');
    try {
      lerTextoLivre(campo ? campo.value : '');
    } catch (e) {
      erro(e);
    }
  });

  el.tela.addEventListener('change', (ev) => {
    const pref = ev.target.dataset && ev.target.dataset.pref;
    if (pref) {
      ui.prefs[pref] = ev.target.type === 'checkbox' ? ev.target.checked : ev.target.value;
      gravarPreferencias();
      avisar('Ajuste guardado.');
      return;
    }
    if (ev.target.id === 'loja-escolha' && ev.target.tagName === 'SELECT') {
      ui.loja.escolha = ev.target.value;
      ui.loja.simulacao = ev.target.value ? precoNaLoja(ui.jogo, dados, ev.target.dataset.id, ev.target.value) : null;
      desenhar();
      return;
    }
    if (ev.target.id === 'loja-cat') {
      ui.loja.cat = ev.target.value;
      ui.loja.sel = null;
      ui.loja.simulacao = null;
      ui.loja.pessoaSel = null;
      desenhar();
    }
  });

  let buscaTimer = null;
  el.tela.addEventListener('input', (ev) => {
    if (ev.target.id !== 'loja-busca') return;
    const v = ev.target.value;
    clearTimeout(buscaTimer);
    buscaTimer = setTimeout(() => {
      if (ui.loja.cat === 'pessoas') {
        ui.loja.pessoas = v;
        ui.loja.pessoaSel = null;
      } else ui.loja.busca = v;
      desenhar();
      const campo = doc.getElementById('loja-busca');
      if (campo) {
        campo.focus();
        campo.setSelectionRange(campo.value.length, campo.value.length);
      }
    }, 250);
  });

  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(medirTopo).observe(el.topo);

  // Abre direto a última partida, se houver.
  const ultima = ultimaPartida(armazem);
  if (ultima) {
    try {
      ui.jogo = abrirPartidaGuardada(armazem, ultima);
      ui.tela = 'aventura';
      prepararConversa();
    } catch (e) {
      ui.jogo = null;
    }
  }
  desenhar();
  return ui;
}
