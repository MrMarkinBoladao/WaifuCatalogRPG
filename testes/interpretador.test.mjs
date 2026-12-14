import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { dados } from './ajuda.mjs';
import { raiz } from '../ferramentas/dados.mjs';
import { TAGS_DE_LUGAR } from '../ferramentas/validar.mjs';
import { TIPOS_DE_TESTE } from '../fonte/regras.js';
import {
  normalizarTextoLivre,
  interpretarTexto,
  conferirInterpretacao,
  validarDadosDoInterpretador,
  provedoresDeInterpretacao,
  registrarProvedor,
  removerProvedor,
  interpretarComProvedores,
  ACOES_DO_INTERPRETADOR,
  TELAS_DO_INTERPRETADOR,
  EFEITOS_DE_IMPROVISO,
} from '../fonte/interpretador.js';

const lexico = dados.jogo.interpretador;

function lugaresDe(mundo) {
  const m = dados.jogo.mundos.find((x) => x.id === mundo);
  return m.lugares.map((l) => ({ id: l.id, nome: l.nome, tags: l.tags || [] }));
}

const SEQUITO = [
  { chave: 'c-wiz', nome: 'Wiz', ativo: true, tags: [] },
  { chave: 'c-yunyun', nome: 'Yunyun', ativo: true, tags: [] },
  { chave: 'c-megumin', nome: 'Megumin', ativo: false, tags: [] },
  { chave: 'c-darkness', nome: 'Darkness', apelidos: ['Lalatina'], ativo: true, tags: [] },
];

function contextoDaBase(extra = {}) {
  return {
    tela: 'base',
    lugarAtual: 'axel',
    lugares: lugaresDe('konosuba'),
    sequito: SEQUITO,
    pessoasAqui: ['Luna'],
    escolhas: [],
    podeSeguirHistoria: true,
    missoes: [{ id: 'limpeza-dos-esgotos', titulo: 'Limpeza dos esgotos' }],
    ...extra,
  };
}

const ESCOLHAS = [
  { indice: 0, texto: 'Enfrentar os bandidos de frente', teste: { tipo: 'combate', nome: 'Combate', chance: 0.55 } },
  { indice: 1, texto: 'Esconder-se atrás das caixas e ouvir', teste: { tipo: 'furtivo', nome: 'Furtivo', chance: 0.64 } },
  { indice: 2, texto: 'Convencer o líder a ir embora', teste: { tipo: 'social', nome: 'Social · Lógica', chance: 0.4 } },
];

function contextoDaCena(escolhas = ESCOLHAS) {
  return { ...contextoDaBase(), tela: 'cena', escolhas };
}

// Ações do combate como a tela as mostra: as básicas e habilidades de verdade (dados/efeitos/acoes.json).
function contextoDoCombate() {
  const acoes = dados.jogo.acoes.acoes;
  return {
    ...contextoDaBase(),
    tela: 'combate',
    acoesDeCombate: [
      { id: 'atacar', nome: 'Atacar' },
      { id: 'drenar', nome: acoes.drenar.nome },
      { id: 'veneno', nome: acoes.veneno.nome },
      { id: 'defender', nome: 'Defender' },
      { id: 'capturar', nome: 'Capturar' },
      { id: 'fugir', nome: 'Fugir' },
    ],
    alvosDeCombate: [
      { indice: 3, nome: 'Goblin A', pv: 12 },
      { indice: 4, nome: 'Goblin B', pv: 4 },
      { indice: 5, nome: 'Ogro', pv: 60 },
      { indice: 6, nome: 'Bandido', pv: 0 },
    ],
  };
}

const todosOsResultados = [];

function interpretar(texto, contexto) {
  const r = interpretarTexto(texto, contexto, lexico);
  todosOsResultados.push({ texto, contexto, r });
  return r;
}

function primeira(texto, contexto) {
  const r = interpretar(texto, contexto);
  assert.ok(r.opcoes.length, 'sem opções para: ' + texto);
  return r.opcoes[0];
}

function esperar(texto, contexto, acao, params = {}) {
  const o = primeira(texto, contexto);
  assert.equal(o.acao, acao, texto + ' → ' + JSON.stringify(o));
  for (const [k, v] of Object.entries(params)) assert.deepEqual(o.params[k], v, texto + ' → ' + k + ' em ' + JSON.stringify(o));
  return o;
}

