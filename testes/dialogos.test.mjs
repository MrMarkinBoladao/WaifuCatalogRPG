import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe } from './ajuda.mjs';
import { membrosDaPartida } from '../fonte/grupo.js';
import { relacaoDoMembro, lacoEntre, conversar, tracosDe } from '../fonte/relacoes.js';
import { lembrarFato, fazerPromessa } from '../fonte/memoria.js';
import { localAtual } from '../fonte/leitura.js';
import { trocarMarcadores } from '../fonte/textos.js';
import { descansar, lerPartida } from '../fonte/jogo.js';
import { TIPOS_DE_TESTE, DIMENSOES } from '../fonte/regras.js';
import { CATEGORIAS_DE_SITUACAO } from '../fonte/diretor.js';
import {
  humorDaCompanion, falaDoSequito, quemComenta, conversaEntreCompanions, lembrancaDoSequito, etapaDeArco, falaDeConversa,
  MOMENTOS_DO_SEQUITO, SUBCHAVE_DO_MOMENTO, SUBCHAVES_DA_LEMBRANCA, HUMORES_DO_SEQUITO, MARCADORES_DO_SEQUITO,
  ESTADOS_DO_LACO_NA_CONVERSA, MAX_FALAS_RECENTES,
} from '../fonte/dialogos.js';

const D = dados.jogo.dialogos;
const TRACOS = Object.keys(dados.jogo.personalidades.tracos);
const membro = (jogo, nome) => membrosDaPartida(jogo, dados).find((m) => m.nome === nome);
const companions = (jogo) => membrosDaPartida(jogo, dados).filter((m) => !m.ehContractor);

// Listas de um nó de traço (lista simples ou { geral, ferida, distante, proxima, neutra }).
function listasDoNo(no) {
  return Array.isArray(no) ? { geral: no } : no;
}

// Todas as falas de um momento: [{ onde, sub, traco, humor, texto }].
function falasDoMomento(momento) {
  const dl = D.momentos[momento];
  const subs = SUBCHAVE_DO_MOMENTO[momento] ? Object.entries(dl).filter(([k]) => !k.startsWith('_') || k === '_todas') : [[null, dl]];
  const out = [];
  for (const [sub, porTraco] of subs) {
    for (const [traco, no] of Object.entries(porTraco)) {
      if (traco.startsWith('_')) continue;
      for (const [humor, lista] of Object.entries(listasDoNo(no))) {
        for (const texto of lista) out.push({ onde: [momento, sub, traco, humor].filter(Boolean).join(' › '), sub, traco, humor, texto });
      }
    }
  }
  return out;
}

function marcadoresDe(texto) {
  return [...String(texto).matchAll(/\{([^}]*)\}/g)].map((m) => m[1]);
}

// ---------------------------------------------------------------------------
// O arquivo de falas

test('dialogos.json: momentos, subchaves, traços e humores conhecidos; todo nó tem padrão', () => {
  assert.deepEqual(Object.keys(D.momentos).sort(), MOMENTOS_DO_SEQUITO.slice().sort());
  const subsValidas = {
    abertura: new Set([...Object.keys(CATEGORIAS_DE_SITUACAO), 'geral', '_todas']),
    sugestao: new Set([...Object.keys(TIPOS_DE_TESTE), 'geral', '_todas']),
    reencontro: new Set(['ajuda', 'ofensa', 'geral', '_todas']),
    lembranca: new Set([...SUBCHAVES_DA_LEMBRANCA, '_todas']),
  };
  for (const [momento, dl] of Object.entries(D.momentos)) {
    const nos = SUBCHAVE_DO_MOMENTO[momento] ? Object.entries(dl) : [['', dl]];
    for (const [sub, porTraco] of nos) {
      if (SUBCHAVE_DO_MOMENTO[momento]) assert.ok(subsValidas[momento].has(sub), momento + ': subchave desconhecida ' + sub);
      if (sub !== '_todas') assert.ok(porTraco.padrao, momento + ' › ' + sub + ': falta padrao');
      for (const [traco, no] of Object.entries(porTraco)) {
        assert.ok(traco === 'padrao' || TRACOS.includes(traco), momento + ' › ' + sub + ': traço desconhecido ' + traco);
        for (const [humor, lista] of Object.entries(listasDoNo(no))) {
          assert.ok(humor === 'geral' || HUMORES_DO_SEQUITO.includes(humor), momento + ': humor desconhecido ' + humor);
          assert.ok(Array.isArray(lista) && lista.length, momento + ' › ' + traco + ' › ' + humor + ': lista vazia');
        }
      }
    }
  }
  // Toda categoria de cena pedida e todo tipo de teste têm falas próprias.
  for (const c of ['exploracao', 'encontro', 'conversa', 'conflito', 'faccao', 'calmaria', 'investigacao', 'consequencia', 'evento', 'build', 'missao', 'campanha']) assert.ok(D.momentos.abertura[c], 'abertura sem ' + c);
  for (const t of Object.keys(TIPOS_DE_TESTE)) assert.ok(D.momentos.sugestao[t], 'sugestao sem ' + t);
});

