// Leitura do texto curto do Builder ("Copiar build", no jeito do Waifu Catalog Interactive):
//
//   Contractor: Alvin
//   Starting World: Fairy Tail (Canon Start (X777 to Tenrou Arc)) [DR 5]
//   Starting budget 85
//   Intensity [5]
//   Hustle +1
//   Origin
//   Possess: Kirigaya Kazuto/Kirito, tier 6 -50 [35]
//   Defenses
//   Stress Defense x2 -8 (list 10; rebate: contractor -2) [17]
//   Companions
//   Yui(T2)[buy, follower] from Sword Art Online -2 [0]
//   Final balance 0
//
// É o inverso de vendor/builder/fonte/build-colar.js. O importador do Interactive que vem com o
// Builder não lê este formato (as builds salvas na coletânea estão nele), por isso ele mora aqui.
// Os números do texto não se copiam: o motor do Builder recalcula tudo, e o que não bate vira aviso.
import { indexarDados, normalizarNome, estadoVazio, calcular } from '../vendor/builder/fonte/motor.js';

const SECOES_CURTAS = {
  Origin: 'origens',
  Heritage: 'heritages',
  Bindings: 'bindings',
  Lures: 'lures',
  'Other Controls': 'outros-controles',
  'Sanctuaries & Strongholds': 'sanctuaries-e-strongholds',
  Talents: 'talents',
  Defenses: 'defenses',
  'Other Perks': 'outros-perks',
  'Company Services': 'servicos-e-missoes',
  Companions: 'companions',
  'Mission Rewards': 'missoes',
  Loans: 'emprestimos',
  'Specific credit modifiers': 'ajustes',
};

const ENTRADA_CURTA = { buy: 'compra', capture: 'captura', free: 'gratis', origin: 'origem', yeeted: 'yeet' };
const PERK_CURTO = { yeet: 'yeet', 'slightly used': 'slightly-used', yoink: 'yoink', 'yoink (free)': 'yoink-gratis' };
const ESTADO_CURTO = { sold: 'vendida', dead: 'morta', exile: 'exilada', 'traded away': 'trocada' };

export function pareceBuildCurta(texto) {
  const t = String(texto || '');
  return /^Starting World:/m.test(t) && (/^Intensity \[/m.test(t) || /^Final balance/m.test(t));
}

// "Fairy Tail (Canon Start (X777 to Tenrou Arc))" → mundo e condição, pela lista oficial quando der.
function partirMundo(txt, dados) {
  const s = txt.trim();
  const lista = (dados.mundos && dados.mundos.mundos) || [];
  for (const [mundo, condicao] of lista) {
    if (normalizarNome(mundo + ' (' + condicao + ')') === normalizarNome(s)) return { mundo, condicao };
  }
  for (const [mundo] of lista) {
    if (normalizarNome(mundo) === normalizarNome(s)) return { mundo, condicao: '' };
  }
  const k = s.indexOf(' (');
  if (k > 0 && s.endsWith(')')) return { mundo: s.slice(0, k), condicao: s.slice(k + 2, -1) };
  return { mundo: s, condicao: '' };
}

const RX_CUSTO = /^(.*?)\s+(free(?:\s*\(from [^)]*\))?|\+\d+ refund|[+-]\d+(?:\s+-\d+\s+IMG)?(?:\s*\([^)]*\))?|-\d+\s+IMG(?:\s*\([^)]*\))?)$/;

// "Nome: escolha x2 -8 (list 10; rebate: contractor -2) [17]" → partes.
function partirLinhaDeOpcao(l) {
  let s = l.trim();
  const ms = /\s*\[(-?\d+)\]\s*$/.exec(s);
  const saldo = ms ? Number(ms[1]) : null;
  if (ms) s = s.slice(0, ms.index);
  let custo = '';
  const mc = RX_CUSTO.exec(s);
  if (mc) {
    s = mc[1];
    custo = mc[2];
  }
  let quantidade = 1;
  const mq = /\s+x(\d+)$/.exec(s);
  if (mq) {
    quantidade = Number(mq[1]);
    s = s.slice(0, mq.index);
  }
  s = s.replace(/\s*\(T[0-9XYZ?]+ → T[0-9XYZ?]+[^)]*\)$/, ''); // Power Swap: o motor pede os tiers à mão
  return { nome: s.trim(), quantidade, custo, saldo };
}

// Nome e escolha: "Sticky Fingers: Brown Sugar" é uma opção; "Possess: Kirito, tier 6" é opção + escolha.
function acharOpcaoComEscolha(texto, cat, ix) {
  const mapa = ix.porNome.get(cat);
  if (!mapa) return null;
  const inteiro = mapa.get(normalizarNome(texto));
  if (inteiro) return { op: inteiro, escolha: [] };
  let k = texto.indexOf(': ');
  while (k > 0) {
    const op = mapa.get(normalizarNome(texto.slice(0, k)));
    if (op) {
      const resto = texto.slice(k + 2).trim();
      const escolha = op.escolha && op.escolha.multipla ? resto.split(/,\s+/) : [resto];
      return { op, escolha };
    }
    k = texto.indexOf(': ', k + 1);
  }
  return null;
}

