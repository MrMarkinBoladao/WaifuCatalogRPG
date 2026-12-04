import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe } from './ajuda.mjs';
import { comprarNaLoja, irPara, explorar, treinar, resumoDaBase, usarRainbowBridge, descansar } from '../fonte/jogo.js';
import { lancarCreditos, registrarMundo } from '../fonte/escrita.js';
import { lugarAtual } from '../fonte/mundo.js';
import { curaDaNoiteEmCasa, comodosDaCasa } from '../fonte/casa.js';
import { efeitosDoGrupo, membrosDaPartida, estadoDoMembro } from '../fonte/grupo.js';

async function comCasa() {
  const jogo = await partidaDe('alvin');
  lancarCreditos(jogo, 'teste', 500);
  for (const id of ['sanctuaries-e-strongholds/pocket-space', 'sanctuaries-e-strongholds/pocket-apartment']) {
    const r = comprarNaLoja(jogo, dados, id);
    assert.ok(r.ok, id + ' ' + JSON.stringify(r.erros));
  }
  return jogo;
}

test('Pocket Apartment: a casa é um lugar a mais em todo mundo, onde nada do mundo acontece', async () => {
  const jogo = await comCasa();
  const casa = resumoDaBase(jogo, dados).lugares.find((l) => l.id === 'casa');
  assert.ok(casa && /apartamento/i.test(casa.nome));
  irPara(jogo, dados, 'casa');
  assert.ok(lugarAtual(jogo, dados).casa);
  for (let i = 0; i < 4; i++) {
    const c = explorar(jogo, dados);
    assert.ok(!c.alvo, 'em casa não aparece ninguém do mundo: ' + c.titulo);
    jogo.cena = null;
  }
  // Viajar para outro mundo e voltar: a casa continua lá.
  registrarMundo(jogo, { mundo: 'Naruto', condicao: '', dr: 4 });
  assert.ok(resumoDaBase(jogo, dados).lugares.some((l) => l.id === 'casa'));
});

test('Sweet Home vira dojo (treino em dobro); Sanctuary cura tudo à noite; Life’s A Beach, mais 20%', async () => {
  const jogo = await comCasa();
  irPara(jogo, dados, 'casa');
  const x0 = estadoDoMembro(jogo, 'contractor').xp || 0;
  treinar(jogo, dados);
  const simples = (estadoDoMembro(jogo, 'contractor').xp || 0) - x0;
  assert.ok(comprarNaLoja(jogo, dados, 'sanctuaries-e-strongholds/pocket-apartment').ok);
  const sh = comprarNaLoja(jogo, dados, 'sanctuaries-e-strongholds/sweet-home');
  assert.ok(sh.ok, JSON.stringify(sh.erros));
  const x1 = estadoDoMembro(jogo, 'contractor').xp || 0;
  treinar(jogo, dados);
  assert.equal((estadoDoMembro(jogo, 'contractor').xp || 0) - x1, simples * 2);
  assert.equal(curaDaNoiteEmCasa(jogo, dados, 30), 30);
  jogo.build.compras.push({ id: 'sanctuaries-e-strongholds/lifes-a-beach' });
  assert.equal(curaDaNoiteEmCasa(jogo, dados, 30), 50);
  jogo.build.compras.push({ id: 'sanctuaries-e-strongholds/sanctuary', escolha: ['teste'] });
  assert.ok(comodosDaCasa(jogo, dados).has('santuario'));
  assert.equal(curaDaNoiteEmCasa(jogo, dados, 30), 100);
});

test('Rainbow Bridge: da sala de portais, vai-se a qualquer mundo já visitado', async () => {
  const jogo = await comCasa();
  jogo.build.compras.push({ id: 'sanctuaries-e-strongholds/rainbow-bridge' });
  registrarMundo(jogo, { mundo: 'Naruto', condicao: '', dr: 4 });
  irPara(jogo, dados, 'casa');
  assert.ok(resumoDaBase(jogo, dados).ponte);
  const p = usarRainbowBridge(jogo, dados);
  assert.ok(p.opcoes.some((o) => o.mundo === 'Fairy Tail'));
  assert.ok(!p.opcoes.some((o) => o.mundo === 'Naruto'));
});

test('Heritages: as expansões têm efeito (Dragon Thrall captura na hora; Scaleborn Majesty dá defesa)', async () => {
  const jogo = await partidaDe('alvin');
  const def0 = membrosDaPartida(jogo, dados).find((m) => m.ehContractor).atributos.defesa;
  jogo.build.compras.push({ id: 'heritages/dragon-heart' }, { id: 'heritages/dragon-thrall' }, { id: 'heritages/scaleborn-majesty' });
  const g = efeitosDoGrupo(jogo, dados);
  assert.ok(g.captura.some((c) => c.nome === 'Dragon Thrall' && c.metodo === 'imediato'));
  assert.ok(membrosDaPartida(jogo, dados).find((m) => m.ehContractor).atributos.defesa > def0);
});

