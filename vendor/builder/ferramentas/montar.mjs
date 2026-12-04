// Monta o app inteiro num arquivo HTML só (offline, sem dependências).
// Uso: node ferramentas/montar.mjs [--saida dist/index.html]
// A página reúne fonte/estilo.css, os módulos de fonte/ (sem import/export, nesta ordem) e dados/*.json.
// Os dados que vão para a página são só nomes de opção, números e resumos próprios em português.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { juntarBancos } from './juntar-bancos.mjs';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// Ordem dos módulos: cada um só usa o que vem antes.
export const MODULOS = ['motor.js', 'texto.js', 'build-colar.js', 'personagens.js', 'pvp.js', 'interactive.js', 'idiomas.js', 'saves.js', 'interface.js'];

// Campos dos dados que não vão para a página (só o conferidor de dados usa).
const CAMPOS_FORA_DA_PAGINA = ['referencia'];

export function limparModulo(src) {
  return src
    .replace(/^import\s[\s\S]*?\sfrom\s+['"][^'"]+['"];?[ \t]*$/gm, '')
    .replace(/^export\s*\{[^}]*\};?[ \t]*$/gm, '')
    .replace(/^export\s+default\s+/gm, '')
    .replace(/^export\s+(?=(?:async\s+)?(?:function|const|let|var|class)\b)/gm, '');
}

export function nomesExportados(src) {
  const nomes = [];
  for (const m of src.matchAll(/^export\s+(?:async\s+)?(?:function\*?|const|let|var|class)\s+([A-Za-z_$][\w$]*)/gm)) nomes.push(m[1]);
  return nomes;
}

export function carregarDados(pasta = join(raiz, 'dados'), { manterReferencia = false } = {}) {
  const economia = JSON.parse(readFileSync(join(pasta, 'economia.json'), 'utf8'));
  const categorias = {};
  for (const arq of readdirSync(pasta).sort()) {
    if (!arq.endsWith('.json') || arq === 'economia.json' || arq.startsWith('_')) continue;
    const j = JSON.parse(readFileSync(join(pasta, arq), 'utf8'));
    const opcoes = j.opcoes.map((o) => {
      const c = { ...o };
      if (!manterReferencia) for (const f of CAMPOS_FORA_DA_PAGINA) delete c[f];
      return c;
    });
    categorias[j.categoria] = { titulo: j.titulo, opcoes };
  }
  // Títulos dos grupos e, se existir, o texto de cada opção tirado do documento (dados/documento/).
  const lerSeExiste = (arq) => (existsSync(join(pasta, 'documento', arq)) ? JSON.parse(readFileSync(join(pasta, 'documento', arq), 'utf8')) : null);
  const g = lerSeExiste('grupos.json');
  // textos-pt.json: a referência em português do autor. textos.json: o texto original em inglês (opcional, ainda não publicado).
  const pt = lerSeExiste('textos-pt.json');
  const en = lerSeExiste('textos.json');
  const contrato = existsSync(join(pasta, 'documento', 'contrato.md')) ? readFileSync(join(pasta, 'documento', 'contrato.md'), 'utf8') : '';
  const documento = {
    contrato,
    grupos: g ? g.grupos : {},
    pt: { intros: pt ? pt.grupos : {}, textos: pt ? pt.opcoes : {} },
    en: { intros: en ? en.grupos : {}, textos: en ? en.opcoes : {} },
    // Frases dos dados (escolhas, condições, requisitos declarados) em inglês, para a interface em inglês.
    traducaoEn: lerSeExiste('traducao-en.json') || {},
  };
  // Banco de personagens: planilha oficial (dados/banco/oficial.json) com prioridade, e o banco
  // do Interactive (dados/banco/personagens.json) para as tags e quem a planilha não tem.
  const lerBanco = (nome) => {
    const arq = join(pasta, 'banco', nome);
    return existsSync(arq) ? JSON.parse(readFileSync(arq, 'utf8')) : null;
  };
  const banco = juntarBancos(lerBanco('oficial.json'), lerBanco('personagens.json'));
  // Mundos com DR (aba World Ratings da planilha oficial): [mundo, condição, DR].
  const mundos = lerBanco('mundos.json');
  return { versaoDocumento: economia.versaoDocumento, economia, categorias, documento, banco, mundos };
}

function jsonParaScript(obj) {
  return JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

// Nomes declarados no nível de módulo. Na página todos os módulos dividem o mesmo escopo,
// então um nome repetido entre dois arquivos quebraria a página: a montagem recusa.
export function declaracoesDeTopo(src) {
  const nomes = [];
  for (const m of src.matchAll(/^(?:export\s+)?(?:async\s+)?(?:function\*?|const|let|var|class)\s+([A-Za-z_$][\w$]*)/gm)) nomes.push(m[1]);
  return nomes;
}

export function montarScript() {
  const partes = [];
  const exportados = [];
  const donos = new Map();
  for (const m of MODULOS) {
    let src;
    try {
      src = readFileSync(join(raiz, 'fonte', m), 'utf8');
    } catch (e) {
      continue; // módulo ainda não existe nesta etapa
    }
    for (const nome of declaracoesDeTopo(src)) {
      if (donos.has(nome)) throw new Error('Nome repetido entre módulos: ' + nome + ' (' + donos.get(nome) + ' e ' + m + ')');
      donos.set(nome, m);
    }
    exportados.push(...nomesExportados(src));
    partes.push('// ---- ' + m + '\n' + limparModulo(src));
  }
  const unicos = [...new Set(exportados)];
  return (
    "'use strict';\nconst WCB = (function () {\n" +
    partes.join('\n') +
    '\nreturn { ' + unicos.join(', ') + ' };\n})();\n' +
    "if (typeof document !== 'undefined') WCB.iniciar(document);\n"
  );
}

export function montarPagina(dados = carregarDados()) {
  const modelo = readFileSync(join(raiz, 'fonte', 'pagina.html'), 'utf8');
  const css = readFileSync(join(raiz, 'fonte', 'estilo.css'), 'utf8');
  const versao = JSON.parse(readFileSync(join(raiz, 'package.json'), 'utf8')).version || '0.1.0';
  return modelo
    .replace('/*ESTILO*/', () => css)
    .replace('/*DADOS*/', () => jsonParaScript(dados))
    .replace('/*SCRIPT*/', () => montarScript().replace(/<\/script/gi, '<\\/script'))
    .replace('{{VERSAO}}', versao);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--saida');
  const saida = resolve(raiz, i > 0 ? process.argv[i + 1] : 'dist/index.html');
  const html = montarPagina();
  mkdirSync(dirname(saida), { recursive: true });
  writeFileSync(saida, html);
  console.log('Página montada: ' + saida + ' (' + Math.round(html.length / 1024) + ' KB)');
}