// ---------------------------------------------------------------------------

test('o arquivo de dados é válido (intenções, tipos de teste, tags, efeitos de improviso)', () => {
  const abordagens = Object.keys(dados.jogo.personalidades.abordagens);
  const erros = validarDadosDoInterpretador(lexico, { tagsDeLugar: TAGS_DE_LUGAR, abordagens });
  assert.deepEqual(erros, []);
  // Todo tipo de teste e toda tag usada em algum mapa têm improviso.
  const tipos = new Set(lexico.improvisos.map((m) => m.tipo));
  for (const t of Object.keys(TIPOS_DE_TESTE)) assert.ok(tipos.has(t), 'sem improviso de ' + t);
  const tagsComImproviso = new Set(lexico.improvisos.flatMap((m) => m.tags));
  const tagsDosMapas = new Set(dados.jogo.mundos.flatMap((m) => m.lugares.flatMap((l) => l.tags || [])));
  for (const t of tagsDosMapas) assert.ok(tagsComImproviso.has(t), 'sem improviso para a tag ' + t);
  // Os efeitos usados estão na lista documentada.
  for (const m of lexico.improvisos) assert.ok(EFEITOS_DE_IMPROVISO[Object.keys(m.efeito)[0]], m.id);
});

test('o validador pega erro de dados', () => {
  const ruim = JSON.parse(JSON.stringify(lexico));
  ruim.improvisos.push({ id: 'x', tipo: 'nada', tags: ['lua'], nome: 'X', texto: '{fulano}', sucesso: 's', falha: 'f', dificuldade: 9, efeito: { capturar: 'alvo' } });
  delete ruim.intencoes.treinar;
  const erros = validarDadosDoInterpretador(ruim, { tagsDeLugar: TAGS_DE_LUGAR });
  for (const trecho of ['intenção treinar', 'tipo de teste desconhecido', 'tag de lugar desconhecida lua', 'marcador desconhecido {fulano}', 'efeito desconhecido']) {
    assert.ok(erros.some((e) => e.includes(trecho)), 'faltou: ' + trecho + '\n' + erros.join('\n'));
  }
});

test('normalizarTextoLivre: minúsculas, sem acento, sem pontuação, contrações', () => {
  assert.equal(normalizarTextoLivre('Vou PRO Mercado!!'), 'vou para o mercado');
  assert.equal(normalizarTextoLivre('Ir pra Ação, já?'), 'ir para acao ja');
  assert.equal(normalizarTextoLivre('  esconder-se   atrás  '), 'esconder se atras');
  assert.equal(normalizarTextoLivre('vc tb q falar c/ ela'), 'voce tambem que falar c ela');
  assert.equal(normalizarTextoLivre(null), '');
});

test('o interpretador aceita o objeto de dados inteiro e devolve o formato combinado', () => {
  const r = interpretarTexto('explorar', contextoDaBase(), dados);
  assert.equal(r.texto, 'explorar');
  assert.equal(r.normalizado, 'explorar');
  assert.equal(typeof r.ambiguo, 'boolean');
  assert.equal(r.entendido, true);
  const o = r.opcoes[0];
  for (const k of ['acao', 'params', 'rotulo', 'explicacao', 'confianca', 'irreversivel']) assert.ok(k in o, k);
});

// ---------------------------------------------------------------------------
// Base: cada intenção

test('base: explorar, descansar, treinar, seguir a história', () => {
  const c = contextoDaBase();
  esperar('explorar', c, 'explorar');
  esperar('vamos dar uma volta por aí', c, 'explorar');
  esperar('quero vasculhar a cidade', c, 'explorar');
  esperar('descansar até amanhã', c, 'descansar', { ate: 'amanha' });
  esperar('vou dormir', c, 'descansar');
  esperar('descanssar', c, 'descansar'); // erro de digitação
  const noite = esperar('esperar até a noite', c, 'descansar', { ate: 'noite' });
  assert.match(noite.explicacao, /manhã seguinte/);
  esperar('treinar', c, 'treinar');
  esperar('bora malhar um pouco', c, 'treinar');
  esperar('seguir a história', c, 'seguirHistoria');
  esperar('próximo capítulo', c, 'seguirHistoria');
});

