import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe } from './ajuda.mjs';
import { explorar, irPara, irAoClube, desafiarContractor, invadirMundo, atenderChamado, recusarChamado, resumoDoPvp, combateAutomatico, continuar, descansar } from '../fonte/jogo.js';
import { lancarCreditos } from '../fonte/escrita.js';
import { gerarContractor, dentroDaMargem, estadoDoPvp, CHAMADOS_PARA_GOLD, sortearEncontro, conferirPvpNoDia } from '../fonte/pvp.js';
import { novaSorte } from '../fonte/sorte.js';

async function comOrbes(orbes) {
  const jogo = await partidaDe('alvin');
  lancarCreditos(jogo, 'teste', 1000);
  for (const o of orbes) jogo.build.compras.push({ id: 'servicos-e-missoes/' + o + '-eye-orb' });
  return jogo;
}

test('contractor gerado: séquito do banco com valor perto do alvo', async () => {
  const jogo = await partidaDe('alvin');
  let dentro = 0;
  for (let i = 0; i < 20; i++) {
    const r = gerarContractor(jogo, dados, 100);
    assert.ok(r.sequito.length >= 1 && r.nome);
    if (dentroDaMargem(r.valor, 100)) dentro++;
  }
  assert.ok(dentro >= 10, String(dentro));
});

test('Green Eye Orb: o clube apresenta alguém (uma vez por dia); Blue Eye Orb duela com ele', async () => {
  const sem = await partidaDe('alvin');
  assert.equal(resumoDoPvp(sem, dados).algum, false);
  assert.throws(() => irAoClube(sem, dados));
  const jogo = await comOrbes(['green', 'blue']);
  const cena = irAoClube(jogo, dados);
  assert.equal(cena.titulo, 'O clube da Company');
  continuar(jogo, dados);
  jogo.cena = null;
  assert.throws(() => irAoClube(jogo, dados), /já foi ao clube/);
  const [rival] = resumoDoPvp(jogo, dados).conhecidos;
  assert.ok(rival);
  const luta = desafiarContractor(jogo, dados, rival.id);
  assert.ok(luta.tipo === 'combate' || luta.fimDoCombate);
  if (luta.tipo === 'combate') assert.equal(luta.combate.letal, false);
});

test('Red Eye Orb: invasão de verdade, uma por semana, e abre a janela de contra-invasão', async () => {
  const jogo = await comOrbes(['red']);
  const luta = invadirMundo(jogo, dados);
  if (luta.tipo === 'combate') {
    assert.equal(luta.combate.letal, true);
    combateAutomatico(jogo, dados);
  }
  jogo.cena = null;
  assert.throws(() => invadirMundo(jogo, dados), /7 dias/);
  assert.equal(estadoDoPvp(jogo).contraAte, jogo.dia + 7);
});

test('White Eye Orb: chamados aparecem; Gold não pode recusar', async () => {
  const jogo = await comOrbes(['white']);
  for (let i = 0; i < 40 && !estadoDoPvp(jogo).chamado; i++) descansar(jogo, dados);
  assert.ok(estadoDoPvp(jogo).chamado, 'algum chamado em 40 dias');
  assert.ok(recusarChamado(jogo));
  const pvp = estadoDoPvp(jogo);
  pvp.chamados = CHAMADOS_PARA_GOLD;
  pvp.vitoriasEmChamados = CHAMADOS_PARA_GOLD;
  pvp.chamado = { dia: jogo.dia, quem: 'X', invasor: gerarContractor(jogo, dados, 50) };
  assert.throws(() => recusarChamado(jogo), /Gold/);
  const luta = atenderChamado(jogo, dados);
  assert.ok(luta);
  assert.equal(estadoDoPvp(jogo).chamados, CHAMADOS_PARA_GOLD + 1);
});

test('Contractor Encounters: protegido nunca; a chance é rara e amigável; Nah, I’d Win também traz hostis', () => {
  const lugar = { nome: 'Floresta', tags: [] };
  const contar = (modo, l = lugar) => {
    const jogo = { sorte: novaSorte(3) };
    const n = { amigavel: 0, hostil: 0 };
    for (let i = 0; i < 4000; i++) {
      const e = sortearEncontro(jogo, modo, l);
      if (e) n[e]++;
    }
    return n;
  };
  assert.deepEqual(contar('protegido'), { amigavel: 0, hostil: 0 });
  const chance = contar('chance');
  assert.equal(chance.hostil, 0);
  assert.ok(chance.amigavel > 30 && chance.amigavel < 140, String(chance.amigavel));
  const nah = contar('nah');
  assert.ok(nah.hostil > 10 && nah.amigavel > 10, JSON.stringify(nah));
  assert.deepEqual(contar('nah', { nome: 'Casa', tags: ['seguro'] }), { amigavel: 0, hostil: 0 });
});

test('Contractor Encounters: explorando, o encontro amigável vira contato; o hostil vira luta', async () => {
  const base = await partidaDe('alvin'); // Nah, I’d Win
  irPara(base, dados, 'floresta-leste'); // fora de lugar seguro
  const achados = {};
  for (let s = 1; s < 3000 && !(achados.amigavel && achados.hostil); s++) {
    const jogo = structuredClone(base);
    jogo.sorte.s = s;
    const cena = explorar(jogo, dados);
    if (!/^Outro contractor/.test(cena.titulo || '')) continue;
    if (cena.tipo === 'combate') {
      achados.hostil = true;
      assert.ok(cena.combate.combatentes.some((c) => c.lado === 'inimigos'));
      assert.ok(cena.combate.log.some((l) => l.includes('outro contractor')));
      assert.ok(cena.combate.combatentes.filter((c) => c.lado === 'inimigos').every((c) => !c.capturavel));
    } else {
      achados.amigavel = true;
      assert.equal(estadoDoPvp(jogo).conhecidos.length, 1);
      assert.match(cena.mudancas[0], /Novo contato/);
    }
  }
  assert.ok(achados.amigavel && achados.hostil, JSON.stringify(achados));
});

test('Nah, I’d Win: o mundo do grupo é alvo de PvP mesmo sem Red Eye Orb', async () => {
  const jogo = await partidaDe('alvin');
  const gerar = (v) => gerarContractor(jogo, dados, v);
  let aviso = null;
  for (let d = 0; d < 400 && !aviso; d++) {
    jogo.dia++;
    const msgs = conferirPvpNoDia(jogo, {}, gerar, 100, dados, 'nah');
    if (msgs.length) aviso = msgs[0];
  }
  assert.match(aviso, /alvo de PvP/);
  assert.equal(estadoDoPvp(jogo).contraPendente.semAviso, true);
  const sem = await partidaDe('alvin');
  for (let d = 0; d < 400; d++) {
    sem.dia++;
    assert.deepEqual(conferirPvpNoDia(sem, {}, (v) => gerarContractor(sem, dados, v), 100, dados, 'chance'), []);
  }
});
