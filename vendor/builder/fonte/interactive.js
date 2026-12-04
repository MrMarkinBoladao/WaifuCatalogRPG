// Importação do texto de build do Waifu Catalog Interactive ("Copy Text of Build", ou o texto corrigido do
// WaifuCatalogBuildFix) para uma build do Main Sourcebook. Puro: sem DOM.
// O Interactive e o Sourcebook não têm as mesmas opções: o que tem o mesmo nome vira a opção oficial, o resto
// volta numa lista de "não trazidas", para a pessoa refazer à mão. Preços, descontos e saldos não são copiados:
// o Builder recalcula tudo pelas regras do Sourcebook.
import { estadoVazio, normalizarNome } from './motor.js';

const CABECALHOS_INTERACTIVE = new Set(['Patron', 'Challenges', 'Orbs', 'Mode', 'Heritage', 'Bindings', 'Lures', 'Other Controls',
  'Rides', 'Home Perks', 'Talents', 'Defenses', 'Misc Perks', 'Generic Waifu Perks', 'Waifu Perks']);
// Blocos do Interactive que não têm par no Sourcebook.
const SEM_PAR = new Set(['Patron', 'Challenges', 'Orbs', 'Mode', 'Rides', 'Generic Waifu Perks', 'Waifu Perks']);
// Linhas de desconto que o Interactive escreve: o Builder refaz pelas regras do Sourcebook.
const DESCONTOS = /^(Discounted because of your archetype|Discounted for duplicate talents|Discounted for duplicate defenses|Defenses discounted for retinue members)\b/;
// Sufixos que o Sourcebook põe no nome e o Interactive não.
const SUFIXOS = ['', ' Talent', ' Defense', ' Lure'];
// Nomes que mudaram entre o Interactive e o Sourcebook (o Interactive separa Wild de Environmental
// e Wyldscape de Polymorph; o Sourcebook junta cada par numa Defense só).
const APELIDOS = { wild: 'Environmental Defense', wyldscape: 'Polymorph Defense', everlasting: 'Everlasting Tune-Up' };
// Métodos de entrada do Interactive ([buy], [yoink]…) → entrada e perk de compra do Builder.
const METODO = {
  buy: { entrada: 'compra' },
  yoink: { entrada: 'compra', perk: 'yoink' },
  used: { entrada: 'compra', perk: 'slightly-used' },
  'slightly used': { entrada: 'compra', perk: 'slightly-used' },
  capture: { entrada: 'captura' },
  unbound: { entrada: 'gratis' },
};
const PAPEL = { familiar: 'familiar', follower: 'follower' };

const TIER = '(\\d+|[XYZ])';
const RX_INT = {
  mundo: /^Starting World:\s*(.*)$/,
  budget: /^Starting budget\s+(-?\d+(?:\.\d+)?)$/,
  emprestimo: /^Took a loan for\s+(-?\d+(?:\.\d+)?)\s+credits$/,
  intensidade: /^Intensity\s*\[(-?\d+(?:\.\d+)?)\]$/,
  opcaoInt: /^(.*\S)\s+(-?\d+(?:\.\d+)?)$/,
  saldo: /^(.*?)\s*\[(-?\d+(?:\.\d+)?)\](:?)$/,
  valor: /^(.*?)\s+(free|[-+]?\d+(?:\.\d+)?)$/,
  capturados: /^Companions captured\b/,
  walkIn: new RegExp('^Walked-In as (.*) of T' + TIER + '(?: from (.*))?$'),
  extra: /^['’]?Extra['’]? with (-?\d+(?:\.\d+)?) additional cost$/,
  substitute: new RegExp('^(.*) \\(Substitute\\) of T' + TIER + '(?: from (.*))?$'),
  possess: new RegExp('^(.*) \\(Possess\\) of T' + TIER + '(?: from (.*))?$'),
  powerSwap: new RegExp('^Power Swap to (.*)\\(T' + TIER + '\\)(?: \\[[^\\]]*\\])?$'),
  membro: new RegExp('^(.*?)\\(T' + TIER + '\\)\\[([^\\]]*)\\](?:\\{([^}]*)\\})?\\s+from\\b\\s?(.*)$'),
  capturado: new RegExp('^(.*?)\\(T' + TIER + '\\)(?:\\{([^}]*)\\})?\\s+from\\b\\s?(.*)$'),
};

