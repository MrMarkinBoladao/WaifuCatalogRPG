// Ajuda comum dos testes: dados carregados uma vez e as builds de exemplo.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { carregarTudo, raiz } from '../ferramentas/dados.mjs';
import { lerBuild, novaPartida } from '../fonte/jogo.js';
import { flagsDoMundo } from '../fonte/mundo.js';
import { localAtual } from '../fonte/leitura.js';

export const dados = carregarTudo();

export function textoDaBuild(nome) {
  return readFileSync(join(raiz, 'testes', 'builds', nome + '.txt'), 'utf8');
}

export async function partidaDe(nome, semente = 7) {
  const { estado } = await lerBuild(textoDaBuild(nome), dados);
  return novaPartida(estado, dados, { semente, agora: new Date('2026-12-01T12:00:00Z') });
}

// Flags da história do mundo atual da partida.
export function flags(jogo) {
  return flagsDoMundo(jogo, localAtual(jogo.build));
}
