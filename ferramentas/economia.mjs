// Mede a economia: quanto crédito entra e sai por semana de jogo, por fonte, em cada mundo de
// exemplo. Joga com o simulador e lê a build com o motor do Builder (não recalcula preço).
// Uso: node ferramentas/economia.mjs [--dias 60] [--partidas 3]
import { readFileSync } from 'node:fs';
import { carregarTudo } from './dados.mjs';
import { simularPartida } from './simular.mjs';
import { calcular } from '../vendor/builder/fonte/motor.js';
import { EXEMPLOS } from './montar.mjs';

// Ganhos e gastos por fonte, lidos dos blocos do motor do Builder.
export function fontesDaBuild(build, dados) {
  const r = calcular(build, dados);
  const f = { missoes: 0, capturasEVendas: 0, situacoes: 0, compras: 0, ajustesNegativos: 0, saldo: r.conferencia.saldoFinal };
  for (const b of r.blocos || []) {
    const g = (b.subtotal && b.subtotal.ganhos) || 0;
    const p = (b.subtotal && b.subtotal.gastos) || 0;
    if (b.categoria === 'missoes') f.missoes += g;
    else if (b.categoria === 'companions') {
      f.capturasEVendas += g;
      f.compras += p;
    } else if (b.categoria === 'ajustes') {
      f.situacoes += g;
      f.ajustesNegativos += p;
    } else if (b.categoria !== 'emprestimos') f.compras += p;
  }
  return f;
}

function diferenca(a, b) {
  const out = {};
  for (const k of Object.keys(a)) out[k] = b[k] - a[k];
  return out;
}

// Uma partida: a ficha de cada semana (ganhos e gastos novos naquela semana).
export async function medirPartida(texto, dados, { dias = 60, semente = 1 } = {}) {
  const semanas = [];
  let base = null;
  let ultimoDia = 1;
  const r = await simularPartida(texto, dados, {
    semente,
    dias,
    aoMudarDeDia(jogo) {
      if (!base) base = fontesDaBuild(jogo.build, dados);
      if (jogo.dia - ultimoDia >= 7) {
        const agora = fontesDaBuild(jogo.build, dados);
        semanas.push(diferenca(base, agora));
        base = agora;
        ultimoDia = jogo.dia;
      }
    },
  });
  return { semanas, final: fontesDaBuild(r.jogo.build, dados), erros: r.erros, contagem: r.contagem, jogo: r.jogo };
}

function media(lista, k) {
  return lista.length ? Math.round(lista.reduce((s, x) => s + x[k], 0) / lista.length) : 0;
}

if (import.meta.url === 'file://' + process.argv[1]) {
  const arg = (n, padrao) => {
    const i = process.argv.indexOf('--' + n);
    return i >= 0 ? Number(process.argv[i + 1]) : padrao;
  };
  const dias = arg('dias', 60);
  const partidas = arg('partidas', 3);
  const dados = carregarTudo({ semTextos: true });
  console.log('Por semana de jogo, média de ' + partidas + ' partida(s) de ' + dias + ' dias:');
  console.log('build'.padEnd(22) + 'missões  capt/venda  situações  ganho  | compras  outros  | saldo final | DR  ganho÷preço');
  for (const id of EXEMPLOS) {
    const texto = readFileSync(new URL('../testes/builds/' + id + '.txt', import.meta.url), 'utf8');
    const semanas = [];
    const finais = [];
    let dr = 1;
    for (let p = 1; p <= partidas; p++) {
      const m = await medirPartida(texto, dados, { dias, semente: p });
      semanas.push(...m.semanas);
      finais.push(m.final.saldo);
      dr = Number(m.jogo.build.dr) || 1;
    }
    const preco = dados.economia.precoPorTier.tier[String(dr)];
    const mi = media(semanas, 'missoes');
    const ca = media(semanas, 'capturasEVendas');
    const si = media(semanas, 'situacoes');
    console.log(
      id.padEnd(22) + String(mi).padStart(7) + String(ca).padStart(12) + String(si).padStart(11) + String(mi + ca + si).padStart(7) +
        '  |' + String(media(semanas, 'compras')).padStart(8) + String(media(semanas, 'ajustesNegativos')).padStart(8) + '  |' +
        String(Math.round(finais.reduce((a, b) => a + b, 0) / finais.length)).padStart(12) + ' |' + String(dr).padStart(3) + String(((mi + ca + si) / preco).toFixed(1)).padStart(12),
    );
  }
}