// Parece texto do Interactive (e não o wcb/1 do Builder)?
export function pareceTextoDoInteractive(texto) {
  const s = String(texto || '');
  return !/^\s*WAIFU CATALOG BUILD/.test(s) && /^\s*Starting (World|budget)/m.test(s);
}

function tierInteractive(t) {
  const s = String(t).toUpperCase();
  if (['X', 'Y', 'Z'].includes(s)) return s;
  const n = parseInt(s, 10);
  return n === 11 ? 'X' : n === 12 ? 'Y' : n === 13 ? 'Z' : n;
}

// Tira o "{dono}", o "[detalhe]" do fim, o "xN" e a marca ᵈˡᶜ do título de um item.
function partirItem(resto) {
  let s = resto.trim();
  const md = s.match(/^(.*?)\s*\{([^{}]*)\}$/);
  if (md) s = md[1];
  let detalhe = '';
  if (s.endsWith(']')) {
    let prof = 0;
    for (let k = s.length - 1; k >= 0; k--) {
      if (s[k] === ']') prof++;
      else if (s[k] === '[') {
        prof--;
        if (prof === 0) { detalhe = s.slice(k + 1, -1).trim(); s = s.slice(0, k).trimEnd(); break; }
      }
    }
  }
  let qtd = 1;
  const mq = s.match(/^(.*?)\s+x(\d+)$/);
  if (mq) { s = mq[1]; qtd = parseInt(mq[2], 10); }
  s = s.replace(/\s*ᵈˡᶜ$/, '').trim();
  return { titulo: s, qtd, detalhe };
}

function indiceDeNomes(dados) {
  const porNome = new Map();
  for (const cat of Object.values(dados.categorias)) {
    for (const op of cat.opcoes) {
      const k = normalizarNome(op.nome);
      if (!porNome.has(k)) porNome.set(k, []);
      porNome.get(k).push(op);
    }
  }
  return porNome;
}

function acharOpcao(porNome, titulo, categorias) {
  const apelido = APELIDOS[normalizarNome(titulo).toLowerCase()];
  if (apelido) titulo = apelido;
  for (const suf of SUFIXOS) {
    const cands = (porNome.get(normalizarNome(titulo + suf)) || []).filter((op) => categorias.includes(op.categoria));
    if (cands.length) return cands[0];
  }
  return null;
}

const CATEGORIAS_DE_COMPRA = ['heritages', 'bindings', 'lures', 'outros-controles', 'sanctuaries-e-strongholds', 'talents', 'defenses', 'outros-perks', 'servicos-e-missoes'];