test('base: seguir a história quando ela não continua aqui fica indisponível', () => {
  const r = interpretar('continuar a historia', contextoDaBase({ podeSeguirHistoria: false }));
  assert.equal(r.opcoes[0].acao, 'seguirHistoria');
  assert.equal(r.opcoes[0].indisponivel, true);
  assert.equal(r.entendido, false);
});

test('base: abrir telas, resumo, ajuda e missão pelo título', () => {
  const c = contextoDaBase();
  esperar('mostra o diário', c, 'abrir', { tela: 'diario' });
  esperar('abre o mapa', c, 'abrir', { tela: 'mapa' });
  esperar('quero ver o séquito', c, 'abrir', { tela: 'sequito' });
  esperar('ver as missões', c, 'abrir', { tela: 'missoes' });
  esperar('abre a mochila', c, 'abrir', { tela: 'inventario' });
  esperar('enciclopedia', c, 'abrir', { tela: 'enciclopedia' });
  esperar('configurações', c, 'abrir', { tela: 'configuracoes' });
  esperar('resumo', c, 'resumo');
  esperar('como estamos?', c, 'resumo');
  esperar('o que posso fazer?', c, 'ajuda');
  esperar('missão da limpeza dos esgotos', c, 'abrir', { tela: 'missoes', missao: 'limpeza-dos-esgotos' });
});

test('base: ir para um lugar pelo nome, com e sem acento, com artigo e com erro de digitação', () => {
  const c = contextoDaBase();
  esperar('ir pra guilda', c, 'ir', { lugar: 'guilda-de-axel' });
  esperar('vamos pros Campos de Axel', c, 'ir', { lugar: 'campos' });
  esperar('ir pra masmora de keele', c, 'ir', { lugar: 'masmorra-de-keele' });
  esperar('vou até o castelo', c, 'ir', { lugar: 'castelo' });
  const t = contextoDaBase({ lugarAtual: 'vila-humana', lugares: lugaresDe('touhou') });
  esperar('ir para o Santuário Hakurei', t, 'ir', { lugar: 'santuario-hakurei' });
  esperar('ir para o santuario hakurei', t, 'ir', { lugar: 'santuario-hakurei' });
  esperar('vamos pra mansao scarlett', t, 'ir', { lugar: 'mansao-scarlet' });
  esperar('ir ao lago da nevoa', t, 'ir', { lugar: 'lago-da-nevoa' });
  esperar('seguir para o bambuzal', t, 'ir', { lugar: 'bambuzal' });
});

test('base: lugar por tag ("ir pro mercado") e o lugar onde o grupo já está', () => {
  // Em Axel já há mercado: não propõe ir para Axel, propõe explorar aqui.
  const aqui = esperar('ir pro mercado', contextoDaBase(), 'explorar');
  assert.match(aqui.explicacao, /já está em Axel/);
  // Nos Campos, o mercado é Axel.
  esperar('ir pro mercado', contextoDaBase({ lugarAtual: 'campos' }), 'ir', { lugar: 'axel' });
  esperar('vamos pra taverna', contextoDaBase({ lugarAtual: 'castelo' }), 'ir');
  // "ir" sem destino: abre o mapa.
  esperar('ir', contextoDaBase(), 'abrir', { tela: 'mapa' });
});

test('base: conversar com alguém do séquito por nome, apelido ou nome parcial, com assunto', () => {
  const c = contextoDaBase();
  esperar('conversar com a Yunyun sobre a irmã dela', c, 'conversar', { chave: 'c-yunyun', assunto: 'a irmã dela' });
  esperar('falar com a yun', c, 'conversar', { chave: 'c-yunyun' });
  esperar('bater um papo com a Lalatina', c, 'conversar', { chave: 'c-darkness' });
  esperar('trocar ideia com a megu', c, 'conversar', { chave: 'c-megumin' });
  esperar('conversa com a Wizz', c, 'conversar', { chave: 'c-wiz' }); // erro de digitação
  // Sem nome: várias pessoas, ambíguo.
  const r = interpretar('conversar', c);
  assert.equal(r.ambiguo, true);
  assert.ok(r.opcoes.filter((o) => o.acao === 'conversar').length >= 2);
});

