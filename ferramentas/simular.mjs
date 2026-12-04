// Simulador: joga partidas inteiras sozinho, escolhendo ao acaso, para achar erros e becos sem
// saída no conteúdo. Não substitui jogar de verdade, mas pega o que quebra.
//
// Uso: node ferramentas/simular.mjs [--build testes/builds/alvin.txt] [--partidas 5] [--acoes 200] [--semente 1] [--verbose]
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { carregarTudo, raiz } from './dados.mjs';
import {
  lerBuild, novaPartida, explorar, escolherNaCena, continuar, acaoNoCombate, combateAutomatico, descansar,
  ofertasDeMissao, aceitarOferta, viajarPeloPortal, ficarNoMundo, exportarBuild, resumoDaBase,
  resumoDaHistoria, seguirHistoria, irPara, precoDePessoa, comprarPessoaDoBanco, treinar,
} from '../fonte/jogo.js';
import { escolhasDaCena, contextoDoJogo } from '../fonte/situacoes.js';
import { acoesDoAtor, atorAtual } from '../fonte/combate.js';
import { novaSorte, sortearDaLista, sortear } from '../fonte/sorte.js';
import { lerPartida } from '../fonte/jogo.js';
import { ressuscitadores } from '../fonte/morte.js';
import { efeitosDoGrupo } from '../fonte/grupo.js';

function arg(nome, padrao) {
  const i = process.argv.indexOf('--' + nome);
  if (i < 0) return padrao;
  const v = process.argv[i + 1];
  return v === undefined || v.startsWith('--') ? true : v;
}

