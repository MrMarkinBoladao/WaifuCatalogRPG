// Lista personagens do banco do Builder de uma obra, para quem escreve mapas e situações.
// Uso: node ferramentas/procurar-no-banco.mjs "<obra ou mundo>" [busca]
//      node ferramentas/procurar-no-banco.mjs --mundos [busca]   (mundos, condições e DRs da lista oficial)
import { carregarTudo } from './dados.mjs';
import { personagensDaObra, listaDeMundos } from '../fonte/leitura.js';
import { normalizarNome } from '../vendor/builder/fonte/motor.js';

const [obra, busca = ''] = process.argv.slice(2);
const dados = carregarTudo();
if (!obra) {
  console.log('Uso: node ferramentas/procurar-no-banco.mjs "<obra>" [busca]');
  process.exit(1);
}
if (obra === '--mundos') {
  for (const m of listaDeMundos(dados)) if (!busca || normalizarNome(m.mundo).includes(normalizarNome(busca))) console.log(m.mundo + ' | ' + (m.condicao || '(sem condição)') + ' | DR ' + m.dr);
} else {
  const lista = personagensDaObra(dados, obra).filter((p) => !busca || normalizarNome(p.nome).includes(normalizarNome(busca)));
  for (const p of lista) console.log(p.nome + ' | ' + p.obra + ' | tier ' + p.tier + ' | ' + (p.sub || '') + ' | ' + (p.tags || []).join(' '));
  console.log(lista.length + ' personagem(ns).');
}
