// Exportação e importação do texto da build (formato wcb/1, docs/formato-da-build.md).
// Puro: sem DOM. Depende só de motor.js.
import { BLOCOS, VERSAO_BUILDER, calcular, indexarDados, normalizarNome, estadoVazio, normalizarTier, PREFIXO_MISSAO } from './motor.js';
import { TAGS_PERSONAGEM, siglaDaTag } from './personagens.js';

export const FORMATO = 'wcb/1';

const TITULOS_BLOCO = [
  'Resumo', 'Intensity', 'Origin', 'Heritage', 'Bindings', 'Lures', 'Other Controls',
  'Sanctuaries & Strongholds', 'Talents', 'Defenses', 'Other Perks', 'Company Services',
  'Companions', 'Mission Rewards', 'Loans', 'Specific credit modifiers', 'Mundos visitados', 'Pessoas e tags', 'PvP', 'Conferência', 'Avisos',
];

function sinalTxt(n) {
  return n >= 0 ? '+' + n : String(n);
}

function limparEscolha(s) {
  return String(s).replace(/\|/g, '/').replace(/\]/g, ')').replace(/[\r\n]+/g, ' ').trim();
}

function limparTexto(s) {
  return String(s == null ? '' : s).replace(/\|/g, '/').replace(/[\r\n]+/g, ' ').trim();
}

// ---------------------------------------------------------------------------
// Exportação

export function linhaDeOpcao(l) {
  let s = '- ' + l.nome;
  if (l.escolha && l.escolha.length) s += ' [' + l.escolha.map(limparEscolha).join(', ') + ']';
  if (l.quantidade > 1) s += ' x' + l.quantidade;
  const campos = [];
  if (l.swap) campos.push('swap ' + l.swap.de + '>' + l.swap.para + ' ' + l.swap.situacao);
  const soImg = (l.custoImg || 0) > 0 && !(l.custo > 0) && !l.gratisDe && !(l.lista > 0);
  if (!soImg) campos.push('custo ' + l.custo);
  if ((l.custoImg || 0) > 0) campos.push('custo-img ' + l.custoImg);
  if (l.desconto > 0 || l.lista !== l.custo) {
    if (l.lista !== l.custo) campos.push('lista ' + l.lista);
    for (const d of l.descontos || []) campos.push('desconto ' + d.valor + ' (' + limparTexto(d.motivo) + ')');
  }
  if (l.gratisDe) campos.push('gratis-de ' + l.gratisDe);
  if (l.semRebate && l.semRebate.length) campos.push('sem-rebate ' + l.semRebate.map((x) => limparTexto(x).replace(/;/g, ',')).join('; '));
  if (!soImg) campos.push('saldo ' + l.saldo);
  return [s].concat(campos).join(' | ');
}

export function linhaDeCompanion(l) {
  const campos = [
    '- ' + l.nome,
    'obra ' + (l.obra || '-'),
    'tier ' + (l.tier == null ? '?' : l.tier),
    'entrada ' + l.entrada,
    'papel ' + l.papel,
  ];
  if (l.de) campos.push('de ' + l.de);
  if (l.perk) campos.push('perk ' + l.perk);
  campos.push('estado ' + l.estado);
  const tem = (n) => n > 0;
  if (l.entrada === 'compra') {
    if (tem(l.custo) || !tem(l.custoImg)) campos.push('custo ' + l.custo);
    if (tem(l.custoImg)) campos.push('custo-img ' + l.custoImg);
    if (l.lista !== l.custo && l.lista > 0) campos.push('lista ' + l.lista);
    for (const d of l.descontos || []) campos.push('desconto ' + d.valor + ' (' + limparTexto(d.motivo) + ')');
    for (const d of l.acrescimos || []) campos.push('acrescimo ' + d.valor + ' (' + limparTexto(d.motivo) + ')');
  } else if (l.entrada === 'captura') {
    campos.push('ganho ' + l.ganho);
    if (tem(l.ganhoImg)) campos.push('ganho-img ' + l.ganhoImg);
  } else {
    campos.push('custo 0');
  }
  if (l.estado === 'vendida') {
    campos.push('venda ' + l.venda);
    if (tem(l.vendaImg)) campos.push('venda-img ' + l.vendaImg);
  }
  if (l.gratisDe) campos.push('gratis-de ' + l.gratisDe);
  campos.push('saldo ' + l.saldo);
  return campos.join(' | ');
}