test('dialogos.json: marcadores válidos, nenhuma fala vazia ou repetida, e quantidade', () => {
  const vistas = new Map();
  const todas = [];
  for (const m of MOMENTOS_DO_SEQUITO) for (const f of falasDoMomento(m)) todas.push(f);
  for (const [estado, lista] of Object.entries(D.conversaEntreDuas)) lista.forEach((d, i) => d.falas.forEach((f) => todas.push({ onde: 'conversaEntreDuas › ' + estado + ' › ' + i, texto: f.texto })));
  for (const [traco, etapas] of Object.entries(D.arcos)) if (traco !== 'minimos' && Array.isArray(etapas)) etapas.forEach((e, i) => e.falas.forEach((f) => todas.push({ onde: 'arcos › ' + traco + ' › ' + (i + 1), texto: f.texto })));
  for (const f of todas) {
    assert.equal(typeof f.texto, 'string', f.onde);
    assert.ok(f.texto.trim().length > 0, f.onde + ': fala vazia');
    for (const k of marcadoresDe(f.texto)) assert.ok(MARCADORES_DO_SEQUITO.includes(k), f.onde + ': marcador desconhecido {' + k + '}');
    assert.ok(!vistas.has(f.texto), f.onde + ': fala repetida (também em ' + vistas.get(f.texto) + '): ' + f.texto);
    vistas.set(f.texto, f.onde);
  }
  assert.ok(todas.length >= 500, 'poucas falas: ' + todas.length);
  // Quem precisa do marcador tem o marcador.
  for (const f of falasDoMomento('lembranca')) assert.match(f.texto, /\{fato\}/, f.onde);
  for (const f of falasDoMomento('reencontro')) assert.match(f.texto, /\{alvo\}/, f.onde);
  for (const f of falasDoMomento('aliadoCaiu')) assert.match(f.texto, /\{outra\}/, f.onde);
  // Pelo menos 3 variações por traço nos momentos sem subdivisão.
  for (const m of MOMENTOS_DO_SEQUITO.filter((x) => !SUBCHAVE_DO_MOMENTO[x])) {
    for (const t of [...TRACOS, 'padrao']) {
      const n = falasDoMomento(m).filter((f) => f.traco === t && f.humor === 'geral').length;
      assert.ok(n >= 3, m + ' › ' + t + ': só ' + n + ' falas');
    }
  }
});

test('dialogos.json: conversas entre duas e arcos bem formados', () => {
  assert.deepEqual(Object.keys(D.conversaEntreDuas).sort(), ESTADOS_DO_LACO_NA_CONVERSA.slice().sort());
  for (const [estado, lista] of Object.entries(D.conversaEntreDuas)) {
    assert.ok(lista.length >= 5, estado + ': poucos diálogos');
    for (const d of lista) {
      assert.ok(d.falas.length >= 2 && d.falas.length <= 4, estado + ': diálogo com ' + d.falas.length + ' falas');
      d.falas.forEach((f, i) => assert.equal(f.fala, i % 2 ? 'b' : 'a', estado + ': falas não alternam'));
      if (d.tracos) {
        assert.equal(d.tracos.length, 2);
        for (const t of d.tracos) assert.ok(t == null || TRACOS.includes(t), estado + ': traço desconhecido ' + t);
      }
      for (const k of Object.keys(d.laco || {})) assert.ok(['amizade', 'rivalidade'].includes(k));
    }
  }
  assert.deepEqual(D.arcos.minimos, [25, 50, 75]);
  for (const t of [...TRACOS, 'padrao']) {
    const etapas = D.arcos[t];
    assert.ok(Array.isArray(etapas) && etapas.length === 3, 'arco de ' + t + ' sem 3 etapas');
    for (const e of etapas) {
      assert.ok(e.titulo, t + ': etapa sem título');
      assert.ok(e.falas.length >= 2 && e.falas.length <= 4, t + ' › ' + e.titulo + ': ' + e.falas.length + ' falas');
      for (const f of e.falas) assert.ok(['companion', 'contractor'].includes(f.fala), t + ': quem fala? ' + f.fala);
      const dims = Object.entries(e.relacao || {});
      assert.ok(dims.length >= 1, t + ' › ' + e.titulo + ': sem mudança de relação');
      for (const [k, v] of dims) {
        assert.ok(DIMENSOES.includes(k) && k !== 'romance', t + ': dimensão ' + k);
        assert.ok(Math.abs(v) <= 5, t + ': mudança grande demais');
      }
    }
  }
});

