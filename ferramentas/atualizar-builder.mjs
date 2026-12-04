// Copia do Waifu Catalog Builder o que o jogo reaproveita: o motor (economia, preços,
// requisitos), a leitura e a escrita do texto da build (wcb/1), o código WCB1, os dados das
// opções e os bancos de personagens e mundos. Tudo vai para vendor/builder/, sem mexer.
//
// Uso: node ferramentas/atualizar-builder.mjs <pasta do WaifuCatalogBuilder>
//
// Nunca edite vendor/builder/ à mão: corrija no Builder e rode este script de novo.
import { cpSync, rmSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const origem = resolve(process.argv[2] || '');
if (!process.argv[2] || !existsSync(join(origem, 'fonte', 'motor.js'))) {
  console.error('Informe a pasta do WaifuCatalogBuilder: node ferramentas/atualizar-builder.mjs ../WaifuCatalogBuilder');
  process.exit(1);
}

// Módulos do Builder usados pelo jogo. build-colar.js (o gerador do texto curto) só entra nos testes.
export const MODULOS_BUILDER = ['motor.js', 'personagens.js', 'texto.js', 'saves.js', 'interactive.js', 'build-colar.js'];
const FERRAMENTAS = ['montar.mjs', 'juntar-bancos.mjs'];

const destino = join(raiz, 'vendor', 'builder');
rmSync(destino, { recursive: true, force: true });
mkdirSync(join(destino, 'fonte'), { recursive: true });
mkdirSync(join(destino, 'ferramentas'), { recursive: true });
for (const m of MODULOS_BUILDER) cpSync(join(origem, 'fonte', m), join(destino, 'fonte', m));
for (const f of FERRAMENTAS) cpSync(join(origem, 'ferramentas', f), join(destino, 'ferramentas', f));
cpSync(join(origem, 'dados'), join(destino, 'dados'), { recursive: true });
cpSync(join(origem, 'package.json'), join(destino, 'package.json'));

let commit = '';
try {
  commit = execFileSync('git', ['-C', origem, 'log', '-1', '--format=%H %cI'], { encoding: 'utf8' }).trim();
} catch (e) {
  commit = 'desconhecido';
}
const [hash, data] = commit.split(' ');
writeFileSync(
  join(destino, 'ORIGEM.json'),
  JSON.stringify({ repositorio: 'https://github.com/MrMarkinBoladao/WaifuCatalogBuilder', commit: hash, dataDoCommit: data || '', copiadoEm: new Date().toISOString().slice(0, 10) }, null, 2) + '\n'
);
console.log('Builder copiado para vendor/builder/ (commit ' + (hash || '?').slice(0, 7) + ').');