export function linhaDeMissao(l) {
  const campos = ['- ' + limparTexto(l.nome)];
  if (l.local) campos.push('local ' + limparTexto(l.local));
  if (l.escopo) campos.push('escopo ' + l.escopo);
  if (l.categoria) campos.push('categoria ' + limparTexto(l.categoria));
  if (l.situacao !== 'concluida') campos.push('situacao ' + l.situacao, 'recompensa ' + l.recompensa + (l.recompensaImg ? ' + ' + l.recompensaImg + ' IMG' : ''));
  for (const it of l.itens || []) campos.push(campoDeItemDeMissao(it));
  campos.push('ganho ' + l.ganho);
  if (l.ganhoImg > 0) campos.push('ganho-img ' + l.ganhoImg);
  if (l.outras) campos.push('outras ' + limparTexto(l.outras));
  campos.push('saldo ' + l.saldo);
  return campos.join(' | ');
}

// Item de recompensa: "perk Nome [escolha]" ou "companion Nome; Obra; tier N; papel; estado", e "; recusado +N" (+ "IMG").
function campoDeItemDeMissao(it) {
  const p = (x) => limparTexto(x).replace(/;/g, ',');
  let txt = it.tipo === 'perk'
    ? 'perk ' + p(it.nome) + (it.escolha ? ' [' + p(it.escolha).replace(/\]/g, ')') + ']' : '')
    : 'companion ' + [p(it.nome), p(it.obra || '-'), 'tier ' + (it.tier == null ? '?' : it.tier), it.papel || 'companion', it.estado || 'no séquito'].join('; ');
  if (it.recusado) txt += '; recusado +' + (it.valor || 0) + (it.valorImg ? ' + ' + it.valorImg + ' IMG' : '');
  return txt;
}

// Lê um item de recompensa de missão escrito por campoDeItemDeMissao. Devolve o item e os créditos/IMG da recusa.
export function lerItemDeMissao(tipo, v, buscarPerk) {
  const partes = v.split(';').map((x) => x.trim());
  let recusa = null;
  if (partes.length && /^recusado\b/.test(partes[partes.length - 1])) recusa = partes.pop();
  const ri = recusa ? /\+(\d+)(?:\s*\+\s*(\d+)\s*IMG)?/.exec(recusa) : null;
  const valor = ri ? Number(ri[1]) : 0;
  const valorImg = ri && ri[2] ? Number(ri[2]) : 0;
  let item;
  if (tipo === 'perk') {
    const cab = lerCabecaDaLinha(partes[0] || '');
    const op = buscarPerk(cab.nome);
    if (!op) return { erro: cab.nome };
    item = { tipo: 'perk', id: op.id };
    if (cab.escolha.length) item.escolha = cab.escolha.join(', ');
  } else {
    const [nome, obra, tier, papel, estado] = partes;
    item = { tipo: 'companion', nome: nome || '', obra: obra && obra !== '-' ? obra : '', tier: normalizarTier(String(tier || '').replace(/^tier\s*/i, '')), papel: papel || 'companion' };
    if (estado && estado !== 'no séquito') item.estado = estado;
  }
  if (recusa) item.recusado = true;
  return { item, valor, valorImg };
}

export function linhaDeEmprestimo(l) {
  return ['- ' + limparTexto(l.nome), 'valor ' + sinalTxt(l.valor), 'devedor ' + l.devedor, 'saldo ' + l.saldo].join(' | ');
}

export function linhaDeAjuste(l) {
  const campos = ['- ' + limparTexto(l.nome), 'valor ' + sinalTxt(l.valor)];
  if (l.img) campos.push('img ' + sinalTxt(l.img));
  if (l.troca) campos.push('troca de IMG');
  campos.push('saldo ' + l.saldo);
  return campos.join(' | ');
}

export function exportarTexto(estado, dados) {
  const r = calcular(estado, dados);
  return renderizar(r, dados);
}

