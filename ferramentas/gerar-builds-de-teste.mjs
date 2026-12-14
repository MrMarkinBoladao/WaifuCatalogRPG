// Gera as builds de teste de um mundo por obra (testes/builds/<obra>.txt), usando o motor do
// Builder, metade no texto completo e metade no texto curto. Rode de novo se o Builder mudar preços.
// Uso: node ferramentas/gerar-builds-de-teste.mjs
import { writeFileSync, readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { carregarTudo, raiz } from './dados.mjs';
import { estadoVazio, calcular } from '../vendor/builder/fonte/motor.js';
import { exportarTexto } from '../vendor/builder/fonte/texto.js';
import { gerarBuildColar } from '../vendor/builder/fonte/build-colar.js';
const d = carregarTudo();
const ids = new Set(Object.values(d.categorias).flatMap(c=>c.opcoes.map(o=>o.id)));
const builds = [
  { arq: 'rwby', contractor: 'Ash', mundo: 'RWBY', condicao: 'Four Kingdoms (canon start)', dr: 6, intensity: ['intensity/hardcore','intensity/50-50'], origem: { id: 'origens/drop-in' },
    compras: ['bindings/seal-of-approval','talents/martial-talent','talents/athletic-talent','outros-perks/body-tune-up'], comps: [['Pyrrha Nikos','RWBY',5],['Glynda Goodwitch','RWBY',6],['Velvet Scarlatina','RWBY',5],['Penny Polendina','RWBY',5]], formato: 'curta' },
  { arq: 'naruto', contractor: 'Ren', mundo: 'Naruto', condicao: 'No active crisis', dr: 6, intensity: ['intensity/hardcore','intensity/50-50'], origem: { id: 'origens/drop-in' },
    compras: ['bindings/seal-of-approval','talents/soul-talent','talents/covert-talent','defenses/mind-defense'], comps: [['Tenten','Naruto',5],['Haruno Sakura','Naruto',6],['Temari','Naruto',5]], formato: 'wcb' },
  { arq: 'dragonball', contractor: 'Kaio', mundo: 'Dragonball', condicao: 'Classic Adventure', dr: 5, intensity: ['intensity/hardcore','intensity/50-50'], origem: { id: 'origens/drop-in' },
    compras: ['bindings/seal-of-approval','talents/martial-talent','talents/engineering-talent'], comps: [['Launch','Dragonball series',2],['Chi-Chi','Dragonball series',5],['Ran-Fan/Ran Fuan','Dragonball',4],['Videl','Dragonball series',4]], formato: 'curta' },
  { arq: 'my-hero-academia', contractor: 'Sol', mundo: 'My Hero Academia', condicao: 'Start of canon', dr: 5, intensity: ['intensity/hardcore','intensity/50-50'], origem: { id: 'origens/drop-in' },
    compras: ['bindings/seal-of-approval','talents/communication-talent','talents/administrative-talent','outros-perks/body-tune-up'], comps: [['Rumi Usagiyama/Mirko','My Hero Academia',5],['Keigo Takami/Hawks','My Hero Academia',5],['Aizawa Shota/Eraserhead','My Hero Academia',5]], formato: 'wcb' },
  { arq: 'high-school-dxd', contractor: 'Mika', mundo: 'High School DxD', condicao: 'pre-canon up to LN 2', dr: 6, intensity: ['intensity/hardcore','intensity/50-50'], origem: { id: 'origens/drop-in' },
    compras: ['bindings/seal-of-approval','talents/soul-talent','talents/blessed-talent','defenses/mind-defense'], comps: [['Himejima Akeno','High School DxD',6],['Xenovia Quarta','High School DxD',6]], formato: 'curta' },
  { arq: 'konosuba', contractor: 'Kai', mundo: 'Konosuba', condicao: '', dr: 5, intensity: ['intensity/hardcore','intensity/50-50'], origem: { id: 'origens/drop-in' },
    compras: ['bindings/seal-of-approval','talents/soul-talent','lures/sticky-fingers'], comps: [['Wiz','KonoSuba',6],['Yunyun','KonoSuba',5]], formato: 'wcb' },
];
// Builds dos mundos novos: uma especificação por arquivo em testes/builds/especificacoes/<id>.json,
// no mesmo formato da lista acima ({ arq, contractor, mundo, condicao, dr, intensity, origem, compras, comps, formato }).
const pastaDeEspecificacoes = join(raiz, 'testes', 'builds', 'especificacoes');
if (existsSync(pastaDeEspecificacoes)) {
  for (const f of readdirSync(pastaDeEspecificacoes).filter((x) => x.endsWith('.json')).sort()) builds.push(JSON.parse(readFileSync(join(pastaDeEspecificacoes, f), 'utf8')));
}
const soEstas = process.argv.slice(2);
for (const b of builds) {
  if (soEstas.length && !soEstas.includes(b.arq)) continue;
  const e = estadoVazio();
  Object.assign(e, { contractor: b.contractor, mundo: b.mundo, condicao: b.condicao, dr: b.dr, intensity: b.intensity, origem: b.origem });
  for (const c of b.compras) { if (!ids.has(c)) throw new Error(c); e.compras.push({ id: c }); }
  for (const [nome, obra, tier] of b.comps) e.companions.push({ nome, obra, tier, entrada: 'compra', papel: 'companion', estado: 'no séquito' });
  const r = calcular(e, d);
  const erros = r.avisos.filter(a=>a.etiqueta==='ERRO');
  if (erros.length || r.conferencia.saldoFinal < 0) throw new Error(b.arq + ': ' + erros.map((x) => x.texto).join(' ') + ' saldo ' + r.conferencia.saldoFinal);
  console.log(b.arq + ': budget ' + r.conferencia.budgetInicial + ', saldo ' + r.conferencia.saldoFinal);
  const txt = b.formato === 'curta' ? gerarBuildColar(r) : exportarTexto(e, d);
  writeFileSync(join(raiz, 'testes', 'builds', b.arq + '.txt'), txt);
}
