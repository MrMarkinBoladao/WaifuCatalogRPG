// A interface com um DOM de mentira: desenha cada aba e toca os botões que aparecem, conferindo que
// nada quebra e que a conversa da aventura anda. Não substitui olhar a
// página num navegador de verdade (layout, celular), só pega erros de lógica da tela.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dados as base, textoDaBuild } from './ajuda.mjs';
import { iniciarInterface } from '../fonte/interface.js';

// Como no montar: a página traz as builds de exemplo.
const dados = { ...base, exemplos: ['one-piece'].map((id) => ({ id, texto: textoDaBuild(id) })) };

function elementoFalso(id = '') {
  const classes = new Set();
  const ouvintes = {};
  return {
    id,
    innerHTML: '',
    textContent: '',
    hidden: false,
    value: '',
    dataset: {},
    style: { setProperty() {}, removeProperty() {} },
    scrollTop: 0,
    scrollHeight: 0,
    classList: {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
      toggle: (c) => (classes.has(c) ? classes.delete(c) : classes.add(c)),
      contains: (c) => classes.has(c),
    },
    ouvintes,
    addEventListener(tipo, f) {
      (ouvintes[tipo] = ouvintes[tipo] || []).push(f);
    },
    querySelector: () => null,
    querySelectorAll: () => [],
    scrollIntoView() {},
    appendChild() {},
    remove() {},
    focus() {},
    setSelectionRange() {},
    select() {},
  };
}

function montarPaginaFalsa() {
  const fixos = Object.fromEntries(['app', 'topo', 'tela', 'abas', 'aviso', 'painel', 'folha', 'veu'].map((id) => [id, elementoFalso(id)]));
  const avulsos = {};
  const doc = {
    documentElement: elementoFalso('html'),
    createElement: () => elementoFalso(),
    getElementById(id) {
      if (fixos[id]) return fixos[id];
      // Elementos de dentro da tela só existem se o HTML desenhado tem esse id.
      if (!fixos.tela.innerHTML.includes('id="' + id + '"')) return null;
      return (avulsos[id] = avulsos[id] || elementoFalso(id));
    },
  };
  const guardado = new Map();
  globalThis.window = {
    localStorage: { getItem: (k) => (guardado.has(k) ? guardado.get(k) : null), setItem: (k, v) => guardado.set(k, String(v)), removeItem: (k) => guardado.delete(k) },
    scrollTo() {},
    scrollBy() {},
    matchMedia: () => ({ matches: false }),
    confirm: () => true,
  };
  return { doc, el: fixos, avulsos, guardado };
}

// Botões da tela desenhada: data-acao e os outros data-*.
function botoes(html) {
  const out = [];
  for (const m of html.matchAll(/<(?:button|g)\b([^>]*)>/g)) {
    const attrs = m[1];
    if (/\sdisabled\b/.test(attrs)) continue;
    const dataset = {};
    for (const a of attrs.matchAll(/data-([a-z-]+)="([^"]*)"/g)) dataset[a[1].replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = a[2].replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
    if (dataset.acao || dataset.aba) out.push(dataset);
  }
  return out;
}

async function tocar(el, dataset) {
  const alvo = { disabled: false, dataset };
  const ev = { target: { closest: (sel) => (sel === '[data-acao]' ? (dataset.acao ? alvo : null) : sel === '[data-aba]' ? (dataset.aba ? alvo : null) : null) } };
  for (const f of el.app.ouvintes.click) await f(ev);
}

async function comecarPartida() {
  const pagina = montarPaginaFalsa();
  const ui = iniciarInterface(pagina.doc, dados);
  assert.match(pagina.el.tela.innerHTML, /Jogue a sua build/);
  const exemplo = botoes(pagina.el.tela.innerHTML).find((b) => b.acao === 'exemplo');
  await tocar(pagina.el, exemplo);
  await tocar(pagina.el, { acao: 'comecar' });
  assert.ok(ui.jogo, 'a partida começou');
  return { pagina, ui };
}

test('a página inicial mostra os mundos com campanha e as builds de exemplo', () => {
  const pagina = montarPaginaFalsa();
  iniciarInterface(pagina.doc, dados);
  assert.match(pagina.el.tela.innerHTML, /mundos-vitrine/);
  assert.match(pagina.el.tela.innerHTML, /One Piece/);
  assert.ok(botoes(pagina.el.tela.innerHTML).some((b) => b.acao === 'exemplo'));
});

