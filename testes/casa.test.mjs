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