export function importarDoInteractive(texto, dados) {
  const porNome = indiceDeNomes(dados);
  const estado = estadoVazio();
  const trazidas = []; // { de, para }
  const fora = []; // { secao, texto, motivo }
  const avisos = [];
  let secao = null;
  let modo = null;
  let tierOrigem = null;
  let budgetInteractive = null;
  let missaoAtual = null;
  const compras = new Map();
  const comprar = (op, qtd, escolha, extra) => {
    const k = op.id + '|' + (escolha || '') + '|' + JSON.stringify(extra || null);
    if (compras.has(k)) { compras.get(k).quantidade = (compras.get(k).quantidade || 1) + qtd; return; }
    const c = { id: op.id };
    if (escolha && op.escolha) c.escolha = escolha;
    if (qtd > 1) c.quantidade = qtd;
    Object.assign(c, extra || {});
    compras.set(k, c);
    estado.compras.push(c);
  };
  const linhas = String(texto || '').replace(/\r\n?/g, '\n').replace(/ /g, ' ').split('\n');
  for (const bruta of linhas) {
    const t = bruta.trim();
    if (!t) { if (modo !== 'missoes') { modo = null; secao = null; } continue; }
    let m;
    if ((m = t.match(RX_INT.mundo))) {
      const mc = m[1].match(/^(.*?)\s*\[(.*)\]\s*$/);
      estado.mundo = (mc ? mc[1] : m[1]).trim();
      if (mc) estado.condicao = mc[2].trim();
      continue;
    }
    if ((m = t.match(RX_INT.budget))) { budgetInteractive = Number(m[1]); continue; }
    if ((m = t.match(RX_INT.emprestimo))) { estado.emprestimo = Math.round(Number(m[1])); continue; }
    if ((m = t.match(RX_INT.intensidade))) { secao = 'Intensity'; modo = 'intensidade'; continue; }
    if (CABECALHOS_INTERACTIVE.has(t)) { secao = t; modo = null; continue; }
    if (modo === 'mods' && !/^Mission Rewards\b/.test(t)) {
      const mm = t.match(/^(.*?)\s*\[([-+]?\d+(?:\.\d+)?)\]$/);
      if (mm) { estado.ajustes.push({ descricao: mm[1].trim(), valor: Math.round(Number(mm[2])) }); trazidas.push({ de: mm[1].trim(), para: 'Specific credit modifiers' }); }
      else fora.push({ secao: 'Specific credit modifiers', texto: t, motivo: 'semPar' });
      continue;
    }
    const s = t.match(RX_INT.saldo);
    if (!s) {
      if (modo === 'intensidade' && (m = t.match(RX_INT.opcaoInt))) {
        const op = acharOpcao(porNome, m[1], ['intensity']);
        if (op) { if (!estado.intensity.includes(op.id)) estado.intensity.push(op.id); trazidas.push({ de: m[1], para: op.nome }); }
        else fora.push({ secao: 'Intensity', texto: t, motivo: 'semPar' });
        continue;
      }
      if ((modo === 'comprados' || modo === 'capturados') && ((m = t.match(RX_INT.membro)) || (m = t.match(RX_INT.capturado)))) {
        const comMetodo = m.length === 6;
        const nome = m[1].trim();
        const tier = tierInteractive(m[2]);
        const metodo = comMetodo ? m[3].trim().toLowerCase() : 'capture';
        const marca = ((comMetodo ? m[4] : m[3]) || '').trim().toLowerCase();
        let cauda = (comMetodo ? m[5] : m[4]) || '';
        const vendida = /--SOLD\s*$/.test(cauda);
        cauda = cauda.replace(/\s*--SOLD\s*$/, '').replace(/\s*with Specific Waifu Perk .*$/, '').replace(/\s*Power Swapped to .*$/, '').trim();
        const met = METODO[metodo] || (modo === 'capturados' ? METODO.capture : null);
        if (!met) { fora.push({ secao: 'Companions', texto: t, motivo: 'metodo' }); continue; }
        if (['dead', 'traded away', 'exile'].includes(marca)) { fora.push({ secao: 'Companions', texto: t, motivo: 'situacao' }); continue; }
        const cp = { nome, obra: cauda, tier, entrada: met.entrada, papel: PAPEL[marca] || 'companion', estado: vendida ? 'vendida' : 'no séquito' };
        if (met.perk) cp.perk = met.perk;
        estado.companions.push(cp);
        trazidas.push({ de: nome, para: nome + ' (T' + tier + ')' });
        continue;
      }
      if (modo === 'missoes') {
        // "Título in Local" e, depois, recompensas "Tipo [valor];" (às vezes na mesma linha)
        let resto = t;
        let rm;
        while ((rm = resto.match(/^\s*([^[\];]+?)\s*\[([^\]]*)\];\s*/)) && missaoAtual && !/ in /.test(rm[1])) {
          const tipo = rm[1].trim();
          const valor = rm[2].trim();
          if (/^credits?$/i.test(tipo)) missaoAtual.creditos += parseInt(valor, 10) || 0;
          else missaoAtual.outras = (missaoAtual.outras ? missaoAtual.outras + '; ' : '') + tipo + ': ' + valor;
          resto = resto.slice(rm[0].length);
        }
        if (!resto.trim()) continue;
        // Título e recompensas na mesma linha: "Título in Local  Credits [30];"
        let titulo = resto;
        let recompensas = '';
        const ma = resto.match(/^(.*?\S)\s{2,}(\S.*\[[^\]]*\];.*)$/) || resto.match(/^(.*?)\s*((?:Credits?|IMG|Ticket)\s*\[[^\]]*\];.*)$/i);
        if (ma) { titulo = ma[1]; recompensas = ma[2]; }
        resto = titulo;
        const k = resto.lastIndexOf(' in ');
        const cab = resto.trim();
        missaoAtual = { nome: (k > 0 ? resto.slice(0, k) : cab).trim(), local: k > 0 ? resto.slice(k + 4).replace(/\s*\[.*$/, '').trim() : '', creditos: 0 };
        estado.missoes.push(missaoAtual);
        // recompensas na mesma linha do título
        const mesmas = [...recompensas.matchAll(/([A-Za-z][^[\];]*?)\s*\[([^\]]*)\];/g)];
        for (const r of mesmas) {
          if (/ in /.test(r[1])) continue;
          if (/^credits?$/i.test(r[1].trim())) missaoAtual.creditos += parseInt(r[2], 10) || 0;
          else missaoAtual.outras = (missaoAtual.outras ? missaoAtual.outras + '; ' : '') + r[1].trim() + ': ' + r[2].trim();
        }
        trazidas.push({ de: missaoAtual.nome, para: 'Mission Rewards' });
        continue;
      }

      continue;
    }
    // Linha com [saldo]
    if (modo === 'intensidade') { modo = null; secao = null; }
    const cabeca = s[1];
    if (RX_INT.capturados.test(cabeca)) { secao = 'Companions'; modo = 'capturados'; continue; }
    const v = cabeca.match(RX_INT.valor);
    const resto = (v ? v[1] : cabeca).trim();
    if (DESCONTOS.test(resto)) continue;
    if (/^Companions bought$/.test(resto)) { secao = 'Companions'; modo = 'comprados'; continue; }
    if (/^Specific credit modifiers$/.test(resto)) { modo = 'mods'; continue; }
    if (/^Mission Rewards$/.test(resto)) { modo = 'missoes'; missaoAtual = null; continue; }
    // Origem
    let origem = null;
    if (resto === 'Dropped-In') origem = { id: 'origens/drop-in' };
    else if ((m = resto.match(RX_INT.walkIn))) { origem = { id: 'origens/walk-in' }; tierOrigem = tierInteractive(m[2]); }
    else if ((m = resto.match(RX_INT.extra))) origem = { id: 'origens/extra' };
    else if ((m = resto.match(RX_INT.substitute))) { origem = { id: 'origens/substitute', escolha: m[1].trim() + ', tier ' + tierInteractive(m[2]) }; tierOrigem = tierInteractive(m[2]); }
    else if ((m = resto.match(RX_INT.possess))) { origem = { id: 'origens/possess', escolha: m[1].replace(/^.*?\bas\s+/i, '').trim() + ', tier ' + tierInteractive(m[2]) }; tierOrigem = tierInteractive(m[2]); }
    if (origem) {
      if (/^Your SO\b/i.test(resto)) { fora.push({ secao: 'Origin', texto: t, motivo: 'semPar' }); continue; }
      estado.origem = { id: origem.id, escolha: origem.escolha || '' };
      if (origem.id === 'origens/extra') avisos.push('extra');
      if (origem.id === 'origens/walk-in' && tierOrigem != null) estado.tierContractor = String(tierOrigem);
      trazidas.push({ de: resto, para: (dados.categorias.origens.opcoes.find((o) => o.id === origem.id) || {}).nome + (origem.escolha ? ' [' + origem.escolha + ']' : '') });
      continue;
    }
    if ((m = resto.match(RX_INT.powerSwap))) {
      const op = acharOpcao(porNome, 'Power Swap', ['outros-perks']);
      const extra = tierOrigem != null ? { swap: { de: tierOrigem, para: tierInteractive(m[2]), situacao: 'nova' } } : null;
      if (op) { comprar(op, 1, m[1].trim() + ' (T' + tierInteractive(m[2]) + ')', extra); trazidas.push({ de: resto, para: 'Power Swap' }); }
      continue;
    }
    if (SEM_PAR.has(secao)) { fora.push({ secao, texto: t, motivo: 'semPar' }); continue; }
    if (/^Waifu Perk /.test(resto)) { fora.push({ secao: secao || 'Origin', texto: t, motivo: 'semPar' }); continue; }
    const it = partirItem(resto);
    const op = acharOpcao(porNome, it.titulo, CATEGORIAS_DE_COMPRA);
    if (!op) { fora.push({ secao: secao || '-', texto: t, motivo: 'semPar' }); continue; }
    comprar(op, it.qtd, it.detalhe);
    trazidas.push({ de: it.titulo + (it.qtd > 1 ? ' x' + it.qtd : ''), para: op.nome });
  }
  if (!estado.mundo && !estado.origem && !estado.compras.length && !estado.companions.length) return { erro: 'vazio' };
  return { estado, trazidas, fora, avisos, budgetInteractive };
}
