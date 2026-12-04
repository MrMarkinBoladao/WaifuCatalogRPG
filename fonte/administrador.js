// Modo administrador (homebrew): ferramentas do jogador para personalizar uma partida, fora das
// regras do catálogo. Puro: sem DOM. Como funciona: docs/design.md#modo-administrador.
//
// Tudo fica dentro da partida (jogo.homebrew), então vale só para ela: as outras partidas
// gravadas no navegador não veem nada. A build continua a fonte da verdade: editar a build passa
// pelo importador do Builder, e créditos e IMG viram linhas de ajuste marcadas "Homebrew".
// Uma partida que usou o modo fica marcada como homebrew para sempre (o diário registra cada uso).
import { importarEConferir } from '../vendor/builder/fonte/texto.js';
import { resultadoDaBuild } from './leitura.js';
import { PREFIXO_AJUSTE } from './escrita.js';
import { fichaDeIdade, estadoDaIdade, idadesDaObra } from './idades.js';

export const PREFIXO_HOMEBREW = 'Homebrew: ';

export function estadoDoAdministrador(jogo) {
  if (!jogo.homebrew) jogo.homebrew = { ativo: false, desde: null, usos: 0, idades: {} };
  if (!jogo.homebrew.idades) jogo.homebrew.idades = {};
  return jogo.homebrew;
}

// Ligar abre as ferramentas; a primeira vez marca a partida como homebrew (para sempre).
export function ligarAdministrador(jogo, ligado) {
  const h = estadoDoAdministrador(jogo);
  h.ativo = !!ligado;
  if (h.ativo && h.desde == null) h.desde = jogo.dia || 1;
  return h.ativo;
}

function exigirAtivo(jogo) {
  const h = estadoDoAdministrador(jogo);
  if (!h.ativo) return 'Ligue o modo administrador primeiro (Mais → Administrador).';
  return null;
}

function contarUso(jogo) {
  estadoDoAdministrador(jogo).usos++;
}

// Créditos e IMG por conta do jogador: uma linha de ajuste do Builder, marcada Homebrew.
export function ajusteDeAdministrador(jogo, dados, { creditos = 0, img = 0, motivo = '' } = {}) {
  const erro = exigirAtivo(jogo);
  if (erro) return { ok: false, motivo: erro };
  const c = Math.trunc(Number(creditos) || 0);
  const i = Math.trunc(Number(img) || 0);
  if (!c && !i) return { ok: false, motivo: 'Diga quantos créditos ou IMG mudar.' };
  const m = String(motivo || '').replace(/[|\r\n]+/g, ' ').trim() || 'ajuste do jogador';
  const linha = { descricao: PREFIXO_AJUSTE + PREFIXO_HOMEBREW + m, valor: c };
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
  return { ativo: h.ativo, homebrew: h.desde != null, desde: h.desde, usos: h.usos, idades: Object.keys(h.idades).length };
}