// Joga uma partida. Devolve { jogo, erros, contagem }.
// dias: em vez de um número de ações, joga até passar desse dia; aoMudarDeDia(jogo) é chamado a
// cada dia novo (para medir a economia, ferramentas/economia.mjs).
export async function simularPartida(textoDaBuild, dados, { semente = 1, acoes = 200, verbose = false, dias = 0, aoMudarDeDia = null } = {}) {
  const { estado } = await lerBuild(textoDaBuild, dados);
  const jogo = novaPartida(estado, dados, { semente, agora: new Date('2026-12-01T12:00:00Z') });
  const escolhaSorte = novaSorte(semente * 7919 + 1);
  const contagem = { situacoes: {}, combates: 0, capturas: 0, viagens: 0, missoes: 0, capitulos: 0, mortes: 0, rips: 0 };
  const erros = [];
  const log = (t) => verbose && console.log(t);
  let diaVisto = jogo.dia;
  for (let passo = 0; dias ? jogo.dia <= dias && passo < 40000 : passo < acoes; passo++) {
    if (aoMudarDeDia && jogo.dia !== diaVisto) {
      diaVisto = jogo.dia;
      aoMudarDeDia(jogo);
    }
    try {
      const cena = jogo.cena;
      if (jogo.encerrada && !cena) {
        log('Contrato encerrado: ' + jogo.encerrada.motivo);
        break;
      }
      if (jogo.rip && !cena) {
        // R.I.P.: compra alguém que ressuscita, se der; senão, espera.
        contagem.rips++;
        const quem = ressuscitadores(dados).filter((p) => p.tier != null).map((p) => ({ ...p, preco: precoDePessoa(jogo, dados, { nome: p.nome, obra: p.obra, tier: p.tier }) })).filter((p) => p.preco.pode).sort((x, y) => x.preco.custo - y.preco.custo)[0];
        if (quem) comprarPessoaDoBanco(jogo, dados, { nome: quem.nome, obra: quem.obra, tier: quem.tier });
        else descansar(jogo, dados);
        log('  R.I.P.: ' + (quem ? 'compra ' + quem.nome : 'espera'));
        continue;
      }
      if (!cena) {
        // Na base: às vezes aceita missão, descansa ou viaja; quase sempre explora.
        const ativasAqui = jogo.missoes.filter((m) => m.situacao === 'andamento' && m.local === resumoDaBase(jogo, dados).local.mundo);
        if (jogo.portal.aberto) {
          // Quem tem missão em andamento aqui não vai embora no meio dela.
          if (!ativasAqui.length && sortear(escolhaSorte) < 0.5) {
            const d = viajarPeloPortal(jogo, dados, 0);
            contagem.viagens++;
            log('  viagem para ' + d.mundo);
          } else ficarNoMundo(jogo);
          continue;
        }
        // Aceita missões que dá para cumprir (captura só com meio de captura).
        const temCaptura = efeitosDoGrupo(jogo, dados).captura.length > 0;
        const ofertas = ofertasDeMissao(jogo, dados).filter((o) => temCaptura || !o.objetivos.some((x) => x.tipo === 'capturar'));
        if (ofertas.length && jogo.missoes.filter((m) => m.situacao === 'andamento').length < 2 && sortear(escolhaSorte) < 0.25) {
          const r = aceitarOferta(jogo, ofertas[0].id);
          if (r.ok) contagem.missoes++;
          continue;
        }
        // Missão que pede treino: treina de vez em quando.
        if (ativasAqui.some((m) => m.objetivos.some((o) => o.tipo === 'treinar' && o.progresso < (o.quantidade || 1))) && sortear(escolhaSorte) < 0.3) {
          treinar(jogo, dados);
          continue;
        }
        const base = resumoDaBase(jogo, dados);
        const ferido = base.membros.some((m) => m.ativo && m.pv < m.atributos.pvMax * 0.35);
        if (ferido && sortear(escolhaSorte) < 0.7) {
          descansar(jogo, dados);
          continue;
        }
        // Metade das vezes, segue a história (indo até o lugar do capítulo, se precisar).
        const h = resumoDaHistoria(jogo, dados);
        if (h && !h.concluida && sortear(escolhaSorte) < 0.5) {
          if (h.podeSeguir) {
            const c = seguirHistoria(jogo, dados);
            contagem.capitulos++;
            if (c.id) contagem.situacoes[c.id] = (contagem.situacoes[c.id] || 0) + 1;
            log('Dia ' + jogo.dia + ' — capítulo ' + h.numero + ': ' + c.titulo);
            continue;
          }
          if (!h.aqui && h.lugares.length) {
            irPara(jogo, dados, sortearDaLista(escolhaSorte, h.lugares).id);
            continue;
          }
        }
        // Às vezes, muda de lugar.
        if (sortear(escolhaSorte) < 0.2 && base.lugares.length > 1) {
          irPara(jogo, dados, sortearDaLista(escolhaSorte, base.lugares.filter((l) => l.id !== base.lugar.id)).id);
          continue;
        }
        const c = explorar(jogo, dados);
        if (c.id) contagem.situacoes[c.id] = (contagem.situacoes[c.id] || 0) + 1;
        log('Dia ' + jogo.dia + ' — ' + c.titulo);
        continue;
      }
      if (cena.tipo === 'combate') {
        contagem.combates++;
        // Como um jogador: tenta capturar quem já está fraco, quando pode.
        const atorC = atorAtual(cena.combate);
        const podeCapturar = atorC && acoesDoAtor(cena.combate, atorC, dados).some((a) => a.id === 'capturar');
        const fraco = cena.combate.combatentes.find((x) => x.lado === 'inimigos' && !x.fora && !x.capturado && x.capturavel && x.pv < x.pvMax * 0.5);
        if (podeCapturar && fraco && sortear(escolhaSorte) < 0.7) {
          acaoNoCombate(jogo, dados, { acao: 'capturar', alvo: fraco.id });
        } else if (sortear(escolhaSorte) < 0.5) {
          combateAutomatico(jogo, dados);
        } else {
          const ator = atorAtual(cena.combate);
          const acoes = acoesDoAtor(cena.combate, ator, dados).filter((a) => a.pronta && a.id !== 'fugir');
          const a = sortearDaLista(escolhaSorte, acoes);
          const inimigos = cena.combate.combatentes.filter((x) => x.lado === 'inimigos' && !x.fora && !x.capturado);
          acaoNoCombate(jogo, dados, { acao: a.id, alvo: inimigos.length ? sortearDaLista(escolhaSorte, inimigos).id : null });
        }
        if (jogo.cena && jogo.cena.tipo !== 'combate') log('  luta: ' + jogo.cena.fimDoCombate);
        continue;
      }
      if (cena.fase === 'escolha') {
        const es = escolhasDaCena(contextoDoJogo(jogo, dados));
        if (!es.length) throw new Error('Situação sem escolha disponível: ' + cena.id);
        const e = sortearDaLista(escolhaSorte, es);
        const antes = jogo.estatisticas.capturas;
        escolherNaCena(jogo, dados, e.indice);
        contagem.capturas += jogo.estatisticas.capturas - antes;
        log('  → ' + e.texto + (jogo.cena.mudancas && jogo.cena.mudancas.length ? ' [' + jogo.cena.mudancas.join(' ') + ']' : ''));
        continue;
      }
      const antes = jogo.estatisticas.capturas;
      continuar(jogo, dados);
      contagem.capturas += jogo.estatisticas.capturas - antes;
    } catch (e) {
      erros.push({ passo, cena: jogo.cena && jogo.cena.id, erro: e.stack || String(e) });
      jogo.cena = null;
    }
  }
  // A partida tem de sobreviver a gravar e reabrir, e a build tem de exportar.
  try {
    lerPartida(JSON.stringify(jogo));
    exportarBuild(jogo, dados);
  } catch (e) {
    erros.push({ passo: 'fim', erro: e.stack || String(e) });
  }
  return { jogo, erros, contagem };
}

