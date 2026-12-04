import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe } from './ajuda.mjs';
import {
  descansar, comprarNaLoja, precoNaLoja, tatuarMembro, vigiarConhecido, chantagearConhecido, prepararORitual, amarrarConhecido,
  treinar, lerPartida, irPara, resumoDaBase,
} from '../fonte/jogo.js';
import { comecarCaptura, resumoDosVinculos, marcarCaptura } from '../fonte/vinculos.js';
import { registrarCaptura, lancarCreditos } from '../fonte/escrita.js';
import { membrosDaPartida, efeitosDoGrupo, estadoDoMembro } from '../fonte/grupo.js';
import { contextoDoJogo, relacaoCom } from '../fonte/situacoes.js';
import { candidatosDoBanco } from '../fonte/inimigos.js';
import { chaveDaPessoa } from '../fonte/leitura.js';
import { VERSAO_DO_FORMATO } from '../fonte/regras.js';

const membro = (jogo, nome) => membrosDaPartida(jogo, dados).find((m) => m.nome === nome);
const naBuild = (jogo, nome) => jogo.build.companions.some((c) => c.nome === nome && c.estado === 'no séquito');

function conhecer(jogo, nome, obra, tier) {
  return relacaoCom(jogo, { chave: chaveDaPessoa(nome, obra), nome, obra, tier });
}

test('Seal of Approval: a captura na luta só se completa 72 horas (9 períodos) depois', async () => {
  const jogo = await partidaDe('alvin');
  const g = efeitosDoGrupo(jogo, dados);
  const meio = g.captura.find((m) => m.metodo === 'selo');
  assert.ok(meio);
  const lucy = { nome: 'Lucy Heartfilia', obra: 'Fairy Tail', tier: 6 };
  const r = comecarCaptura(jogo, dados, lucy, meio);
  assert.ok(!r.imediata && /72 horas/.test(r.mensagem));
  assert.ok(!naBuild(jogo, 'Lucy Heartfilia'));
  // Marcada, não aparece como alvo novo.
  assert.ok(!candidatosDoBanco({ obra: 'Fairy Tail' }, contextoDoJogo(jogo, dados), {}).some((p) => p.nome === 'Lucy Heartfilia'));
  descansar(jogo, dados);
  descansar(jogo, dados);
  assert.ok(!naBuild(jogo, 'Lucy Heartfilia'));
  const msgs = descansar(jogo, dados);
  assert.ok(naBuild(jogo, 'Lucy Heartfilia'), msgs.join(' | '));
  assert.ok(msgs.some((m) => /selo/.test(m)));
});

test('troca de binding: a raiz nova devolve a árvore antiga; Tempest Jewelry gasta joia e prende em 3 dias', async () => {
  const jogo = await partidaDe('alvin');
  lancarCreditos(jogo, 'teste', 100);
  const preco = precoNaLoja(jogo, dados, 'bindings/tempest-jewelry');
  assert.ok(preco.pode && preco.troca && preco.troca.antiga.includes('Seal of Approval'), JSON.stringify(preco));
  const r = comprarNaLoja(jogo, dados, 'bindings/tempest-jewelry');
  assert.ok(r.ok, JSON.stringify(r));
  assert.ok(!jogo.build.compras.some((c) => c.id === 'bindings/seal-of-approval'));
  const v0 = resumoDosVinculos(jogo, dados);
  assert.equal(v0.joias, 6); // 5 + Yui
  const meio = efeitosDoGrupo(jogo, dados).captura.find((m) => m.metodo === 'joia');
  const c = comecarCaptura(jogo, dados, { nome: 'Lucy Heartfilia', obra: 'Fairy Tail', tier: 6 }, meio, { vencida: true });
  assert.ok(/joia/.test(c.mensagem));
  assert.equal(resumoDosVinculos(jogo, dados).joias, 5);
  for (let i = 0; i < 3; i++) descansar(jogo, dados);
  assert.ok(naBuild(jogo, 'Lucy Heartfilia'));
});

test('Mystic Tattoo: uma tatuagem por membro (+10%); Slave to Art abre mais uma e sobe para +15%', async () => {
  const jogo = await partidaDe('alvin');
  lancarCreditos(jogo, 'teste', 200);
  assert.ok(comprarNaLoja(jogo, dados, 'bindings/mystic-tattoo').ok);
  const yui = 'yui|sword art online';
  const antes = membro(jogo, 'Yui').atributos.ataque;
  assert.ok(tatuarMembro(jogo, dados, yui, 'ataque').ok);
  assert.ok(membro(jogo, 'Yui').atributos.ataque > antes);
  assert.ok(!tatuarMembro(jogo, dados, yui, 'defesa').ok);
  assert.ok(comprarNaLoja(jogo, dados, 'bindings/slave-to-art').ok);
  assert.ok(tatuarMembro(jogo, dados, yui, 'defesa').ok);
  assert.ok(membro(jogo, 'Yui').fontes.some((f) => /\+15% ataque/.test(f)));
});