export function renderizar(r, dados) {
  const out = [];
  out.push('WAIFU CATALOG BUILD');
  out.push('Formato: ' + FORMATO);
  out.push('Documento: ' + (dados.versaoDocumento || ''));
  out.push('Builder: ' + VERSAO_BUILDER);
  out.push('');
  out.push('## Resumo');
  const rs = r.resumo;
  if (rs.contractor) out.push('Contractor: ' + limparTexto(rs.contractor));
  if (rs.mundo) out.push('Mundo inicial: ' + limparTexto(rs.mundo) + (rs.condicao ? ' [' + limparTexto(rs.condicao) + ']' : ''));
  out.push('DR: ' + rs.dr);
  out.push('Intensity: ' + rs.intensity);
  out.push('Budget inicial: ' + (rs.budgetInicial == null ? 0 : rs.budgetInicial));
  out.push('Empréstimo na criação: ' + rs.emprestimo);
  out.push('Limite de empréstimo: ' + (rs.limiteEmprestimo == null ? 0 : rs.limiteEmprestimo));
  if (rs.arquetipos && rs.arquetipos.length) out.push('Arquétipos da origem: ' + rs.arquetipos.join(', '));
  if (rs.tierContractor) out.push('Tier do contractor: ' + rs.tierContractor);
  if (rs.chargenEncerrado) out.push('Chargen: encerrado');
  out.push('');
  out.push('## Intensity');
  for (const l of r.intensity.linhas) out.push('- ' + l.nome + ' | valor ' + sinalTxt(l.valor));
  out.push('Soma das cláusulas: ' + sinalTxt(r.intensity.soma));
  const conta = r.intensity.conta;
  out.push(
    'Conta: ' + r.intensity.base + (r.intensity.soma >= 0 ? ' + ' : ' - ') + Math.abs(r.intensity.soma) + ' = ' + conta +
      (conta > 10 ? ' (vale 10 para budget e pagamentos)' : '')
  );
  out.push('');
  for (const b of r.blocos) {
    out.push('## ' + b.titulo);
    for (const l of b.linhas) out.push(l.tipo === 'companion' ? linhaDeCompanion(l) : l.tipo === 'missao' ? linhaDeMissao(l) : l.tipo === 'ajuste' ? linhaDeAjuste(l) : l.tipo === 'emprestimo' ? linhaDeEmprestimo(l) : linhaDeOpcao(l));
    if (b.categoria === 'emprestimos') {
      out.push('Saldo devedor: ' + r.resumo.saldoDevedor);
    } else if (b.categoria === 'missoes') {
      out.push('Subtotal: ganhos ' + b.subtotal.ganhos);
    } else if (b.categoria !== 'origens') {
      if ((b.categoria === 'companions' || b.categoria === 'ajustes') && b.subtotal.ganhos > 0) {
        out.push('Subtotal: gastos ' + b.subtotal.gastos + ', ganhos ' + b.subtotal.ganhos);
      } else {
        out.push('Subtotal: ' + b.subtotal.gastos);
      }
    }
    out.push('');
  }
  if (rs.mundosVisitados && rs.mundosVisitados.length) {
    out.push('## Mundos visitados');
    for (const m of rs.mundosVisitados) out.push('- ' + limparTexto(m.mundo) + (m.condicao ? ' [' + limparTexto(m.condicao) + ']' : '') + (m.dr ? ' | DR ' + m.dr : ''));
    if (rs.limiteEmprestimoAtual != null) out.push('Limite de empréstimo atual: ' + rs.limiteEmprestimoAtual);
    out.push('');
  }
  const tp = Object.values(rs.tagsPessoas || {});
  if (tp.length) {
    out.push('## Pessoas e tags');
    const nomesTag = (l) => l.map((x) => TAGS_PERSONAGEM[x] || x).join(', ');
    for (const p of tp) out.push('- ' + limparTexto(p.nome) + (p.mais.length ? ' | mais: ' + nomesTag(p.mais) : '') + (p.menos.length ? ' | menos: ' + nomesTag(p.menos) : ''));
    out.push('');
  }
  const pv = rs.pvp;
  if (pv) {
    const nomeDaChave = new Map([['contractor', 'contractor']]);
    for (const b of r.blocos) for (const l of b.linhas) if (l.tipo === 'companion') nomeDaChave.set('m:' + normalizarNome(l.nome), l.nome);
    const fora = Object.keys(pv.fora || {}).filter((k) => pv.fora[k] && nomeDaChave.has(k)).map((k) => limparTexto(nomeDaChave.get(k)));
    const tiers = Object.entries(pv.tiers || {}).filter(([k, v]) => nomeDaChave.has(k) && normalizarTier(v) != null).map(([k, v]) => limparTexto(nomeDaChave.get(k)) + ' = ' + normalizarTier(v));
    const linhasPvp = [];
    if (pv.contractor === false) linhasPvp.push('Contractor no séquito: não');
    if (fora.length) linhasPvp.push('Fora da luta: ' + fora.join('; '));
    if (tiers.length) linhasPvp.push('Tier efetivo: ' + tiers.join('; '));
    if (pv.rides > 0) linhasPvp.push('Scanned Rides: ' + Math.trunc(pv.rides));
    if (linhasPvp.length) out.push('## PvP', ...linhasPvp, '');
  }
  const c = r.conferencia;
  out.push('## Conferência');
  out.push('Budget inicial: ' + c.budgetInicial);
  out.push('Empréstimo: ' + c.emprestimo);
  out.push('Ganhos: ' + c.ganhos);
  out.push('Gastos: ' + c.gastos);
  out.push('Saldo final: ' + c.saldoFinal);
  out.push('Dívida: ' + (c.divida ? 'sim' : 'não'));
  if (c.img.gastos > 0 || c.img.ganhos > 0) {
    out.push('IMG gastos: ' + c.img.gastos);
    out.push('IMG ganhos: ' + c.img.ganhos);
    out.push('IMG saldo: ' + c.img.saldo);
  }
  out.push('');
  out.push('## Avisos');
  if (r.avisos.length === 0) out.push('- nenhum');
  for (const a of r.avisos) out.push('- [' + a.etiqueta + '] ' + limparTexto(a.texto));
  return out.join('\n') + '\n';
}