// ---------------------------------------------------------------------------
// A API

test('humor: neutra no começo; ferida com pouca vida; distante e próxima pela relação', async () => {
  const jogo = await partidaDe('naruto');
  const tenten = membro(jogo, 'Tenten');
  assert.equal(humorDaCompanion(jogo, dados, tenten), 'neutra');
  const r = relacaoDoMembro(jogo, dados, tenten);
  r.amizade = 10;
  r.confianca = 15;
  assert.equal(humorDaCompanion(jogo, dados, tenten.chave), 'distante');
  r.amizade = 40;
  r.confianca = 40;
  r.rivalidade = 70;
  assert.equal(humorDaCompanion(jogo, dados, tenten), 'distante');
  r.rivalidade = 0;
  r.amizade = 70;
  r.confianca = 80;
  assert.equal(humorDaCompanion(jogo, dados, tenten), 'proxima');
  jogo.membros[tenten.chave].pv = Math.floor(tenten.atributos.pvMax * 0.3);
  assert.equal(humorDaCompanion(jogo, dados, membro(jogo, 'Tenten')), 'ferida');
});

test('fala por traço, com fallback para o padrão e para o humor', async () => {
  const jogo = await partidaDe('naruto');
  const tenten = membro(jogo, 'Tenten'); // competitiva + alegre
  const delas = new Set([...D.momentos.sucesso.competitiva.geral, ...D.momentos.sucesso.alegre.geral].map((t) => trocarMarcadores(t, { contractor: jogo.build.contractor })));
  for (let i = 0; i < 4; i++) {
    const f = falaDoSequito(jogo, dados, 'sucesso', { membro: tenten });
    assert.equal(f.fala, 'Tenten');
    assert.ok(delas.has(f.texto), f.texto);
  }
  // Ferida: traço + humor primeiro.
  jogo.membros[tenten.chave].pv = 1;
  const feridas = [...D.momentos.antesDaLuta.competitiva.ferida, ...D.momentos.antesDaLuta.alegre.ferida];
  assert.ok(feridas.includes(falaDoSequito(jogo, dados, 'antesDaLuta', { membro: membro(jogo, 'Tenten') }).texto));

  // Sem traço: padrão; ferida, padrão + humor.
  const alvin = await partidaDe('alvin');
  const yui = membro(alvin, 'Yui');
  assert.deepEqual(tracosDe(dados, yui), []);
  assert.ok(D.momentos.falha.padrao.geral.includes(falaDoSequito(alvin, dados, 'falha', { membro: yui }).texto));
  alvin.membros[yui.chave].pv = 1;
  assert.ok(D.momentos.falha.padrao.ferida.includes(falaDoSequito(alvin, dados, 'falha', { membro: membro(alvin, 'Yui') }).texto));

  // Subchave sem falas próprias cai na reserva `geral`; momento desconhecido não fala.
  const g = falaDoSequito(jogo, dados, 'abertura', { membro: membro(jogo, 'Temari'), categoria: 'companion' });
  const temari = [...D.momentos.abertura.geral.orgulhosa, ...D.momentos.abertura.geral.seria];
  assert.ok(temari.includes(g.texto), g.texto);
  assert.equal(falaDoSequito(jogo, dados, 'nada', { membro: tenten }), null);
});