test('Tormentor’s Toolbox: vigiar junta registros, chantagear dá Compliance, 5 Compliances capturam', async () => {
  const jogo = await partidaDe('alvin');
  lancarCreditos(jogo, 'teste', 100);
  assert.ok(comprarNaLoja(jogo, dados, 'bindings/tormentors-toolbox').ok);
  assert.ok(!efeitosDoGrupo(jogo, dados).captura.some((m) => m.opcao.startsWith('bindings/')));
  conhecer(jogo, 'Cana Alberona', 'Fairy Tail', 5);
  const k = chaveDaPessoa('Cana Alberona', 'Fairy Tail');
  let registros = 0;
  for (let i = 0; i < 60 && registros < 3; i++) registros = vigiarConhecido(jogo, dados, k).registros;
  assert.ok(registros >= 3);
  let capturou = false;
  for (let i = 0; i < 60 && !capturou; i++) {
    jogo.vinculos.registros[k] = 10; // material de sobra
    capturou = !!chantagearConhecido(jogo, dados, k).capturou;
  }
  assert.ok(capturou && naBuild(jogo, 'Cana Alberona'));
});

test('Tantric Arts: preparar o ritual junta Ressonância; a amarração gasta pela estrela e captura', async () => {
  const jogo = await partidaDe('alvin');
  lancarCreditos(jogo, 'teste', 100);
  assert.ok(comprarNaLoja(jogo, dados, 'bindings/tantric-arts').ok);
  conhecer(jogo, 'Cana Alberona', 'Fairy Tail', 5);
  const k = chaveDaPessoa('Cana Alberona', 'Fairy Tail');
  assert.ok(!amarrarConhecido(jogo, dados, k).ok);
  prepararORitual(jogo, dados);
  prepararORitual(jogo, dados);
  prepararORitual(jogo, dados);
  assert.equal(resumoDosVinculos(jogo, dados).ressonancia, 6);
  const r = amarrarConhecido(jogo, dados, k);
  assert.ok(r.ok && r.custo === 5, JSON.stringify(r));
  assert.ok(naBuild(jogo, 'Cana Alberona'));
  assert.equal(resumoDosVinculos(jogo, dados).ressonancia, 1);
});

test('Shroud of Power puxa quem prende; Demoted rebaixa a tier 4 e o treino devolve o tier', async () => {
  const jogo = await partidaDe('alvin');
  registrarCaptura(jogo, dados, { nome: 'Lucy Heartfilia', obra: 'Fairy Tail', tier: 6 });
  marcarCaptura(jogo, dados, { nome: 'Lucy Heartfilia', obra: 'Fairy Tail', tier: 6 }, 'manto');
  assert.equal(membro(jogo, 'Lucy Heartfilia').tierNum, 7);

  const outro = await partidaDe('alvin');
  outro.build.intensity.push('intensity/demoted');
  registrarCaptura(outro, dados, { nome: 'Erza Scarlet', obra: 'Fairy Tail', tier: 7 });
  marcarCaptura(outro, dados, { nome: 'Erza Scarlet', obra: 'Fairy Tail', tier: 7 });
  assert.equal(membro(outro, 'Erza Scarlet').tierNum, 4);
  estadoDoMembro(outro, chaveDaPessoa('Erza Scarlet', 'Fairy Tail')).nivel = 5;
  assert.equal(membro(outro, 'Erza Scarlet').tierNum, 6);
  estadoDoMembro(outro, chaveDaPessoa('Erza Scarlet', 'Fairy Tail')).nivel = 7;
  assert.equal(membro(outro, 'Erza Scarlet').tierNum, 7);
});

test('treinar dá experiência a quem luta e gasta um período; em lugar de treino, o dobro', async () => {
  const jogo = await partidaDe('alvin');
  const xp0 = estadoDoMembro(jogo, 'contractor').xp || 0;
  const msgs = treinar(jogo, dados);
  assert.equal(jogo.periodo, 1);
  const ganho = (estadoDoMembro(jogo, 'contractor').xp || 0) - xp0;
  assert.ok(ganho > 0, msgs.join(' | '));
  const guilda = resumoDaBase(jogo, dados).lugares.find((l) => (l.tags || []).includes('guilda'));
  if (guilda) {
    irPara(jogo, dados, guilda.id);
    const x1 = estadoDoMembro(jogo, 'contractor').xp || 0;
    treinar(jogo, dados);
    assert.equal((estadoDoMembro(jogo, 'contractor').xp || 0) - x1, ganho * 2);
  }
});

test('partida do formato 4 abre no 5 com o estado das bindings', async () => {
  const jogo = await partidaDe('alvin');
  const antiga = JSON.parse(JSON.stringify(jogo));
  antiga.versaoDoFormato = 4;
  delete antiga.vinculos;
  const nova = lerPartida(JSON.stringify(antiga));
  assert.equal(nova.versaoDoFormato, VERSAO_DO_FORMATO);
  assert.deepEqual(nova.vinculos.emAndamento, []);
});