test('todas as abas desenham sem erro e sem cartão vazio', async () => {
  const { pagina } = await comecarPartida();
  for (const aba of ['aventura', 'mapa', 'sequito', 'missoes', 'historico', 'diario', 'loja', 'enciclopedia', 'config']) {
    await tocar(pagina.el, { aba });
    const h = pagina.el.tela.innerHTML;
    assert.ok(h.length > 200, aba + ' desenhou');
    assert.doesNotMatch(h, /<div class="cartao[^"]*"><\/div>/, aba + ' sem cartão vazio');
    assert.doesNotMatch(h, /undefined|NaN|\[object Object\]/, aba + ' sem valor quebrado');
  }
  assert.match(pagina.el.painel.innerHTML, /Fios soltos/);
  assert.match(pagina.el.abas.innerHTML, /data-acao="folha"/);
});

test('jogar pela tela: a conversa registra cenas, escolhas e falas, e grava', async () => {
  const { pagina, ui } = await comecarPartida();
  let passos = 0;
  for (let i = 0; i < 80 && passos < 60; i++) {
    const bs = botoes(pagina.el.tela.innerHTML);
    const pref = ['escolher', 'continuar', 'automatico', 'explorar', 'seguir'];
    const b = pref.map((a) => bs.filter((x) => x.acao === a)).find((l) => l.length);
    if (!b) break;
    await tocar(pagina.el, b[i % b.length]);
    passos++;
  }
  const conv = ui.jogo.conversa;
  assert.ok(conv.length >= 5, 'a conversa cresceu: ' + conv.length);
  assert.ok(conv.some((e) => e.tipo === 'cena'));
  assert.ok(conv.some((e) => e.tipo === 'resultado'));
  assert.match(pagina.el.tela.innerHTML, /class="feed"/);
  assert.doesNotMatch(pagina.el.tela.innerHTML, /undefined|NaN|\[object Object\]/);
  // A conversa vai junto na partida gravada.
  const gravada = [...pagina.guardado.entries()].find(([k]) => k.includes(ui.jogo.id));
  assert.ok(gravada && gravada[1].includes('"conversa"'));
});

test('a Aventura não tem mais a caixa de texto livre', async () => {
  const { pagina, ui } = await comecarPartida();
  await tocar(pagina.el, { aba: 'aventura' });
  assert.ok(ui.jogo);
  assert.doesNotMatch(pagina.el.tela.innerHTML, /id="livre"|livre-texto|O que você faz\?/);
  assert.equal(pagina.el.tela.ouvintes.submit, undefined, 'nenhum formulário de texto escutando');
});

test('painel, folha e preferências de leitura', async () => {
  const { pagina, ui } = await comecarPartida();
  await tocar(pagina.el, { acao: 'painel' });
  assert.ok(pagina.el.app.classList.contains('painel-aberto'));
  await tocar(pagina.el, { acao: 'folha' });
  assert.ok(!pagina.el.app.classList.contains('painel-aberto'));
  assert.match(pagina.el.folha.innerHTML, /Enciclopédia/);
  await tocar(pagina.el, { aba: 'config' });
  assert.equal(pagina.el.folha.hidden, true);
  assert.match(pagina.el.tela.innerHTML, /data-pref="digitar"/);
  for (const f of pagina.el.tela.ouvintes.change) f({ target: { dataset: { pref: 'velocidade' }, type: 'select-one', value: 'rapida' } });
  assert.equal(ui.prefs.velocidade, 'rapida');
  assert.match(pagina.guardado.get('wcrpg_preferencias'), /rapida/);
});

test('mapa: viajar por um cartão leva para a Aventura e registra a viagem na conversa', async () => {
  const { pagina, ui } = await comecarPartida();
  for (let i = 0; i < 30 && ui.jogo.cena; i++) {
    const bs = botoes(pagina.el.tela.innerHTML);
    await tocar(pagina.el, bs.find((x) => x.acao === 'continuar') || bs.find((x) => x.acao === 'automatico') || bs.find((x) => x.acao === 'escolher'));
  }
  await tocar(pagina.el, { aba: 'mapa' });
  assert.match(pagina.el.tela.innerHTML, /<svg class="mapa-svg"/);
  const ir = botoes(pagina.el.tela.innerHTML).find((b) => b.acao === 'ir');
  assert.ok(ir, 'há para onde viajar');
  const antes = ui.jogo.conversa.length;
  await tocar(pagina.el, ir);
  assert.equal(ui.tela, 'aventura');
  assert.ok(ui.jogo.conversa.length > antes);
});

