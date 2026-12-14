// Carrega os dados do jogo: os do Builder (vendor/builder/dados) e os do jogo (dados/).
// Usado pela montagem da página, pelos testes, pelo validador e pelo simulador.
//
// Situações: cada arquivo em dados/situacoes/** tem { "comum": { "quando": … }, "situacoes": [ … ] }.
// O id final é o caminho do arquivo mais o id local: dados/situacoes/geral/estrada.json + "emboscada"
// vira "geral/estrada/emboscada". Um `seguir` sem barra aponta para outra situação do mesmo arquivo.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve, relative, sep } from 'node:path';
import { carregarDados as carregarDadosDoBuilder } from '../vendor/builder/ferramentas/montar.mjs';

export const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function lerJson(arq) {
  try {
    return JSON.parse(readFileSync(arq, 'utf8'));
  } catch (e) {
    throw new Error('JSON inválido em ' + relative(raiz, arq) + ': ' + e.message);
  }
}

function arquivosJson(pasta) {
  if (!existsSync(pasta)) return [];
  const out = [];
  for (const nome of readdirSync(pasta).sort()) {
    const p = join(pasta, nome);
    if (statSync(p).isDirectory()) out.push(...arquivosJson(p));
    else if (nome.endsWith('.json') && !nome.startsWith('_')) out.push(p);
  }
  return out;
}

function ajustarRamo(ramo, prefixo) {
  if (!ramo || typeof ramo !== 'object') return;
  if (ramo.seguir && !ramo.seguir.includes('/')) ramo.seguir = prefixo + ramo.seguir;
  for (const ef of ramo.efeitos || []) {
    if (ef.combate) for (const k of ['vitoria', 'derrota', 'fuga', 'captura']) ajustarRamo(ef.combate[k], prefixo);
    // Consequência com id local aponta para a situação do mesmo arquivo.
    if (ef.consequencia && ef.consequencia.situacao && !ef.consequencia.situacao.includes('/')) ef.consequencia.situacao = prefixo + ef.consequencia.situacao;
  }
}

export function carregarSituacoes(pasta = join(raiz, 'dados', 'situacoes')) {
  const todas = [];
  for (const arq of arquivosJson(pasta)) {
    const j = lerJson(arq);
    const prefixo = relative(pasta, arq).replace(/\.json$/, '').split(sep).join('/') + '/';
    for (const s of j.situacoes || []) {
      const sit = JSON.parse(JSON.stringify(s));
      sit.idLocal = sit.id;
      sit.id = prefixo + sit.id;
      sit.arquivo = relative(raiz, arq).split(sep).join('/');
      if (j.comum && j.comum.quando) sit.quando = sit.quando ? { todas: [j.comum.quando, sit.quando] } : j.comum.quando;
      for (const e of sit.escolhas || []) for (const k of ['resultado', 'sucesso', 'falha']) ajustarRamo(e[k], prefixo);
      todas.push(sit);
    }
  }
  return todas;
}

export function carregarMissoes(pasta = join(raiz, 'dados', 'missoes')) {
  const out = [];
  for (const arq of arquivosJson(pasta)) {
    for (const m of lerJson(arq).missoes || []) out.push({ ...m, arquivo: relative(raiz, arq).split(sep).join('/') });
  }
  return out;
}

// Mapas dos mundos (lugares, inimigos locais, campanhas): dados/mundos/*.json.
export function carregarMundos(pasta = join(raiz, 'dados', 'mundos')) {
  return arquivosJson(pasta).map((arq) => ({ ...lerJson(arq), arquivo: relative(raiz, arq).split(sep).join('/') }));
}

// Idades por obra (fatos da obra, com fonte): dados/idades/*.json.
export function carregarIdades(pasta = join(raiz, 'dados', 'idades')) {
  return arquivosJson(pasta).map((arq) => ({ ...lerJson(arq), arquivo: relative(raiz, arq).split(sep).join('/') }));
}

// Personalidades: dados/personalidades.json (traços, interesses, abordagens, reações) mais as
// pessoas de dados/personalidades/*.json (uma lista `pessoas` por obra).
export function carregarPersonalidades(d = join(raiz, 'dados')) {
  const base = lerJson(join(d, 'personalidades.json'));
  const pasta = join(d, 'personalidades');
  if (existsSync(pasta)) for (const arq of arquivosJson(pasta)) base.pessoas = (base.pessoas || []).concat(lerJson(arq).pessoas || []);
  return base;
}

export function carregarDadosDoJogo() {
  const d = join(raiz, 'dados');
  return {
    mundos: carregarMundos(),
    efeitos: lerJson(join(d, 'efeitos', 'opcoes.json')),
    acoes: lerJson(join(d, 'efeitos', 'acoes.json')),
    tags: lerJson(join(d, 'efeitos', 'tags.json')),
    inimigos: lerJson(join(d, 'inimigos.json')),
    apelidos: existsSync(join(d, 'apelidos.json')) ? lerJson(join(d, 'apelidos.json')) : { obras: {} },
    ressurreicao: lerJson(join(d, 'ressurreicao.json')),
    servicos: lerJson(join(d, 'servicos.json')).servicos,
    rides: lerJson(join(d, 'rides.json')).rides,
    pvp: lerJson(join(d, 'pvp.json')),
    conquistas: lerJson(join(d, 'conquistas.json')),
    casa: lerJson(join(d, 'casa.json')),
    elementos: lerJson(join(d, 'elementos.json')),
    interpretador: lerJson(join(d, 'interpretador.json')),
    idades: carregarIdades(),
    personalidades: carregarPersonalidades(),
    dialogos: existsSync(join(d, 'dialogos.json')) ? lerJson(join(d, 'dialogos.json')) : {},
    missoes: carregarMissoes(),
    situacoes: carregarSituacoes(),
  };
}

// Tudo junto: o objeto de dados do Builder com a chave `jogo`.
// semTextos: tira os textos longos do documento (a página não precisa deles).
export function carregarTudo({ semTextos = false } = {}) {
  const dados = carregarDadosDoBuilder(join(raiz, 'vendor', 'builder', 'dados'));
  if (semTextos) {
    dados.documento = { contrato: '', grupos: dados.documento.grupos, pt: { intros: {}, textos: {} }, en: { intros: {}, textos: {} }, traducaoEn: {} };
  }
  dados.jogo = carregarDadosDoJogo();
  return dados;
}
