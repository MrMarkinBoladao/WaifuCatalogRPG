import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe } from './ajuda.mjs';
import { explorar, escolherNaCena, continuar, previaDoImproviso, improvisar, seguirHistoria } from '../fonte/jogo.js';
import { escolhasDaCena, contextoDoJogo } from '../fonte/situacoes.js';
import { acompanharCena, registrarJogador, registrarSistema, MAX_CONVERSA, ultimasDaConversa } from '../fonte/narrativa.js';

function terminarCena(jogo) {
  let n = 0;
  while (jogo.cena && n++ < 20) {
    if (jogo.cena.tipo === 'combate') {
      jogo.cena = null;
      break;
    }
    if (jogo.cena.fase === 'escolha') escolherNaCena(jogo, dados, escolhasDaCena(contextoDoJogo(jogo, dados))[0].indice);
    else continuar(jogo, dados);
  }
}

test('as cenas trazem falas do séquito e a conversa guarda cena e resultado', async () => {
  const jogo = await partidaDe('konosuba', 3);
  let comVoz = 0;
  for (let i = 0; i < 8; i++) {
    const c = explorar(jogo, dados);
    acompanharCena(jogo);
    if (c.fase === 'escolha') {
      if ((c.vozes || []).length) comVoz++;
      for (const v of c.vozes || []) assert.ok(v.fala && v.texto && v.momento, 'voz completa');
      escolherNaCena(jogo, dados, escolhasDaCena(contextoDoJogo(jogo, dados))[0].indice);
      acompanharCena(jogo);
      acompanharCena(jogo); // a mesma cena não entra duas vezes
    }
    terminarCena(jogo);
  }
  assert.ok(comVoz >= 4, 'a maioria das cenas abre com alguém do séquito falando');
  const tipos = jogo.conversa.map((e) => e.tipo);
  assert.ok(tipos.includes('cena') && tipos.includes('resultado'));
  const pares = jogo.conversa.filter((e, i, a) => i && e.tipo === a[i - 1].tipo && e.titulo === a[i - 1].titulo && e.tipo === 'resultado');
  assert.equal(pares.length, 0, 'sem resultado duplicado');
});

test('a sugestão do séquito aponta uma escolha que existe e tem teste', async () => {
  const jogo = await partidaDe('konosuba', 5);
  let achou = 0;
  for (let i = 0; i < 12; i++) {
    const c = explorar(jogo, dados);
    const sug = (c.vozes || []).find((v) => v.momento === 'sugestao');
    if (sug) {
      const es = escolhasDaCena(contextoDoJogo(jogo, dados));
      const e = es.find((x) => x.indice === sug.indice);
      assert.ok(e && e.teste, 'a escolha sugerida existe e tem teste');
      assert.ok(!e.teste.membro.ehContractor);
      achou++;
    }
    terminarCena(jogo);
  }
  assert.ok(achou >= 1);
});

test('improviso: a prévia não muda a partida; a ação faz um teste e só dá efeitos pequenos', async () => {
  const jogo = await partidaDe('konosuba', 9);
  const modelos = dados.jogo.interpretador.improvisos;
  const foto = () => JSON.stringify([jogo.sorte, jogo.dia, jogo.periodo, jogo.membros, jogo.build.creditos, jogo.diario.length, jogo.cena, jogo.memoria]);
  const antes = foto();
  const p = previaDoImproviso(jogo, dados, { modelo: modelos[0].id });
  assert.ok(foto() === antes, 'a prévia não mexe na partida');
  assert.ok(p.chance > 0 && p.chance < 1 && p.membro && /Gasta um período/.test(p.texto));
  for (const m of modelos.slice(0, 15)) {
    const creditos = jogo.build.creditos;
    const c = improvisar(jogo, dados, { modelo: m.id });
    assert.equal(c.fase, 'resultado');
    assert.equal(c.paragrafos.length, 2);
    assert.ok(c.teste && typeof c.teste.sucesso === 'boolean');
    assert.ok(Math.abs((jogo.build.creditos || 0) - (creditos || 0)) <= 20, 'créditos mudam pouco');
    assert.ok(!c.pendente, 'improviso não abre luta nem cena nova');
    continuar(jogo, dados);
  }
  assert.throws(() => improvisar(jogo, dados, { modelo: 'nao-existe' }));
});

test('improviso com uma companion escolhida usa ela no teste', async () => {
  const jogo = await partidaDe('konosuba', 2);
  const m = dados.jogo.interpretador.improvisos.find((x) => x.tipo === 'fisico');
  const comp = Object.keys(jogo.membros).find((k) => k !== 'contractor' && jogo.membros[k].ativo !== false);
  const p = previaDoImproviso(jogo, dados, { modelo: m.id, companion: comp });
  const c = improvisar(jogo, dados, { modelo: m.id, companion: comp });
  assert.equal(c.teste.chave, comp);
  assert.equal(c.teste.membro, p.membro);
});

test('a conversa guarda o que o jogador escreve e fica limitada', async () => {
  const jogo = await partidaDe('konosuba', 1);
  registrarJogador(jogo, 'vou explorar a cidade', 'Explorar');
  registrarSistema(jogo, ['Um dia novo começa.'], 'Dia 2');
  assert.equal(ultimasDaConversa(jogo, 2)[0].tipo, 'jogador');
  for (let i = 0; i < MAX_CONVERSA + 20; i++) registrarSistema(jogo, ['linha ' + i]);
  assert.equal(jogo.conversa.length, MAX_CONVERSA);
  assert.ok(jogo.conversa[jogo.conversa.length - 1].n > MAX_CONVERSA);
});

test('a luta da campanha tem falas antes e depois', async () => {
  const jogo = await partidaDe('konosuba', 4);
  let antes = 0;
  let depois = 0;
  for (let i = 0; i < 30 && (antes === 0 || depois === 0); i++) {
    const c = explorar(jogo, dados);
    let n = 0;
    while (jogo.cena && n++ < 20) {
      if (jogo.cena.tipo === 'combate') {
        if ((jogo.cena.vozes || []).some((v) => v.momento === 'antesDaLuta')) antes++;
        const { combateAutomatico } = await import('../fonte/jogo.js');
        const fim = combateAutomatico(jogo, dados);
        if ((fim.vozes || []).some((v) => /depoisDa|aliadoCaiu/.test(v.momento))) depois++;
      } else if (jogo.cena.fase === 'escolha') escolherNaCena(jogo, dados, escolhasDaCena(contextoDoJogo(jogo, dados)).slice(-1)[0].indice);
      else continuar(jogo, dados);
    }
    void c;
  }
  assert.ok(antes > 0, 'alguém fala antes de uma luta');
  assert.ok(depois > 0, 'alguém fala depois de uma luta');
});
