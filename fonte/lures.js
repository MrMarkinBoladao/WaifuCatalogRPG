// Lures em jogo: cada uma tem o seu gatilho (lures-e-outros-controles.md da referência; como o
// RPG as aplica, em docs/design.md#lures). Puro: sem DOM.
//   convívio: comer junto (Faerie Feast), cuidar (Bad Medicine), ensinar (Don't Stand So Close to
//   Me) — ações com um conhecido do mundo atual, uma de cada por dia.
//   primeiro encontro: Love Spot.  derrota: Zenryoku Zenkai e Tsundere Service (grupo.js).
//   testes sociais: Alluring Whisper e Potpourri (efeito `teste`).
import { nomeDoContractor } from './nome.js';
import { mundoEhDaObra, localAtual, acharNoBanco } from './leitura.js';
import { efeitosDoGrupo, darExperiencia } from './grupo.js';
import { estaNaBuild } from './escrita.js';
import { aplicarEfeito, contextoDoJogo } from './situacoes.js';
import { alvoDoRegistro } from './inimigos.js';

export const CONVIVIOS = {
  comer: { nome: 'Cozinhar para', lure: 'Faerie Feast', texto: '{contractor} cozinha, e {alvo} prova e pede mais.' },
  cuidar: { nome: 'Cuidar de', lure: 'Bad Medicine', texto: '{contractor} cuida de um machucado de {alvo}, com toda a atenção.' },
  ensinar: { nome: 'Ensinar', lure: 'Don’t Stand So Close to Me', texto: '{contractor} passa a tarde ensinando {alvo}, e aprende alguma coisa também.' },
};

// O que a build libera: { comer: afinidade, cuidar: afinidade, ensinar: afinidade }.
export function conviviosDaBuild(jogo, dados) {
  return efeitosDoGrupo(jogo, dados).convivio;
}

export function conviver(jogo, dados, chave, acao) {
  const def = CONVIVIOS[acao];
  const valor = conviviosDaBuild(jogo, dados)[acao];
  if (!def || !valor) return { ok: false, motivo: 'Isso pede ' + (def ? def.lure : 'uma Lure') + '.' };
  const x = jogo.relacoes[chave];
  if (!x || x.capturada || estaNaBuild(jogo, x.nome, x.obra)) return { ok: false, motivo: 'Só com quem o grupo conhece e ainda não é do séquito.' };
  if (!mundoEhDaObra(dados, localAtual(jogo.build).mundo, x.obra)) return { ok: false, motivo: x.nome + ' não vive neste mundo.' };
  jogo.convivio = jogo.convivio || {};
  const marca = chave + '|' + acao;
  if (jogo.convivio[marca] === jogo.dia) return { ok: false, motivo: 'Já fizeram isso hoje.' };
  jogo.convivio[marca] = jogo.dia;
  const b = acharNoBanco(dados, x.nome, x.obra);
  const pessoa = b ? alvoDoRegistro(b) : { nome: x.nome, obra: x.obra, tier: x.tier, capturavel: true, chave };
  const ctx = { ...contextoDoJogo(jogo, dados, pessoa), alvo: pessoa };
  const cena = { titulo: def.nome, mudancas: [] };
  aplicarEfeito(ctx, { afinidade: { valor, nome: x.nome, obra: x.obra } }, cena);
  const msgs = [def.texto.replace('{contractor}', nomeDoContractor(jogo, 'O contractor')).replace('{alvo}', x.nome)].concat(cena.mudancas);
  // Quem ensina também aprende.
  if (acao === 'ensinar') msgs.push('+5 de experiência para ' + nomeDoContractor(jogo, 'o contractor') + '.', ...darExperiencia(jogo, ['contractor'], 5, { contractor: nomeDoContractor(jogo, 'Contractor') }));
  return { ok: true, mensagens: msgs, nome: x.nome };
}