test('base: sem intenção conhecida, improvisa com o tipo de teste do sinônimo', () => {
  const c = contextoDaBase();
  const esconder = esperar('vou me esconder atrás das caixas e ouvir a conversa', c, 'improvisar', { tipo: 'furtivo' });
  assert.equal(esconder.params.modelo, 'furtivo-ouvir-conversas'); // Axel tem taverna e mercado
  assert.match(esconder.explicacao, /teste Furtivo/);
  const wiz = esperar('pede pra Wiz usar magia na porta', c, 'improvisar', { tipo: 'mistico', companion: 'c-wiz' });
  assert.equal(wiz.params.modelo, 'mistico-abrir-passagem');
  esperar('tentar convencer o guarda a deixar a gente passar', c, 'improvisar', { tipo: 'social' });
  esperar('quero intimidar o comerciante', c, 'improvisar', { tipo: 'social', abordagem: 'pressao' });
  esperar('consertar a carroça quebrada', c, 'improvisar', { tipo: 'tecnico' });
  esperar('investigar o que aconteceu', c, 'improvisar', { tipo: 'mental' });
  esperar('organizar a papelada do grupo', c, 'improvisar', { tipo: 'administrativo' });
  esperar('escalar o muro', c, 'improvisar', { tipo: 'fisico' });
  esperar('seguir os rastros', contextoDaBase({ lugarAtual: 'campos' }), 'improvisar', { tipo: 'exploracao' });
  esperar('desafiar alguém para um duelo', c, 'improvisar', { tipo: 'combate' });
  // Pessoa que está aqui, mas não no séquito: tentativa social com ela.
  esperar('conversar com a Luna', c, 'improvisar', { tipo: 'social', pessoa: 'Luna' });
});

test('base: o improviso combina com as tags do lugar', () => {
  const modelo = (texto, lugarAtual) => esperar(texto, contextoDaBase({ lugarAtual }), 'improvisar').params.modelo;
  const tags = (id) => lugaresDe('konosuba').find((l) => l.id === id).tags;
  for (const [texto, lugar] of [
    ['quero ouvir os boatos', 'axel'],
    ['seguir os rastros', 'campos'],
    ['decifrar os símbolos', 'masmorra-de-keele'],
    ['usar magia nas inscrições', 'castelo'],
    ['procurar um caminho', 'masmorra-de-keele'],
    ['vou me esconder nas sombras', 'campos'],
  ]) {
    const id = modelo(texto, lugar);
    const m = lexico.improvisos.find((x) => x.id === id);
    assert.ok(m.tags.length === 0 || m.tags.some((t) => tags(lugar).includes(t)), texto + ' em ' + lugar + ' → ' + id);
  }
  assert.equal(modelo('quero ouvir os boatos', 'axel'), 'social-boatos');
  assert.equal(modelo('seguir os rastros', 'campos'), 'exploracao-rastros');
  assert.equal(modelo('procurar um caminho', 'masmorra-de-keele'), 'exploracao-mapear');
  // A mesma tentativa num lugar sem a tag cai no modelo genérico do tipo.
  assert.equal(modelo('quero ouvir os boatos', 'castelo'), 'social-puxar-conversa');
});

test('base: frase sem sentido não é entendida e só sugere a ajuda', () => {
  for (const t of ['asdf qwerty zzz', 'banana azul de quinta', '???']) {
    const r = interpretar(t, contextoDaBase());
    assert.equal(r.entendido, false, t);
    assert.ok(r.opcoes.every((o) => o.acao === 'ajuda' || o.confianca < 0.35), t);
  }
  const vazio = interpretar('   ', contextoDaBase());
  assert.equal(vazio.entendido, false);
  assert.deepEqual(vazio.opcoes, []);
});

// ---------------------------------------------------------------------------
// Cena