function rebatesDoCusto(custo) {
  const m = /\(([^)]*)\)/.exec(custo || '');
  if (!m) return [];
  const out = [];
  for (const parte of m[1].split(';')) {
    const r = /^\s*rebate:\s*(.+?)\s+-\d+\s*$/.exec(parte);
    if (r) out.push(r[1].trim());
  }
  return out;
}

const RX_COMPANION = /^(.+?)\(T([^)]*)\)\[([^\]]*)\](.*)$/;
const RX_VALORES_COMPANION = /\s+((?:-\d+(?:\s+-\d+\s+IMG)?(?:\s*\([^)]*\))?|free(?:\s*\(from [^)]*\))?|\+\d+(?:\s+\+\d+\s+IMG)?)(?:,\s*sold\s+\+\d+(?:\s+\+\d+\s+IMG)?)?)$/;

function lerCompanion(l) {
  let s = l.trim();
  const ms = /\s*\[(-?\d+)\]\s*$/.exec(s);
  if (ms) s = s.slice(0, ms.index);
  const m = RX_COMPANION.exec(s);
  if (!m) return null;
  const nome = m[1].trim();
  const tierTxt = m[2].trim().toUpperCase();
  const tier = /^[XYZ]$/.test(tierTxt) ? tierTxt : /^\d+$/.test(tierTxt) ? Number(tierTxt) : null;
  const marcas = m[3].split(',').map((x) => x.trim()).filter(Boolean);
  let resto = m[4];
  const mv = RX_VALORES_COMPANION.exec(resto);
  if (mv) resto = resto.slice(0, mv.index);
  const obra = /^\s*from\s+(.+)$/.exec(resto) ? /^\s*from\s+(.+)$/.exec(resto)[1].trim() : '';
  const c = { nome, obra, tier, entrada: 'compra', papel: 'companion', estado: 'no séquito' };
  marcas.forEach((mk, i) => {
    const low = mk.toLowerCase();
    if (i === 0 && ENTRADA_CURTA[low]) c.entrada = ENTRADA_CURTA[low];
    else if (/^(follower|familiar|figurante)\b/.test(low)) {
      c.papel = low.split(/\s+/)[0];
      const de = /\bof\s+(.+)$/i.exec(mk);
      if (de) c.de = de[1].trim();
    } else if (PERK_CURTO[low]) c.perk = PERK_CURTO[low];
    else if (ESTADO_CURTO[low]) c.estado = ESTADO_CURTO[low];
  });
  return c;
}