test('luta pela tela: agir e escolher alvo até o fim, com a luta na conversa', async () => {
  const { pagina, ui } = await comecarPartida();
  let lutou = false;
  let conjunto = false;
  for (let i = 0; i < 400; i++) {
    const bs = botoes(pagina.el.tela.innerHTML);
    let b;
    const emLuta = ui.jogo.cena && ui.jogo.cena.tipo === 'combate';
    if (emLuta) {
      lutou = true;
      const agir = bs.filter((x) => x.acao === 'agir');
      b = bs.find((x) => x.acao === 'alvo') || agir.find((x) => /conjunt/.test(x.id)) || agir[i % Math.max(1, agir.length)];
      if (b && /conjunt/.test(b.id || '')) conjunto = true;
      if (!b) b = bs.find((x) => x.acao === 'automatico');
    } else {
      if (lutou && !ui.jogo.cena) break;

      b = bs.find((x) => x.acao === 'lutar') || bs.find((x) => x.acao === 'continuar') || bs.find((x) => x.acao === 'escolher') || bs.find((x) => x.acao === 'explorar');
    }
    if (!b) break;
    await tocar(pagina.el, b);
    assert.doesNotMatch(pagina.el.tela.innerHTML, /undefined|NaN|\[object Object\]/);
  }
  assert.ok(lutou, 'houve uma luta');
  assert.ok(ui.jogo.conversa.some((e) => e.tipo === 'luta'), 'a luta entrou na conversa');
});