test('cena: acha a escolha certa entre três', () => {
  const c = contextoDaCena();
  esperar('vou me esconder e escutar o que eles dizem', c, 'escolha', { indice: 1 });
  esperar('ficar escondido ouvindo', c, 'escolha', { indice: 1 });
  esperar('partir pra cima deles', c, 'escolha', { indice: 0 });
  esperar('lutar com os bandidos', c, 'escolha', { indice: 0 });
  esperar('tentar convencer o chefe com argumentos', c, 'escolha', { indice: 2 });
  esperar('opção 2', c, 'escolha', { indice: 1 });
  esperar('a terceira', c, 'escolha', { indice: 2 });
  const o = esperar('a última', c, 'escolha', { indice: 2 });
  assert.equal(o.explicacao, 'Escolha: “Convencer o líder a ir embora” — teste Social · Lógica, 40% de chance.');
  assert.equal(o.irreversivel, true);
  const f = primeira('esconder', c);
  assert.equal(f.explicacao, 'Escolha: “Esconder-se atrás das caixas e ouvir” — teste Furtivo, 64% de chance.');
});

test('cena: a companion citada e a abordagem de persuasão pesam', () => {
  const escolhas = [
    { indice: 0, texto: 'Deixar Wiz tentar abrir o selo', teste: { tipo: 'mistico', nome: 'Místico', chance: 0.7 } },
    { indice: 2, texto: 'Arrombar a porta', teste: { tipo: 'fisico', nome: 'Físico', chance: 0.5 } },
    { indice: 3, texto: 'Pedir com jeitinho', teste: { tipo: 'social', nome: 'Social · Charme', chance: 0.6 } },
    { indice: 4, texto: 'Pedir com firmeza', teste: { tipo: 'social', nome: 'Social · Pressão', chance: 0.3 } },
  ];
  const c = contextoDaCena(escolhas);
  esperar('pede pra wiz cuidar disso', c, 'escolha', { indice: 0 });
  esperar('elogiar e sorrir', c, 'escolha', { indice: 3 });
  esperar('ameaçar o porteiro', c, 'escolha', { indice: 4 });
  esperar('derrubar a porta na força bruta', c, 'escolha', { indice: 2 });
});

test('cena: ambiguidade quando duas escolhas servem igual', () => {
  const escolhas = [
    { indice: 0, texto: 'Esconder-se no telhado', teste: { tipo: 'furtivo', nome: 'Furtivo', chance: 0.5 } },
    { indice: 1, texto: 'Esconder-se no porão', teste: { tipo: 'furtivo', nome: 'Furtivo', chance: 0.6 } },
    { indice: 2, texto: 'Ir embora' },
  ];
  const r = interpretar('quero me esconder', contextoDaCena(escolhas));
  assert.equal(r.entendido, true);
  assert.equal(r.ambiguo, true);
  assert.deepEqual(
    r.opcoes.slice(0, 2).map((o) => o.params.indice).sort(),
    [0, 1],
  );
});

test('cena: sem escolha que sirva, diz que não entendeu e sugere só escolhas que existem', () => {
  const r = interpretar('fazer um bolo de chocolate', contextoDaCena());
  assert.equal(r.entendido, false);
  const escolhas = r.opcoes.filter((o) => o.acao === 'escolha');
  assert.ok(escolhas.length >= 1 && escolhas.length <= 3);
  for (const o of escolhas) {
    assert.ok(ESCOLHAS.some((e) => e.indice === o.params.indice));
    assert.match(o.explicacao, /^Não entendi bem/);
  }
  // Na cena, abrir telas ainda vale; ações da base não.
  esperar('abre o diário', contextoDaCena(), 'abrir', { tela: 'diario' });
  assert.ok(!interpretar('explorar', contextoDaCena()).opcoes.some((o) => o.acao === 'explorar'));
});

