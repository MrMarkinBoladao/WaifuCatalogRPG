// Modo administrador: ferramentas do jogador para ajustar a própria partida do jeito que quiser.
// Puro: sem DOM. Como funciona: docs/design.md#modo-administrador.
//
// Tudo fica dentro da partida (jogo.homebrew, nome antigo do campo, mantido para os saves),
// então vale só para ela: as outras partidas gravadas no navegador não veem nada. A build
// continua a fonte da verdade: editar a build passa pelo importador do Builder, e créditos e IMG
// viram linhas de ajuste comuns. Ligar e desligar não marca a partida: desligar só esconde as
// ferramentas, e tudo o que foi mudado fica. Anotar as mudanças no diário é opcional (notas).
import { importarEConferir } from '../vendor/builder/fonte/texto.js';
import { resultadoDaBuild } from './leitura.js';
import { PREFIXO_AJUSTE } from './escrita.js';
import { fichaDeIdade, estadoDaIdade, idadesDaObra } from './idades.js';

export function estadoDoAdministrador(jogo) {
  if (!jogo.homebrew) jogo.homebrew = { ativo: false, usos: 0, idades: {}, notas: true };
  if (!jogo.homebrew.idades) jogo.homebrew.idades = {};
  if (jogo.homebrew.notas == null) jogo.homebrew.notas = true;
  return jogo.homebrew;
}

// Ligar mostra as ferramentas; desligar esconde. Nada do que foi mudado se perde.
export function ligarAdministrador(jogo, ligado) {
  const h = estadoDoAdministrador(jogo);
  h.ativo = !!ligado;
  return h.ativo;
}

// Anotar ou não no diário o que o administrador muda.
export function anotarMudancasDoAdministrador(jogo, ligado) {
  const h = estadoDoAdministrador(jogo);
  h.notas = !!ligado;
  return h.notas;
}

function exigirAtivo(jogo) {
  const h = estadoDoAdministrador(jogo);
  if (!h.ativo) return 'Ligue o modo administrador primeiro (Mais → Administrador).';
  return null;
}

function contarUso(jogo) {
  estadoDoAdministrador(jogo).usos++;
}

// Créditos e IMG por conta do jogador: uma linha de ajuste do Builder com o motivo dado.
export function ajusteDeAdministrador(jogo, dados, { creditos = 0, img = 0, motivo = '' } = {}) {
  const erro = exigirAtivo(jogo);
  if (erro) return { ok: false, motivo: erro };
  const c = Math.trunc(Number(creditos) || 0);
  const i = Math.trunc(Number(img) || 0);
  if (!c && !i) return { ok: false, motivo: 'Diga quantos créditos ou IMG mudar.' };
  const m = String(motivo || '').replace(/[|\r\n]+/g, ' ').trim() || 'ajuste do jogador';
  const linha = { descricao: PREFIXO_AJUSTE + m, valor: c };
  if (i) linha.img = i;
  (jogo.build.ajustes = jogo.build.ajustes || []).push(linha);
  contarUso(jogo);
  const r = resultadoDaBuild(jogo, dados);
  return { ok: true, creditos: c, img: i, saldo: r.conferencia.saldoFinal, descricao: m };
}

// Trocar a build da partida por um texto do Builder editado (opções, Intensity, companions,
// mundos, missões, ajustes...). O importador do Builder lê e recalcula; o estado do jogo
// (relações, dia, diário, missões do RPG) fica. Devolve { ok, avisos, erros }.
export function aplicarBuildEditada(jogo, dados, texto) {
  const erro = exigirAtivo(jogo);
  if (erro) return { ok: false, motivo: erro };
  const t = String(texto || '').trim();
  if (!t.replace(/^﻿/, '').startsWith('WAIFU CATALOG BUILD')) return { ok: false, motivo: 'Cole o texto completo do Builder (começa com "WAIFU CATALOG BUILD").' };
  let lido;
  try {
    lido = importarEConferir(t, dados);
  } catch (e) {
    return { ok: false, motivo: 'O Builder não conseguiu ler esse texto: ' + (e && e.message ? e.message : e) };
  }
  const estado = lido.estado;
  estado.chargenEncerrado = true;
  for (const k of ['compras', 'companions', 'missoes', 'emprestimos', 'ajustes', 'mundosVisitados', 'intensity']) if (!Array.isArray(estado[k])) estado[k] = [];
  if (!estado.tagsPessoas) estado.tagsPessoas = jogo.build.tagsPessoas || {};
  delete estado.desconhecidas;
  jogo.build = estado;
  contarUso(jogo);
  const r = resultadoDaBuild(jogo, dados);
  const avisos = (r.avisos || []).concat(lido.avisos || []);
  return { ok: true, avisos: avisos.map((a) => (typeof a === 'string' ? a : (a.etiqueta ? a.etiqueta + ': ' : '') + a.texto)), saldo: r.conferencia.saldoFinal };
}