// ---------------------------------------------------------------------------
// Importação

export class ErroDeImportacao extends Error {}

function partirCampos(resto) {
  // "campo valor | campo valor"
  return resto.split(' | ').map((p) => p.trim()).filter((p) => p !== '');
}

function numero(s) {
  const n = Number(String(s).replace('+', ''));
  return Number.isFinite(n) ? n : null;
}

// Nome, escolha e quantidade a partir da primeira parte da linha.
export function lerCabecaDaLinha(txt) {
  let nome = txt.replace(/^-\s*/, '').trim();
  let q = 1;
  const mq = /\s+x(\d+)$/.exec(nome);
  if (mq) {
    q = parseInt(mq[1], 10);
    nome = nome.slice(0, mq.index).trim();
  }
  let escolha = [];
  const me = /\s*\[([^\]]*)\]$/.exec(nome);
  if (me) {
    escolha = me[1].split(/,\s+/).map((x) => x.trim()).filter((x) => x !== '');
    nome = nome.slice(0, me.index).trim();
  }
  return { nome, escolha, q };
}

export function importarTexto(texto, dados) {
  const ix = indexarDados(dados);
  const avisos = []; // { etiqueta, texto }
  const linhas = String(texto).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  let i = 0;
  while (i < linhas.length && linhas[i].trim() === '') i++;
  if (linhas[i] !== 'WAIFU CATALOG BUILD') {
    throw new ErroDeImportacao('O texto não começa com "WAIFU CATALOG BUILD": não é uma build do Builder.');
  }
  const fmt = /^Formato:\s*(.+)$/.exec(linhas[i + 1] || '');
  if (!fmt || fmt[1].trim() !== FORMATO) {
    throw new ErroDeImportacao('Formato não reconhecido (' + (fmt ? fmt[1].trim() : 'ausente') + '). Este Builder abre só ' + FORMATO + '.');
  }
  // blocos
  const blocos = new Map();
  let atual = null;
  for (let k = i + 2; k < linhas.length; k++) {
    const m = /^##\s+(.+?)\s*$/.exec(linhas[k]);
    if (m) {
      const t = m[1];
      if (blocos.has(t)) throw new ErroDeImportacao('Bloco repetido: ' + t + '.');
      if (!TITULOS_BLOCO.includes(t)) avisos.push({ etiqueta: 'AVISO', texto: 'Bloco desconhecido ignorado: ' + t + '.' });
      atual = [];
      blocos.set(t, atual);
    } else if (atual) {
      if (linhas[k].trim() !== '') atual.push(linhas[k]);
    }
  }
  const estado = estadoVazio();
  estado.desconhecidas = [];

  // Resumo
  for (const l of blocos.get('Resumo') || []) {
    const m = /^([^:]+):\s*(.*)$/.exec(l);
    if (!m) continue;
    const v = m[2].trim();
    if (m[1] === 'Contractor') estado.contractor = v;
    else if (m[1] === 'Mundo inicial') {
      const mm = /^(.*?)\s*\[([^\]]*)\]$/.exec(v);
      if (mm) {
        estado.mundo = mm[1];
        estado.condicao = mm[2];
      } else estado.mundo = v;
    } else if (m[1] === 'DR') estado.dr = numero(v) == null ? 1 : numero(v);
    else if (m[1] === 'Empréstimo na criação') estado.emprestimo = numero(v) || 0;
    else if (m[1] === 'Arquétipos da origem') estado.arquetipos = v.split(',').map((x) => x.trim()).filter(Boolean);
    else if (m[1] === 'Tier do contractor') estado.tierContractor = v;
    else if (m[1] === 'Chargen') estado.chargenEncerrado = /encerrado/i.test(v);
  }

  const buscar = (cat, nome) => {
    const mp = ix.porNome.get(cat);
    return mp ? mp.get(normalizarNome(nome)) : null;
  };

  // Intensity
  for (const l of blocos.get('Intensity') || []) {
    if (!l.startsWith('- ')) continue;
    const partes = partirCampos(l.slice(2));
    const op = buscar('intensity', partes[0]);
    if (!op) estado.desconhecidas.push({ bloco: 'Intensity', texto: partes[0] });
    else estado.intensity.push(op.id);
  }

  // Blocos de opção
  const mapaBlocos = BLOCOS.filter((b) => b.categoria !== 'intensity');
  const comprasPorChave = new Map();
  for (const b of mapaBlocos) {
    const ls = blocos.get(b.titulo) || [];
    for (const l of ls) {
      if (!l.startsWith('- ')) continue;
      const partes = partirCampos(l.slice(2));
      const cab = lerCabecaDaLinha(partes[0]);
      const campos = {};
      const descontos = [];
      for (const p of partes.slice(1)) {
        const mc = /^(\S+)\s*(.*)$/.exec(p);
        if (!mc) continue;
        if (mc[1] === 'desconto') descontos.push(mc[2]);
        else campos[mc[1]] = mc[2];
      }
      if (campos['gratis-de'] !== undefined) continue; // brinde: recalculado
      const op = buscar(b.categoria, cab.nome);
      if (!op) {
        estado.desconhecidas.push({ bloco: b.titulo, texto: cab.nome });
        continue;
      }
      if (b.categoria === 'origens') {
        estado.origem = { id: op.id, escolha: cab.escolha.join(', ') };
        if (campos.custo !== undefined && op.custo && op.custo.tipo === 'formula') estado.origem.custoManual = numero(campos.custo) || 0;
        continue;
      }
      const compra = { id: op.id, escolha: cab.escolha.length ? cab.escolha : undefined, quantidade: cab.q };
      if (!compra.escolha) delete compra.escolha;
      if (compra.quantidade === 1) delete compra.quantidade;
      const custoFormula = op.custo && ['formula', 'diferencaDeTier', 'percentualDoTier'].includes(op.custo.tipo);
      const ms = campos.swap !== undefined ? /^(\S+)\s*>\s*(\S+)(?:\s+(\S+))?/.exec(campos.swap) : null;
      if (ms) compra.swap = { de: /^\d+$/.test(ms[1]) ? Number(ms[1]) : ms[1], para: /^\d+$/.test(ms[2]) ? Number(ms[2]) : ms[2], situacao: ms[3] || 'nova' };
      else if (custoFormula && campos.custo !== undefined) compra.custoManual = (numero(campos.custo) || 0) + sumDescontosManuais(descontos, false);
      for (const d of descontos) {
        const md = /^(\d+)\s*\((.*)\)$/.exec(d);
        if (!md) continue;
        const motivo = md[2];
        if (/^informado/.test(motivo)) compra.descontoManual = (compra.descontoManual || 0) + parseInt(md[1], 10);
        else if (/^rebate:\s*(.+)$/.test(motivo)) compra.rebates = (compra.rebates || []).concat(/^rebate:\s*(.+)$/.exec(motivo)[1].trim());
        else if (/^condição declarada:\s*(.+)$/.test(motivo)) {
          compra.declaracoes = (compra.declaracoes || []).concat(/^condição declarada:\s*(.+)$/.exec(motivo)[1].trim());
        }
      }
      if (campos['sem-rebate']) compra.rebatesTirados = campos['sem-rebate'].split(';').map((x) => x.trim()).filter(Boolean);
      const chave = JSON.stringify([compra.id, compra.escolha || null, compra.custoManual || 0, compra.swap || null]);
      if (comprasPorChave.has(chave)) {
        const ex = comprasPorChave.get(chave);
        ex.quantidade = (ex.quantidade || 1) + (compra.quantidade || 1);
      } else {
        comprasPorChave.set(chave, compra);
        estado.compras.push(compra);
      }
    }
  }

  // Companions
  for (const l of blocos.get('Companions') || []) {
    if (!l.startsWith('- ')) continue;
    const partes = partirCampos(l.slice(2));
    const c = { nome: partes[0].replace(/^-\s*/, '').trim() };
    for (const p of partes.slice(1)) {
      const mc = /^(\S+)\s*(.*)$/.exec(p);
      if (!mc) continue;
      const v = mc[2];
      switch (mc[1]) {
        case 'obra': c.obra = v === '-' ? '' : v; break;
        case 'tier': c.tier = v.toUpperCase() === 'X' || v.toUpperCase() === 'Y' || v.toUpperCase() === 'Z' ? v.toUpperCase() : numero(v); break;
        case 'entrada': c.entrada = v; break;
        case 'papel': c.papel = v; break;
        case 'de': c.de = v; break;
        case 'perk': c.perk = v; break;
        case 'estado': c.estado = v; break;
        case 'gratis-de': c.gratisDe = v; break;
        default: break;
      }
    }
    if (c.gratisDe && c.gratisDe.startsWith(PREFIXO_MISSAO)) continue; // vem da linha da missão
    estado.companions.push(c);
  }
  // Missões e ajustes
  const camposDe = (l) => {
    const partes = partirCampos(l.slice(2));
    const c = { nome: partes[0].trim() };
    for (const p of partes.slice(1)) {
      const mc = /^(\S+)\s*(.*)$/.exec(p);
      if (mc) c[mc[1]] = mc[2];
    }
    return c;
  };
  const buscarPerk = (nome) => {
    const n = normalizarNome(nome);
    for (const cat of Object.values(dados.categorias)) for (const op of cat.opcoes) if (normalizarNome(op.nome) === n) return op;
    return null;
  };
  for (const l of blocos.get('Mission Rewards') || []) {
    if (!l.startsWith('- ')) continue;
    const c = camposDe(l);
    const itens = [];
    let recusaCred = 0;
    let recusaImg = 0;
    for (const p of partirCampos(l.slice(2)).slice(1)) {
      const mi = /^(perk|companion)\s+(.*)$/.exec(p);
      if (!mi) continue;
      const r = lerItemDeMissao(mi[1], mi[2], buscarPerk);
      if (r.erro) { estado.desconhecidas.push({ bloco: 'Mission Rewards', texto: r.erro }); continue; }
      itens.push(r.item);
      recusaCred += r.valor;
      recusaImg += r.valorImg;
    }
    const m = { nome: c.nome, creditos: Math.max(0, (numero(c.ganho) || 0) - recusaCred) };
    if (itens.length) m.itens = itens;
    if (c.local) m.local = c.local;
    if (c.escopo) m.escopo = c.escopo;
    if (c.categoria) m.categoria = c.categoria;
    if (c.situacao && c.situacao !== 'concluida') {
      m.situacao = c.situacao;
      const mr = /^(\d+)(?:\s*\+\s*(\d+)\s*IMG)?/.exec(c.recompensa || '');
      m.creditos = mr ? Number(mr[1]) : 0;
      if (mr && mr[2]) m.img = Number(mr[2]);
    }
    if (c['ganho-img']) m.img = Math.max(0, (numero(c['ganho-img']) || 0) - recusaImg);
    if (c.outras) m.outras = c.outras;
    estado.missoes.push(m);
  }
  for (const l of blocos.get('Loans') || []) {
    if (!l.startsWith('- ')) continue;
    const c = camposDe(l);
    estado.emprestimos.push({ descricao: c.nome, valor: numero(c.valor) || 0 });
  }
  for (const l of blocos.get('Mundos visitados') || []) {
    if (!l.startsWith('- ')) continue;
    const partes = partirCampos(l.slice(2));
    const mm = /^(.*?)\s*(?:\[([^\]]*)\])?$/.exec(partes[0].trim());
    const dr = partes.slice(1).map((p) => /^DR\s+(\d+)$/.exec(p)).find(Boolean);
    estado.mundosVisitados.push({ mundo: mm[1].trim(), condicao: mm[2] || '', dr: dr ? Number(dr[1]) : null });
  }
  for (const l of blocos.get('Pessoas e tags') || []) {
    if (!l.startsWith('- ')) continue;
    const partes = partirCampos(l.slice(2));
    const nome = partes[0].trim();
    if (!nome) continue;
    const reg = { nome, mais: [], menos: [] };
    for (const p of partes.slice(1)) {
      const m = /^(mais|menos):\s*(.*)$/.exec(p.trim());
      if (m) reg[m[1]] = m[2].split(/\s*,\s*/).map(siglaDaTag).filter(Boolean);
    }
    estado.tagsPessoas[normalizarNome(nome)] = reg;
  }
  if (blocos.has('PvP')) {
    const pv = { contractor: true, fora: {}, tiers: {}, rides: 0 };
    const chave = (n) => (normalizarNome(n) === 'contractor' ? 'contractor' : 'm:' + normalizarNome(n));
    for (const l of blocos.get('PvP')) {
      const m = /^([^:]+):\s*(.*)$/.exec(l);
      if (!m) continue;
      const v = m[2].trim();
      if (m[1] === 'Contractor no séquito') pv.contractor = !/^n[ãa]o$/i.test(v);
      else if (m[1] === 'Fora da luta') for (const n of v.split(';')) { if (n.trim()) pv.fora[chave(n.trim())] = true; }
      else if (m[1] === 'Tier efetivo') for (const par of v.split(';')) {
        const mm = /^(.*?)\s*=\s*(\S+)$/.exec(par.trim());
        if (mm && normalizarTier(mm[2]) != null) pv.tiers[chave(mm[1])] = normalizarTier(mm[2]);
      }
      else if (m[1] === 'Scanned Rides') pv.rides = Math.max(0, parseInt(v, 10) || 0);
    }
    estado.pvp = pv;
  }
  for (const l of blocos.get('Specific credit modifiers') || []) {
    if (!l.startsWith('- ')) continue;
    const c = camposDe(l);
    const aj = { descricao: c.nome, valor: numero(c.valor) || 0 };
    if (numero(c.img)) aj.img = numero(c.img);
    if (c.troca != null) aj.troca = true;
    estado.ajustes.push(aj);
  }
  if (estado.desconhecidas.length === 0) delete estado.desconhecidas;
  return { estado, avisos };
}

function sumDescontosManuais() {
  return 0;
}

// Importa, recalcula e compara com o texto de entrada. `diferencas` lista as linhas que mudaram.
export function importarEConferir(texto, dados) {
  const { estado, avisos } = importarTexto(texto, dados);
  const recalculado = exportarTexto(estado, dados);
  const diferencas = [];
  const norm = (t) =>
    String(t)
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .filter((l) => !l.startsWith('Builder:') && l.trim() !== '');
  const a = secaoSemAvisos(norm(texto));
  const b = secaoSemAvisos(norm(recalculado));
  const max = Math.max(a.length, b.length);
  for (let k = 0; k < max; k++) {
    if (a[k] !== b[k]) diferencas.push({ texto: a[k] || '', recalculado: b[k] || '' });
  }
  for (const d of diferencas) {
    avisos.push({
      etiqueta: 'AVISO',
      texto: 'Linha diferente do recalculado: "' + d.texto + '" passou a "' + d.recalculado + '". O Builder usa o recalculado.',
    });
  }
  return { estado, avisos, diferencas, texto: recalculado };
}

function secaoSemAvisos(linhas) {
  const k = linhas.indexOf('## Avisos');
  return k < 0 ? linhas : linhas.slice(0, k);
}