export function lerBuildCurta(texto, dados) {
  const ix = indexarDados(dados);
  const estado = estadoVazio();
  const avisos = [];
  const aviso = (t) => avisos.push({ etiqueta: 'AVISO', texto: t });
  const linhas = String(texto).replace(/^﻿/, '').replace(/\r\n?/g, '\n').split('\n');
  let secao = null;
  let budgetTexto = null;
  let saldoTexto = null;
  const compras = new Map();
  for (const bruta of linhas) {
    const l = bruta.trim();
    if (!l) continue;
    let m;
    if ((m = /^Contractor:\s*(.*)$/.exec(l))) {
      estado.contractor = m[1].trim();
      continue;
    }
    if ((m = /^Starting World:\s*(.*?)\s*(?:\[DR\s*(\d+)\])?$/.exec(l))) {
      const w = partirMundo(m[1], dados);
      estado.mundo = w.mundo;
      estado.condicao = w.condicao;
      if (m[2]) estado.dr = Number(m[2]);
      continue;
    }
    if ((m = /^Starting budget\s+(-?\d+)/.exec(l))) {
      budgetTexto = Number(m[1]);
      continue;
    }
    if (/^Chargen finished/.test(l)) {
      estado.chargenEncerrado = true;
      continue;
    }
    if ((m = /^Current World:\s*(.*?)\s*(?:\[DR\s*(\d+)\])?\s*(?:—.*)?$/.exec(l))) {
      const w = partirMundo(m[1], dados);
      estado.mundosVisitados.push({ mundo: w.mundo, condicao: w.condicao, dr: m[2] ? Number(m[2]) : estado.dr });
      aviso('O texto curto só traz o mundo atual; os mundos visitados no caminho não vêm nele.');
      continue;
    }
    if ((m = /^Loan\s+\+(\d+)/.exec(l)) && !secao) {
      estado.emprestimo = Number(m[1]);
      continue;
    }
    if ((m = /^Final balance\s+(-?\d+)/.exec(l))) {
      saldoTexto = Number(m[1]);
      secao = null;
      continue;
    }
    if (/^Intensity \[/.test(l)) {
      secao = 'intensity';
      continue;
    }
    if (l === 'Warnings') {
      secao = 'avisos';
      continue;
    }
    if (SECOES_CURTAS[l]) {
      secao = SECOES_CURTAS[l];
      continue;
    }
    if (!secao || secao === 'avisos') continue;

    if (secao === 'intensity') {
      const mi = /^(.*?)\s+([+-]?\d+)$/.exec(l);
      const nome = mi ? mi[1] : l;
      const op = ix.porNome.get('intensity') && ix.porNome.get('intensity').get(normalizarNome(nome));
      if (op) estado.intensity.push(op.id);
      else aviso('Intensity não reconhecida: ' + nome + '.');
      continue;
    }
    if (secao === 'origens') {
      if ((m = /^Contractor tier:\s*T?(\S+)/.exec(l))) {
        estado.tierContractor = m[1];
        continue;
      }
      if ((m = /^Archetypes:\s*(.*)$/.exec(l))) {
        estado.arquetipos = m[1].split(',').map((x) => x.trim()).filter(Boolean);
        continue;
      }
      const p = partirLinhaDeOpcao(l);
      const achado = acharOpcaoComEscolha(p.nome, 'origens', ix);
      if (!achado) aviso('Origem não reconhecida: ' + p.nome + '.');
      else estado.origem = achado.escolha.length ? { id: achado.op.id, escolha: achado.escolha.join(', ') } : { id: achado.op.id };
      continue;
    }
    if (secao === 'companions') {
      const c = lerCompanion(l);
      if (c) estado.companions.push(c);
      else aviso('Companion não reconhecida: ' + l + '.');
      continue;
    }
    if (secao === 'missoes') {
      let s = l.replace(/\s*\[-?\d+\]\s*$/, '');
      const missao = {};
      const ma = /\s*\(in progress, reward (\d+)\)\s*$/.exec(s);
      const mf = /\s*\(failed\)\s*$/.exec(s);
      if (ma) {
        missao.situacao = 'andamento';
        missao.creditos = Number(ma[1]);
        s = s.slice(0, ma.index);
      } else if (mf) {
        missao.situacao = 'falhou';
        missao.creditos = 0;
        s = s.slice(0, mf.index);
      } else {
        const mg = /\s+\+(\d+)(?:\s*\(.*\))?\s*$/.exec(s);
        missao.creditos = mg ? Number(mg[1]) : 0;
        if (mg) s = s.slice(0, mg.index);
      }
      const k = s.lastIndexOf(' in ');
      missao.nome = (k > 0 ? s.slice(0, k) : s).trim();
      if (k > 0) missao.local = s.slice(k + 4).trim();
      estado.missoes.push(missao);
      continue;
    }
    if (secao === 'emprestimos' || secao === 'ajustes') {
      const mv = /^(.*?)\s+([+-]\d+)\s*\[-?\d+\]/.exec(l);
      if (mv) estado[secao].push({ descricao: mv[1].trim(), valor: Number(mv[2]) });
      else aviso('Linha não reconhecida em ' + secao + ': ' + l + '.');
      continue;
    }
    // Opções compradas
    const p = partirLinhaDeOpcao(l);
    const achado = acharOpcaoComEscolha(p.nome, secao, ix);
    if (!achado) {
      aviso('Opção não reconhecida em ' + secao + ': ' + p.nome + '.');
      continue;
    }
    if (/^free\s*\(from /.test(p.custo)) continue; // brinde: o motor dá sozinho
    const chave = achado.op.id + '|' + achado.escolha.join(',');
    if (compras.has(chave)) {
      compras.get(chave).quantidade = (compras.get(chave).quantidade || 1) + p.quantidade;
      continue;
    }
    const compra = { id: achado.op.id };
    if (achado.escolha.length) compra.escolha = achado.escolha;
    if (p.quantidade > 1) compra.quantidade = p.quantidade;
    const rebates = rebatesDoCusto(p.custo);
    if (rebates.length) compra.rebates = rebates;
    compras.set(chave, compra);
    estado.compras.push(compra);
  }
  const r = calcular(estado, dados);
  if (budgetTexto != null && budgetTexto !== r.conferencia.budgetInicial) {
    aviso('O budget inicial do texto (' + budgetTexto + ') difere do recalculado (' + r.conferencia.budgetInicial + ').');
  }
  if (saldoTexto != null && saldoTexto !== r.conferencia.saldoFinal) {
    aviso('O saldo final do texto (' + saldoTexto + ') difere do recalculado (' + r.conferencia.saldoFinal + ').');
  }
  return { estado, avisos: avisos.concat(r.avisos || []) };
}