test('estilo: o botão principal mantém fundo claro dentro de grupos de botões (Continuar legível)', () => {
  const css = readFileSync(new URL('../fonte/estilo.css', import.meta.url), 'utf8');
  assert.match(css, /#app button\.principal\s*\{[^}]*background:[^}]*color:\s*#160f14/);
  // Nenhum outro seletor com id pinta o fundo de botões e passaria por cima do principal.
  for (const m of css.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    const sel = m[1].trim();
    if (!/background/.test(m[2]) || sel.includes('principal')) continue;
    for (const parte of sel.split(',')) if (/#\w/.test(parte) && /button/.test(parte)) assert.ok(/#abas|#folha/.test(parte), 'seletor com id pinta botão: ' + parte);
  }
});

test('loja: comprar uma defense leva dois toques, com o preço já na tela ao abrir', async () => {
  const { pagina, ui } = await comecarPartida();
  // Compra só fora de cena: sai até a base.
  await tocar(pagina.el, { aba: 'aventura' });
  for (let i = 0; i < 30 && ui.jogo.cena; i++) {
    const bs = botoes(pagina.el.tela.innerHTML);
    await tocar(pagina.el, bs.find((x) => x.acao === 'continuar') || bs.find((x) => x.acao === 'automatico') || bs.find((x) => x.acao === 'escolher'));
  }
  assert.equal(ui.jogo.cena, null);
  await tocar(pagina.el, { aba: 'loja' });
  for (const f of pagina.el.tela.ouvintes.change) f({ target: { id: 'loja-cat', value: 'defenses', dataset: {} } });
  const h = pagina.el.tela.innerHTML;
  assert.doesNotMatch(h, /Ver preço|data-acao="ver-preco"/, 'sem o passo separado de ver o preço');
  const itens = botoes(h).filter((b) => b.acao === 'abrir-opcao');
  assert.ok(itens.length, 'a lista de defenses tem itens para tocar');
  const compras = ui.jogo.build.compras.length;
  let comprou = false;
  for (const item of itens) {
    await tocar(pagina.el, item); // toque 1: abre com o preço calculado
    const aberto = pagina.el.tela.innerHTML;
    assert.match(aberto, /Custa <span class="preco">|class="erro"/, 'o preço ou o motivo aparece sem outro toque');
    const comprar = botoes(aberto).find((b) => b.acao === 'comprar');
    if (!comprar) continue;
    assert.match(aberto, /Comprar por \d+/);
    await tocar(pagina.el, comprar); // toque 2: compra
    comprou = true;
    break;
  }
  assert.ok(comprou, 'alguma defense coube no saldo');
  assert.equal(ui.jogo.build.compras.length, compras + 1);
  assert.match(pagina.el.aviso.textContent || pagina.el.aviso.innerHTML, /Comprado por \d+ créditos/);
});

test('a Aventura mostra só a vez atual; o que veio antes vai para o Histórico', async () => {
  const { pagina, ui } = await comecarPartida();
  await tocar(pagina.el, { aba: 'aventura' });
  // Joga até a conversa ter várias vezes.
  for (let i = 0; i < 40 && ui.jogo.conversa.length < 8; i++) {
    const bs = botoes(pagina.el.tela.innerHTML);
    const b = ['escolher', 'continuar', 'automatico', 'explorar'].map((a) => bs.find((x) => x.acao === a)).find(Boolean);
    if (!b) break;
    await tocar(pagina.el, b);
  }
  const todas = ui.jogo.conversa;
  assert.ok(todas.length >= 4, 'a conversa cresceu: ' + todas.length);
  const h = pagina.el.tela.innerHTML;
  assert.ok(ui.inicioDaVez > 0, 'a vez atual começa depois das primeiras entradas');
  assert.ok(todas.filter((e) => e.n > ui.inicioDaVez).length < todas.length, 'a Aventura não mostra a conversa inteira');
  assert.doesNotMatch(h, /A jornada começa/, 'o aviso do começo já saiu da Aventura');
  assert.match(h, /data-aba="historico"/, 'há um atalho para o Histórico');
  // O Histórico tem tudo, do mais recente para o mais antigo.
  await tocar(pagina.el, { aba: 'historico' });
  const hist = pagina.el.tela.innerHTML;
  assert.match(hist, /<h1>Histórico<\/h1>/);
  const dias = [...hist.matchAll(/class="marco">Dia (\d+) · ([^<]+)</g)].map((m) => Number(m[1]));
  assert.ok(dias.length >= 1);
  for (let i = 1; i < dias.length; i++) assert.ok(dias[i] <= dias[i - 1], 'períodos do mais recente para o mais antigo');
  assert.doesNotMatch(hist, /data-digitar/, 'sem efeito de digitar no Histórico');
  assert.match(hist, /A jornada começa/, 'o Histórico guarda o começo');
});

test('Ajustes: nome do contractor à mão e modo administrador sem marca de homebrew', async () => {
  const { pagina, ui } = await comecarPartida();
  await tocar(pagina.el, { aba: 'config' });
  let h = pagina.el.tela.innerHTML;
  assert.match(h, /<h3>Nome do contractor<\/h3>/);
  assert.match(h, /<h3>Modo administrador<\/h3>/);
  assert.doesNotMatch(h + pagina.el.topo.innerHTML, /homebrew/i);
  pagina.doc.getElementById('nome-proprio').value = 'Marcos';
  pagina.doc.getElementById('nome-modo').value = 'nome';
  await tocar(pagina.el, { acao: 'nome-salvar' });
  assert.match(pagina.el.topo.innerHTML, /<span class="marca">Marcos<\/span>/);
  assert.equal(ui.jogo.nomeDeTela.nome, 'Marcos');
  // Ligar não pede confirmação nem marca a partida; desligar mantém o que mudou.
  let perguntou = false;
  window.confirm = () => ((perguntou = true), true);
  await tocar(pagina.el, { acao: 'adm-ligar' });
  assert.equal(perguntou, false);
  h = pagina.el.tela.innerHTML;
  assert.match(h, /data-acao="adm-notas"/);
  assert.doesNotMatch(h + pagina.el.topo.innerHTML, /homebrew/i);
  pagina.doc.getElementById('adm-creditos').value = '100';
  await tocar(pagina.el, { acao: 'adm-ajustar' });
  const comAjuste = ui.jogo.build.ajustes.length;
  await tocar(pagina.el, { acao: 'adm-desligar' });
  assert.equal(ui.jogo.build.ajustes.length, comAjuste);
  assert.doesNotMatch(pagina.el.tela.innerHTML + pagina.el.topo.innerHTML, /homebrew/i);
});
