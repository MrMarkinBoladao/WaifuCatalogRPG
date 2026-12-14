// Monta o jogo inteiro num HTML só (offline, sem dependências), como o Builder.
// Uso: node ferramentas/montar.mjs [--saida dist/index.html]
//
// A página junta fonte/estilo.css, os módulos do Builder (vendor/builder/fonte) e os do jogo
// (fonte/), nesta ordem, sem import/export, num escopo só; e os dados (Builder + jogo).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { carregarTudo, raiz } from './dados.mjs';

export const MODULOS = [
  'vendor/builder/fonte/motor.js',
  'vendor/builder/fonte/personagens.js',
  'vendor/builder/fonte/texto.js',
  'vendor/builder/fonte/saves.js',
  'vendor/builder/fonte/interactive.js',
  'fonte/sorte.js',
  'fonte/regras.js',
  'fonte/leitura.js',
  'fonte/elementos.js',
  'fonte/casa.js',
  'fonte/mundo.js',
  'fonte/memoria.js',
  'fonte/condicoes.js',
  'fonte/grupo.js',
  'fonte/textos.js',
  'fonte/escrita.js',
  'fonte/administrador.js',
  'fonte/inimigos.js',
  'fonte/missoes.js',
  'fonte/contrato.js',
  'fonte/morte.js',
  'fonte/vinculos.js',
  'fonte/lures.js',
  'fonte/servicos.js',
  'fonte/relacoes.js',
  'fonte/dialogos.js',
  'fonte/reputacao.js',
  'fonte/idades.js',
  'fonte/variancia.js',
  'fonte/stronghold.js',
  'fonte/rides.js',
  'fonte/pvp.js',
  'fonte/equipe.js',
  'fonte/registro.js',
  'fonte/perks.js',
  'fonte/viagem.js',
  'fonte/combate.js',
  'fonte/situacoes.js',
  'fonte/diretor.js',
  'fonte/campanha.js',
  'fonte/build-curta.js',
  'fonte/narrativa.js',
  'fonte/interpretador.js',
  'fonte/jogo.js',
  'fonte/gravacao.js',
  'fonte/interface.js',
];

export const EXEMPLOS = ['alvin', 'argento-vampir', 'one-piece', 'frieren', 'kimetsu-no-yaiba', 'pokemon', 'the-witcher', 'rwby', 'naruto', 'dragonball', 'my-hero-academia', 'high-school-dxd', 'konosuba'];

export function limparModulo(src) {
  return src
    .replace(/^import\s[\s\S]*?\sfrom\s+['"][^'"]+['"];?[ \t]*$/gm, '')
    .replace(/^export\s*\{[^}]*\};?[ \t]*$/gm, '')
    .replace(/^export\s+default\s+/gm, '')
    .replace(/^export\s+(?=(?:async\s+)?(?:function|const|let|var|class)\b)/gm, '');
}

export function declaracoesDeTopo(src) {
  const nomes = [];
  for (const m of src.matchAll(/^(?:export\s+)?(?:async\s+)?(?:function\*?|const|let|var|class)\s+([A-Za-z_$][\w$]*)/gm)) nomes.push(m[1]);
  return nomes;
}

export function montarScript() {
  const partes = [];
  const donos = new Map();
  for (const m of MODULOS) {
    const src = readFileSync(join(raiz, m), 'utf8');
    for (const nome of declaracoesDeTopo(src)) {
      if (donos.has(nome)) throw new Error('Nome repetido entre módulos: ' + nome + ' (' + donos.get(nome) + ' e ' + m + ')');
      donos.set(nome, m);
    }
    partes.push('// ---- ' + m + '\n' + limparModulo(src));
  }
  return "'use strict';\n(function () {\n" + partes.join('\n') + '\nif (typeof document !== "undefined") iniciarInterface(document, window.DADOS);\n})();\n';
}

function jsonParaScript(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

export function montarPagina(dados = carregarTudo({ semTextos: true })) {
  const modelo = readFileSync(join(raiz, 'fonte', 'pagina.html'), 'utf8');
  const css = readFileSync(join(raiz, 'fonte', 'estilo.css'), 'utf8');
  const versao = JSON.parse(readFileSync(join(raiz, 'package.json'), 'utf8')).version;
  // Builds de exemplo para os botões da tela inicial: as do autor primeiro, depois uma por mundo.
  const exemplos = EXEMPLOS.map((n) => ({ id: n, texto: readFileSync(join(raiz, 'testes', 'builds', n + '.txt'), 'utf8') }));
  dados.exemplos = exemplos;
  return modelo
    .replace('/*ESTILO*/', () => css)
    .replace('/*DADOS*/', () => jsonParaScript(dados))
    .replace('/*SCRIPT*/', () => montarScript().replace(/<\/script/gi, '<\\/script'))
    .replace(/\{\{VERSAO\}\}/g, versao);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--saida');
  const saida = resolve(raiz, i > 0 ? process.argv[i + 1] : 'dist/index.html');
  const html = montarPagina();
  mkdirSync(dirname(saida), { recursive: true });
  writeFileSync(saida, html);
  console.log('Página montada: ' + saida + ' (' + Math.round(html.length / 1024) + ' KB)');
}