test('marcadores: fala com {outra} ou {alvo} só sai quando há quem pôr no lugar', async () => {
  const jogo = await partidaDe('naruto');
  const [a, b] = companions(jogo);
  assert.equal(falaDoSequito(jogo, dados, 'aliadoCaiu', { membro: a }), null);
  const f = falaDoSequito(jogo, dados, 'aliadoCaiu', { membro: a, outra: b });
  assert.ok(f.texto.includes(b.nome) && !/\{/.test(f.texto), f.texto);
  const r = falaDoSequito(jogo, dados, 'reencontro', { membro: a, chave: 'ofensa', alvo: { nome: 'Zabuza Momochi' } });
  assert.ok(r.texto.includes('Zabuza Momochi'), r.texto);
  const s = falaDoSequito(jogo, dados, 'sugestao', { membro: a, teste: 'furtivo' });
  assert.ok(s && !/\{/.test(s.texto));
});

test('não repete a fala recente, é determinística pela sorte e guarda poucas falas', async () => {
  const jogo = await partidaDe('alvin');
  const yui = membro(jogo, 'Yui');
  const ditas = [0, 1, 2].map(() => falaDoSequito(jogo, dados, 'ferida', { membro: yui }).texto);
  assert.equal(new Set(ditas).size, 3, ditas.join(' | '));
  // Acabaram as novas: volta a que foi dita há mais tempo.
  assert.equal(falaDoSequito(jogo, dados, 'ferida', { membro: yui }).texto, ditas[0]);
  for (let i = 0; i < 60; i++) falaDoSequito(jogo, dados, 'sucesso', { membro: yui });
  assert.ok(jogo.falasRecentes.length <= MAX_FALAS_RECENTES);

  const x = await partidaDe('naruto', 11);
  const y = await partidaDe('naruto', 11);
  const seq = (j) => ['exploracao', 'conflito', 'calmaria', 'missao'].map((c) => JSON.stringify(falaDoSequito(j, dados, 'abertura', { categoria: c })));
  assert.deepEqual(seq(x), seq(y));
  assert.equal(x.sorte.s, y.sorte.s);
  const antes = x.sorte.s;
  falaDoSequito(x, dados, 'sucesso', { membro: membro(x, 'Tenten') });
  assert.equal(x.sorte.s, antes); // a sorte principal da partida não anda
});

test('quem comenta: traço e poder ligados ao teste; não a mesma que acabou de falar', async () => {
  const jogo = await partidaDe('naruto');
  // mental: Temari é séria (combina) e tem bônus mental; Sakura tem bônus maior mas não o traço.
  const q = quemComenta(jogo, dados, null, 'sugestao', { teste: 'mental' });
  assert.equal(q.nome, 'Temari');
  falaDoSequito(jogo, dados, 'sugestao', { membro: q, teste: 'mental' });
  assert.notEqual(quemComenta(jogo, dados, null, 'sugestao', { teste: 'mental' }).nome, 'Temari');
  // tecnico: só Sakura tem bônus técnico.
  assert.equal(quemComenta(jogo, dados, null, 'sugestao', { teste: 'tecnico' }).nome, 'Haruno Sakura');
  // aliadoCaiu: quem caiu não comenta a própria queda.
  const sakura = membro(jogo, 'Haruno Sakura');
  assert.notEqual(quemComenta(jogo, dados, null, 'aliadoCaiu', { outra: sakura }).chave, sakura.chave);
  // ferida: a mais machucada.
  jogo.membros[membro(jogo, 'Tenten').chave].pv = 1;
  jogo.falasRecentes = [];
  assert.equal(quemComenta(jogo, dados, null, 'ferida').nome, 'Tenten');
  // Sem membro, falaDoSequito escolhe quem comenta.
  assert.ok(falaDoSequito(jogo, dados, 'sugestao', { teste: 'tecnico' }));
});

// O diálogo devolvido é um dos escritos para o estado do laço (em qualquer ordem das duas)?
function dialogoDoEstado(jogo, estado, a, b, falas) {
  return D.conversaEntreDuas[estado].some((d) => [[a, b], [b, a]].some(([p, q]) => d.falas.length === falas.length && d.falas.every((f, i) => {
    const quem = f.fala === 'a' ? p : q;
    const outra = f.fala === 'a' ? q : p;
    return falas[i].fala === quem.nome && falas[i].texto === trocarMarcadores(f.texto, { companion: quem.nome, outra: outra.nome, contractor: jogo.build.contractor });
  })));
}

test('conversa entre duas companions segue o laço', async () => {
  const jogo = await partidaDe('naruto');
  const tenten = membro(jogo, 'Tenten');
  const temari = membro(jogo, 'Temari');
  const neutra = conversaEntreCompanions(jogo, dados, tenten, temari);
  assert.ok(neutra.length >= 2 && dialogoDoEstado(jogo, 'neutras', tenten, temari, neutra), JSON.stringify(neutra));
  lacoEntre(jogo, tenten, temari).amizade = 80;
  const amigas = conversaEntreCompanions(jogo, dados, tenten, temari);
  assert.ok(dialogoDoEstado(jogo, 'amigas', tenten, temari, amigas), JSON.stringify(amigas));
  assert.ok(lacoEntre(jogo, tenten, temari).amizade >= 80);
  Object.assign(lacoEntre(jogo, tenten, temari), { amizade: 20, rivalidade: 70 });
  const rivais = conversaEntreCompanions(jogo, dados, tenten, temari, { aplicar: false });
  assert.ok(dialogoDoEstado(jogo, 'rivais', tenten, temari, rivais), JSON.stringify(rivais));
  assert.equal(lacoEntre(jogo, tenten, temari).rivalidade, 70); // aplicar: false não mexe
  // Combinação de traços: os diálogos escritos para os dois traços delas vêm antes dos genéricos
  // (competitiva × orgulhosa e séria × alegre servem para Tenten e Temari).
  const tem = (m, t) => tracosDe(dados, m).includes(t);
  const casa = (d, p, q) => d.tracos && d.tracos.every((t) => t != null) && tem(p, d.tracos[0]) && tem(q, d.tracos[1]);
  const proprios = D.conversaEntreDuas.rivais.filter((d) => casa(d, tenten, temari) || casa(d, temari, tenten));
  assert.equal(proprios.length, 2);
  for (const [p, q] of [[temari, tenten], [tenten, temari]]) {
    jogo.falasRecentes = []; // sem isso, depois de usar os dois próprios ela passa aos genéricos
    const outra = conversaEntreCompanions(jogo, dados, p, q);
    const d = proprios.find((x) => x.falas[0].texto === outra[0].texto);
    assert.ok(d, outra[0].texto);
    assert.equal(outra[0].fala, tem(tenten, d.tracos[0]) ? 'Tenten' : 'Temari');
  }
  assert.deepEqual(conversaEntreCompanions(jogo, dados, tenten, tenten), []);
});

test('lembrança cita um fato da memória: o dela, a promessa aberta, o que o grupo fez', async () => {
  const jogo = await partidaDe('naruto');
  const local = localAtual(jogo.build);
  const tenten = membro(jogo, 'Tenten');
  lembrarFato(jogo, { local, tipo: 'ajuda', texto: 'O grupo apagou o incêndio do mercado de Konoha.', chave: 'incendio', peso: 2 });
  const l = lembrancaDoSequito(jogo, dados, tenten);
  assert.equal(l.fala, 'Tenten');
  assert.ok(/incêndio do mercado|chegou a Naruto/.test(l.texto), l.texto);

  const j2 = await partidaDe('naruto');
  const sakura = membro(j2, 'Haruno Sakura');
  lembrarFato(j2, { local, tipo: 'ferimento', texto: 'Haruno Sakura caiu na luta em "Ponte".', pessoas: [{ nome: sakura.nome, obra: sakura.obra, chave: sakura.chave }], chave: 'ferimento:' + sakura.chave });
  const dela = lembrancaDoSequito(j2, dados, sakura);
  assert.ok(dela.texto.includes('caiu na luta em "Ponte".'), dela.texto);
  const doNo = [...D.momentos.lembranca.dela.competitiva, ...D.momentos.lembranca.dela.leal];
  assert.ok(doNo.some((t) => trocarMarcadores(t, { fato: 'Haruno Sakura caiu na luta em "Ponte".' }) === dela.texto), dela.texto);

  const j3 = await partidaDe('naruto');
  fazerPromessa(j3, { local, chave: 'remedio', texto: 'Levar o remédio para a vila da névoa', prazo: 5 });
  const p = lembrancaDoSequito(j3, dados, membro(j3, 'Temari'));
  assert.ok(p.texto.includes('Levar o remédio para a vila da névoa.'), p.texto);
  // Fato citado há pouco não volta logo em seguida.
  const de_novo = lembrancaDoSequito(j3, dados, membro(j3, 'Temari'));
  assert.ok(!de_novo || !de_novo.texto.includes('remédio'), de_novo && de_novo.texto);

  const vazio = await partidaDe('naruto');
  vazio.memoria.fatos = [];
  assert.equal(lembrancaDoSequito(vazio, dados, membro(vazio, 'Tenten')), null);
});

test('arco: etapas destravam por amizade e confiança, uma de cada vez, sem repetir', async () => {
  const jogo = await partidaDe('naruto');
  const temari = membro(jogo, 'Temari'); // orgulhosa + seria: o arco é o do primeiro traço com arco
  const espiada = etapaDeArco(jogo, dados, temari, { marcar: false });
  assert.equal(espiada.etapa, 1);
  const e1 = etapaDeArco(jogo, dados, temari);
  assert.deepEqual([e1.traco, e1.etapa, e1.titulo], ['orgulhosa', 1, D.arcos.orgulhosa[0].titulo]);
  assert.ok(e1.falas.length >= 2 && e1.falas.some((f) => f.fala === jogo.build.contractor) && e1.falas.some((f) => f.fala === 'Temari'));
  assert.equal(etapaDeArco(jogo, dados, temari), null); // média 35: a etapa 2 pede 50
  const r = relacaoDoMembro(jogo, dados, temari);
  r.amizade = 55;
  r.confianca = 55;
  assert.equal(etapaDeArco(jogo, dados, temari).etapa, 2);
  assert.equal(etapaDeArco(jogo, dados, temari), null);
  r.amizade = 80;
  r.confianca = 80;
  assert.equal(etapaDeArco(jogo, dados, temari).etapa, 3);
  assert.equal(etapaDeArco(jogo, dados, temari), null);
  assert.deepEqual(jogo.arcos[temari.chave], { traco: 'orgulhosa', vistas: 3, dia: jogo.dia });
  // Sem traço: o arco padrão.
  const alvin = await partidaDe('alvin');
  assert.equal(etapaDeArco(alvin, dados, membro(alvin, 'Yui')).traco, 'padrao');
});

test('conversar devolve as falas: a etapa do arco (com a mudança de relação), depois lembrança ou humor', async () => {
  const jogo = await partidaDe('naruto');
  const tenten = membro(jogo, 'Tenten');
  const antes = { ...relacaoDoMembro(jogo, dados, tenten) };
  const r1 = conversar(jogo, dados, tenten.chave);
  assert.ok(r1.ok);
  assert.equal(r1.arco.etapa, 1);
  assert.deepEqual(r1.falas, D.arcos.competitiva[0].falas.map((f) => ({ fala: f.fala === 'contractor' ? jogo.build.contractor : 'Tenten', texto: f.texto })));
  assert.equal(r1.relacao.amizade, antes.amizade + 3);
  assert.equal(r1.relacao.respeito, antes.respeito + D.arcos.competitiva[0].relacao.respeito);
  assert.match(jogo.membros[tenten.chave].ficha.at(-1).texto, /Conversaram/);
  assert.ok(jogo.membros[tenten.chave].ficha.some((f) => f.texto.includes(D.arcos.competitiva[0].titulo)));
  descansar(jogo, dados);
  const r2 = conversar(jogo, dados, tenten.chave);
  assert.equal(r2.arco, null);
  assert.equal(r2.falas.length, 1);
  assert.equal(r2.falas[0].fala, 'Tenten');
  assert.ok(r2.falas[0].texto && !/\{/.test(r2.falas[0].texto));
  // Ferida: a fala da conversa é a do humor.
  jogo.membros[tenten.chave].pv = 1;
  const f = falaDeConversa(jogo, dados, tenten.chave);
  assert.ok([...D.momentos.conversa.competitiva.ferida, ...D.momentos.conversa.alegre.ferida].includes(f.texto), f.texto);
  // O estado das falas vai junto no save.
  const lida = lerPartida(JSON.stringify(jogo));
  assert.deepEqual(lida.arcos, jogo.arcos);
  assert.deepEqual(lida.falasRecentes, jogo.falasRecentes);
});