test('melhorias da casa: custam créditos, valem na noite em casa', async () => {
  const { comprarMelhoriaDaCasa, resumoDaCasa, descansar: dormir } = await import('../fonte/jogo.js');
  const { lancarCreditos } = await import('../fonte/escrita.js');
  const { relacaoDoMembro, lacoEntre } = await import('../fonte/relacoes.js');
  const { membrosDaPartida } = await import('../fonte/grupo.js');
  const { saldoDaBuild } = await import('../fonte/leitura.js');
  const jogo = await partidaDe('argento-vampir');
  lancarCreditos(jogo, 'teste', 200);
  const lista = resumoDaCasa(jogo, dados).melhorias;
  assert.ok(lista.find((m) => m.id === 'quartos').disponivel);
  const antes = saldoDaBuild(jogo, dados);
  comprarMelhoriaDaCasa(jogo, dados, 'quartos');
  comprarMelhoriaDaCasa(jogo, dados, 'convivencia');
  assert.equal(saldoDaBuild(jogo, dados), antes - 35);
  assert.throws(() => comprarMelhoriaDaCasa(jogo, dados, 'quartos'), /Já está feito/);
  const cs = membrosDaPartida(jogo, dados).filter((m) => !m.ehContractor);
  const r0 = relacaoDoMembro(jogo, dados, cs[0]).amizade;
  const l0 = cs.length > 1 ? lacoEntre(jogo, cs[0], cs[1]).amizade : null;
  dormir(jogo, dados); // fora de casa: nada
  assert.equal(relacaoDoMembro(jogo, dados, cs[0]).amizade, r0);
  irPara(jogo, dados, 'casa');
  dormir(jogo, dados);
  assert.equal(relacaoDoMembro(jogo, dados, cs[0]).amizade, r0 + 1);
  if (l0 != null) assert.equal(lacoEntre(jogo, cs[0], cs[1]).amizade, l0 + 1);
});

test('aniversário: a data da obra cai no dia proporcional da estação', async () => {
  const { diaDoAniversario, ehAniversario } = await import('../fonte/reputacao.js');
  assert.deepEqual(diaDoAniversario('03-01'), { estacao: 'primavera', indice: 1 });
  assert.equal(diaDoAniversario('05-31').indice, 30);
  assert.equal(diaDoAniversario('07-01').estacao, 'verão');
  assert.equal(diaDoAniversario('12-27').estacao, 'inverno');
  assert.equal(diaDoAniversario('02-12').estacao, 'inverno');
  const sakura = diaDoAniversario('03-28').indice;
  assert.ok(ehAniversario('03-28', sakura));
  assert.ok(ehAniversario('03-28', sakura + 120)); // um ano depois
  assert.ok(!ehAniversario('03-28', sakura + 1));
  const { partidaDe: p2 } = await import('./ajuda.mjs');
  const { resumoDaBase: rb } = await import('../fonte/jogo.js');
  const jogo = await p2('naruto');
  jogo.dia = sakura;
  assert.deepEqual(rb(jogo, dados).aniversarios, ['Haruno Sakura']);
});

// Sanctuary e Laws direto na build (o preço não importa aqui).
function comSanctuary(jogo, leis) {
  jogo.build.compras.push({ id: 'sanctuaries-e-strongholds/pocket-apartment' }, { id: 'sanctuaries-e-strongholds/sweet-home' }, { id: 'sanctuaries-e-strongholds/sanctuary', escolha: ['teste'] });
  for (const l of leis) jogo.build.compras.push({ id: 'sanctuaries-e-strongholds/' + l });
}

test('Sanctuary e Laws: invasor em casa perde um tier; cada Law pesa na sua Jurisdiction', async () => {
  const { aplicarLeisDaCasa, leisDaCasa, multaDaCasa } = await import('../fonte/casa.js');
  const { atributosDoTier } = await import('../fonte/regras.js');
  const jogo = await comCasa();
  lancarCreditos(jogo, 'teste', 1000);
  const base = () => [{ nome: 'Robô', tags: ['mc'], atributos: atributosDoTier(5) }, { nome: 'Fera', tags: ['mt'], atributos: atributosDoTier(5) }];
  assert.deepEqual(aplicarLeisDaCasa(jogo, dados, base()), [], 'sem Sanctuary, nada');
  comSanctuary(jogo, ['laws-of-man', 'laws-of-science', 'tax-laws']);
  assert.deepEqual([...leisDaCasa(jogo, dados)].sort(), ['man', 'science', 'tax']);
  const ini = base();
  const linhas = aplicarLeisDaCasa(jogo, dados, ini);
  assert.ok(linhas.some((l) => /Sanctuary/.test(l)) && linhas.some((l) => /Laws of Man/.test(l)) && linhas.some((l) => /Laws of Science/.test(l)));
  const t4 = atributosDoTier(4);
  // Fera: um tier a menos e a dor das Laws of Man.
  assert.ok(Math.abs(ini[1].atributos.ataque - Math.round(Math.round(atributosDoTier(5).ataque / 1.5) * 0.85)) <= 1);
  assert.ok(Math.abs(ini[1].atributos.pvMax - t4.pvMax) <= 1);
  // Robô: além disso, a tecnologia proibida falha.
  assert.ok(ini[0].atributos.defesa < ini[1].atributos.defesa);
  assert.equal(multaDaCasa(jogo, dados, 3), 15);
});

test('contra-invasão em casa: a luta começa com as Laws no registro', async () => {
  const { estadoDoPvp, gerarContractor } = await import('../fonte/pvp.js');
  const jogo = await comCasa();
  lancarCreditos(jogo, 'teste', 1000);
  comSanctuary(jogo, ['laws-of-man']);
  irPara(jogo, dados, 'casa');
  estadoDoPvp(jogo).contraPendente = gerarContractor(jogo, dados, 50);
  const c = explorar(jogo, dados);
  const log = (c.combate ? c.combate.log : c.logDoCombate || []).join(' ');
  assert.match(log, /Sanctuary pune/);
  assert.match(log, /Laws of Man/);
});