function historiaTexto(jogo, dados) {
  const partes = [];
  // Mundo, arco atual (e quantos arcos já acabaram antes dele) e onde o arco está.
  for (const [mundo, c] of Object.entries(jogo.campanhas || {})) {
    const antes = (c.concluidas || []).length;
    partes.push(mundo.split('|')[0] + ' ' + c.id + (antes ? ' (+' + antes + ')' : '') + ' ' + (c.concluida ? 'fim' : 'cap. ' + (c.capitulo + 1)));
  }
  return partes.length ? partes.join(', ') : '—';
}

if (process.argv[1] && process.argv[1].endsWith('simular.mjs')) {
  const dados = carregarTudo();
  const builds = arg('build', null) ? [arg('build')] : readdirSync(join(raiz, 'testes', 'builds')).filter((f) => f.endsWith('.txt')).map((f) => join('testes', 'builds', f));
  const partidas = Number(arg('partidas', 3));
  const acoes = Number(arg('acoes', 200));
  const semente0 = Number(arg('semente', 1));
  const verbose = !!arg('verbose', false);
  let totalErros = 0;
  const vistas = {};
  for (const b of builds) {
    const texto = readFileSync(join(raiz, b), 'utf8');
    for (let k = 0; k < partidas; k++) {
      const { jogo, erros, contagem } = await simularPartida(texto, dados, { semente: semente0 + k, acoes, verbose });
      totalErros += erros.length;
      for (const [id, n] of Object.entries(contagem.situacoes)) vistas[id] = (vistas[id] || 0) + n;
      const r = resumoDaBase(jogo, dados);
      console.log(
        b + ' #' + (k + 1) + ': dia ' + jogo.dia + ', ' + r.local.mundo + ', créditos ' + r.creditos + ', séquito ' + r.membros.length +
        ', lutas ' + jogo.estatisticas.lutas + ' (' + jogo.estatisticas.vitorias + ' vitórias), capturas ' + jogo.estatisticas.capturas +
        ', missões ' + jogo.missoes.filter((m) => m.situacao === 'concluida').length + '/' + jogo.missoes.length + ', viagens ' + contagem.viagens +
        ', história ' + historiaTexto(jogo, dados) +
        (contagem.rips ? ', R.I.P. ' + (jogo.encerrada ? '(contrato encerrado)' : '(voltou)') : '') +
        ((jogo.build.companions || []).some((c) => c.estado === 'morta') ? ', mortes ' + jogo.build.companions.filter((c) => c.estado === 'morta').length : '') +
        (erros.length ? ', ERROS ' + erros.length : '')
      );
      for (const e of erros.slice(0, 3)) console.log('  ERRO no passo ' + e.passo + ' (' + e.cena + '): ' + e.erro.split('\n').slice(0, 3).join(' | '));
    }
  }
  const nunca = dados.jogo.situacoes.map((s) => s.id).filter((id) => !vistas[id]);
  console.log('\nSituações vistas: ' + Object.keys(vistas).length + ' de ' + dados.jogo.situacoes.length + '.');
  if (nunca.length) console.log('Nunca apareceram (podem depender de build, obra ou flag): ' + nunca.join(', '));
  process.exit(totalErros ? 1 : 0);
}