test('cena: o texto de cada escolha real (dados/situacoes) leva à própria escolha', () => {
  let total = 0;
  let certas = 0;
  for (const s of dados.jogo.situacoes) {
    const escolhas = (s.escolhas || []).map((e, indice) => ({
      indice,
      texto: [].concat(e.texto).join(' ').replace(/\{companion\}/g, 'Wiz').replace(/\{[^}]+\}/g, 'Fulano'),
      teste: e.teste ? { tipo: e.teste.tipo, nome: TIPOS_DE_TESTE[e.teste.tipo].nome, chance: 0.5 } : undefined,
    }));
    if (escolhas.length < 2) continue;
    const c = { tela: 'cena', escolhas, sequito: SEQUITO };
    for (const e of escolhas) {
      total++;
      const o = interpretarTexto(e.texto, c, lexico).opcoes[0];
      if (o && o.acao === 'escolha' && o.params.indice === e.indice) certas++;
      for (const x of interpretarTexto(e.texto, c, lexico).opcoes) if (x.acao === 'escolha') assert.ok(x.params.indice < escolhas.length);
    }
  }
  assert.ok(total > 300);
  assert.ok(certas / total >= 0.97, certas + ' de ' + total);
});

// ---------------------------------------------------------------------------
// Combate

test('combate: ação e alvo por nome, "o maior", "o mais fraco" e posição', () => {
  const c = contextoDoCombate();
  esperar('atacar o maior', c, 'combate', { acao: 'atacar', alvo: 5 });
  esperar('bater no mais fraco', c, 'combate', { acao: 'atacar', alvo: 4 });
  esperar('ataca o goblin a', c, 'combate', { acao: 'atacar', alvo: 3 });
  esperar('ataca o primeiro', c, 'combate', { acao: 'atacar', alvo: 3 });
  esperar('usar drenar no goblin b', c, 'combate', { acao: 'drenar', alvo: 4 });
  esperar('veneno no ogro', c, 'combate', { acao: 'veneno', alvo: 5 });
  const cap = esperar('capturar o ogro', c, 'combate', { acao: 'capturar', alvo: 5 });
  assert.equal(cap.irreversivel, true);
  esperar('me defendo', c, 'combate', { acao: 'defender' });
  esperar('fugir!', c, 'combate', { acao: 'fugir' });
  esperar('vamos dar o fora daqui', c, 'combate', { acao: 'fugir' });
  esperar('luta no automático', c, 'combate', { acao: 'automatico' });
  // Alvo caído não é alvo.
  const r = interpretar('atacar o bandido', c);
  assert.ok(r.opcoes.every((o) => o.params.alvo !== 6));
  // Ação que não está na lista não é proposta.
  const sem = { ...c, acoesDeCombate: c.acoesDeCombate.filter((a) => a.id !== 'capturar') };
  assert.ok(!interpretar('capturar o ogro', sem).opcoes.some((o) => o.params.acao === 'capturar'));
});

test('combate: "usar habilidade" sem nome fica ambíguo entre as habilidades', () => {
  const r = interpretar('usar uma habilidade', contextoDoCombate());
  assert.equal(r.ambiguo, true);
  assert.deepEqual(r.opcoes.slice(0, 2).map((o) => o.params.acao).sort(), ['drenar', 'veneno']);
});

test('combate: frase sem sentido não é entendida', () => {
  const r = interpretar('xyz blah', contextoDoCombate());
  assert.equal(r.entendido, false);
});

// ---------------------------------------------------------------------------
// Invariantes de tudo o que foi interpretado acima