// -------------------------------------------------------------------------
// Idade manual (idades.js lê jogo.homebrew.idades). O limite é de propósito e não se desliga:
//   - quem a obra registra (dados/idades) não ganha idade manual: nem menor, nem colegial,
//     nem corpo de criança vira adulta por aqui;
//   - quem "depende da versão" pode ganhar a versão (a época) escolhida, e a idade sai do dado
//     com fonte daquela época;
//   - quem não tem registro pode ganhar uma idade, com a fonte que o jogador conferiu.

// O que dá para fazer com a idade de uma companion: 'versao' (lista de épocas), 'idade' ou nada.
export function idadeManualPermitida(jogo, dados, membro) {
  if (!membro || membro.ehContractor) return { pode: null, motivo: 'O contractor não entra nesta conta.' };
  const { arquivo, pessoa } = fichaDeIdade(dados, membro.nome, membro.obra);
  const manual = estadoDoAdministrador(jogo).idades[membro.chave];
  if (pessoa) {
    const e = estadoDaIdade(jogo, dados, membro, { semManual: true });
    if (e.estado === 'depende-da-versao' || (manual && manual.era)) {
      const eras = (arquivo.eras || []).map((x) => ({ id: x.id, nome: x.nome }));
      return { pode: 'versao', eras, motivo: 'A idade vem do dado com fonte da época que você escolher.' };
    }
    return { pode: null, motivo: 'A obra registra a idade dela (com fonte): não muda à mão.' };
  }
  return { pode: 'idade', motivo: arquivo ? 'A obra tem dados, mas não dela.' : 'A obra ainda não tem dados de idade.' };
}

// { era } para escolher a versão; { idade, fonte, colegial } para quem não tem registro.
export function definirIdadeManual(jogo, dados, membro, escolha) {
  const erro = exigirAtivo(jogo);
  if (erro) return { ok: false, motivo: erro };
  const p = idadeManualPermitida(jogo, dados, membro);
  if (!p.pode) return { ok: false, motivo: p.motivo };
  const h = estadoDoAdministrador(jogo);
  if (p.pode === 'versao') {
    const era = (idadesDaObra(dados, membro.obra).eras || []).find((x) => x.id === (escolha && escolha.era));
    if (!era) return { ok: false, motivo: 'Escolha uma das épocas da obra.' };
    h.idades[membro.chave] = { era: era.id, dia: jogo.dia || 1 };
  } else {
    const idade = Math.trunc(Number(escolha && escolha.idade));
    const fonte = String((escolha && escolha.fonte) || '').trim();
    if (!(idade >= 0 && idade <= 100000)) return { ok: false, motivo: 'Diga a idade em anos.' };
    if (!fonte) return { ok: false, motivo: 'Diga a fonte da idade (onde a obra diz).' };
    h.idades[membro.chave] = { idade, fonte, colegial: !!(escolha && escolha.colegial), dia: jogo.dia || 1 };
  }
  contarUso(jogo);
  return { ok: true, estado: estadoDaIdade(jogo, dados, membro) };
}

export function apagarIdadeManual(jogo, membro) {
  const erro = exigirAtivo(jogo);
  if (erro) return { ok: false, motivo: erro };
  delete estadoDoAdministrador(jogo).idades[membro.chave];
  return { ok: true };
}

export function resumoDoAdministrador(jogo) {
  const h = estadoDoAdministrador(jogo);
  return { ativo: h.ativo, notas: h.notas, usos: h.usos, idades: Object.keys(h.idades).length };
}

// Partidas gravadas antes da 0.53.0 marcavam o uso do modo ("homebrew" no topo, no diário e nas
// linhas de ajuste). Ao abrir, a marca sai e o resto fica: créditos, IMG, build e idades seguem
// iguais, só o texto muda. Roda a cada abertura e não faz nada numa partida já limpa.
const MARCA_ANTIGA_DO_AJUSTE = 'Homebrew: ';
const NOTA_ANTIGA_AO_LIGAR = 'Modo administrador ligado: esta partida passa a ser homebrew.';

export function limparMarcasAntigasDoAdministrador(jogo) {
  if (jogo.homebrew) delete jogo.homebrew.desde;
  for (const a of (jogo.build && jogo.build.ajustes) || []) {
    if (typeof a.descricao === 'string' && a.descricao.startsWith(PREFIXO_AJUSTE + MARCA_ANTIGA_DO_AJUSTE)) a.descricao = PREFIXO_AJUSTE + a.descricao.slice((PREFIXO_AJUSTE + MARCA_ANTIGA_DO_AJUSTE).length);
  }
  if (!Array.isArray(jogo.diario)) return jogo;
  jogo.diario = jogo.diario.filter((d) => (d && d.texto) !== NOTA_ANTIGA_AO_LIGAR);
  for (const d of jogo.diario) {
    if (!d || typeof d.texto !== 'string' || !d.texto.startsWith(MARCA_ANTIGA_DO_AJUSTE)) continue;
    const resto = d.texto.slice(MARCA_ANTIGA_DO_AJUSTE.length);
    d.texto = /^[+-]/.test(resto) ? 'Ajuste: ' + resto : resto.charAt(0).toUpperCase() + resto.slice(1);
  }
  return jogo;
}