test('nenhum resultado aponta para escolha, lugar, pessoa, alvo ou modelo que não existe', () => {
  assert.ok(todosOsResultados.length >= 40, 'frases testadas: ' + todosOsResultados.length);
  const modelos = new Set(lexico.improvisos.map((m) => m.id));
  for (const { texto, contexto: c, r } of todosOsResultados) {
    const confs = r.opcoes.map((o) => o.confianca);
    assert.deepEqual(confs, [...confs].sort((a, b) => b - a), 'ordem: ' + texto);
    for (const o of r.opcoes) {
      const onde = texto + ' → ' + JSON.stringify(o);
      assert.ok(ACOES_DO_INTERPRETADOR.includes(o.acao), onde);
      assert.ok(o.confianca >= 0 && o.confianca <= 1, onde);
      assert.equal(typeof o.rotulo, 'string', onde);
      assert.ok(o.explicacao.length > 0, onde);
      const p = o.params;
      if (o.acao === 'escolha') assert.ok((c.escolhas || []).some((e) => e.indice === p.indice), onde);
      if (o.acao === 'ir') assert.ok(c.lugares.some((l) => l.id === p.lugar) && p.lugar !== c.lugarAtual, onde);
      if (o.acao === 'conversar') assert.ok(c.sequito.some((x) => x.chave === p.chave), onde);
      if (o.acao === 'abrir') assert.ok(p.tela in TELAS_DO_INTERPRETADOR, onde);
      if (o.acao === 'improvisar') {
        assert.ok(modelos.has(p.modelo) && TIPOS_DE_TESTE[p.tipo], onde);
        if (p.companion) assert.ok(c.sequito.some((x) => x.chave === p.companion && x.ativo !== false), onde);
        if (p.pessoa) assert.ok(c.pessoasAqui.includes(p.pessoa), onde);
      }
      if (o.acao === 'combate') {
        assert.ok(p.acao === 'automatico' || c.acoesDeCombate.some((a) => a.id === p.acao), onde);
        if (p.alvo !== undefined) assert.ok(c.alvosDeCombate.some((a) => a.indice === p.alvo && a.pv > 0), onde);
      }
    }
    // O que o local devolve passa inteiro pela conferência.
    assert.equal(conferirInterpretacao(r, c, lexico).opcoes.length, r.opcoes.length, 'conferência: ' + texto);
  }
});

// ---------------------------------------------------------------------------
// Provedores

test('provedores: o local é o padrão; um externo só vale se o jogador ligar, e é conferido', async () => {
  assert.equal(provedoresDeInterpretacao[0].id, 'local');
  assert.throws(() => removerProvedor('local'));
  assert.throws(() => registrarProvedor({ id: 'local', interpretar() {} }));
  assert.throws(() => registrarProvedor({ id: 'sem-funcao' }));
  let chamadas = 0;
  let recebido = null;
  registrarProvedor({
    id: 'teste-externo',
    nome: 'Provedor de teste',
    local: false,
    async interpretar(texto, contexto) {
      chamadas++;
      recebido = contexto;
      return {
        entendido: true,
        opcoes: [
          { acao: 'escolha', params: { indice: 9 }, rotulo: 'Inventada', explicacao: 'x', confianca: 0.99 },
          { acao: 'ir', params: { lugar: 'atlantida' }, rotulo: 'Inventado', explicacao: 'x', confianca: 0.98 },
          { acao: 'sacar', params: {}, rotulo: 'Desconhecida', explicacao: 'x', confianca: 0.97 },
          { acao: 'escolha', params: { indice: 2 }, rotulo: 'Convencer', explicacao: 'Escolha 2', confianca: 0.8 },
        ],
      };
    },
  });
  try {
    const c = contextoDaCena();
    const padrao = await interpretarComProvedores('opção 2', c, lexico);
    assert.equal(padrao.provedor, 'local');
    assert.equal(chamadas, 0);
    const ligado = await interpretarComProvedores('opção 2', { ...c, build: 'segredo' }, lexico, { permitidos: ['teste-externo'] });
    assert.equal(chamadas, 1);
    assert.equal(ligado.provedor, 'teste-externo');
    assert.deepEqual(ligado.opcoes.map((o) => o.params.indice), [2]);
    assert.equal(ligado.opcoes[0].irreversivel, true);
    assert.equal(recebido.build, undefined, 'o provedor não recebe nada além do contexto documentado');
  } finally {
    removerProvedor('teste-externo');
  }
  // Provedor que falha: vale o local.
  registrarProvedor({ id: 'teste-quebrado', local: false, interpretar: () => Promise.reject(new Error('fora do ar')) });
  try {
    const r = await interpretarComProvedores('explorar', contextoDaBase(), lexico, { permitidos: ['teste-quebrado'] });
    assert.equal(r.provedor, 'local');
    assert.equal(r.opcoes[0].acao, 'explorar');
  } finally {
    removerProvedor('teste-quebrado');
  }
  assert.deepEqual(provedoresDeInterpretacao.map((p) => p.id), ['local']);
});

test('o interpretador não tem código de rede nem chave de API', () => {
  const src = readFileSync(join(raiz, 'fonte', 'interpretador.js'), 'utf8');
  assert.doesNotMatch(src, /\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|https?:\/\/|api[_-]?key/i);
});
