import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados } from './ajuda.mjs';
import { novoCombate, avancar, agir, lutarAutomatico, atorAtual, acoesDoAtor, chanceDeCapturaDe } from '../fonte/combate.js';
import { atributosDoTier } from '../fonte/regras.js';
import { novaSorte } from '../fonte/sorte.js';

function base(nome, tier, extra = {}) {
  return { nome, tierNum: tier, atributos: atributosDoTier(tier), tags: [], acoes: [], ...extra };
}

test('a luta acaba no automático, e o lado mais forte costuma vencer', () => {
  let vitorias = 0;
  for (let s = 1; s <= 20; s++) {
    const c = novoCombate({ grupo: [base('Forte', 7, { ehContractor: true, chave: 'contractor' })], inimigos: [base('Fraco', 5)] });
    lutarAutomatico(c, dados, novaSorte(s));
    assert.ok(['vitoria', 'derrota', 'fuga'].includes(c.fim));
    if (c.fim === 'vitoria') vitorias++;
  }
  assert.ok(vitorias >= 18, 'vitórias: ' + vitorias);
});

test('Defense x2 deixa o grupo imune ao poder da tag', () => {
  const sorte = novaSorte(3);
  const c = novoCombate({
    grupo: [base('Alvo', 5, { ehContractor: true })],
    inimigos: [base('Encantadora', 5, { acoes: ['encanto'] })],
    defesas: { ps: 2 },
  });
  // A inimiga só usa o encanto
  c.combatentes[1].velocidade = 99;
  for (let i = 0; i < 6 && !c.fim; i++) {
    c.combatentes[1].recargas = {};
    const ator = avancar(c, dados, sorte);
    if (ator) agir(c, { acao: 'defender' }, dados, sorte);
  }
  assert.ok(!c.combatentes[0].estados.atordoado);
  assert.ok(c.log.some((l) => l.includes('imunidade')) || !c.log.some((l) => l.includes('Encanto')));
});

test('captura: o botão aparece com meio de captura e a chance sobe com o alvo ferido', () => {
  const sorte = novaSorte(5);
  const c = novoCombate({
    grupo: [base('Contractor', 5, { ehContractor: true })],
    inimigos: [base('Alvo', 5, { capturavel: true })],
    meiosDeCaptura: [{ nome: 'Seal of Approval', bonus: 10 }],
  });
  c.combatentes[0].velocidade = 99;
  const ator = avancar(c, dados, sorte);
  assert.equal(ator.nome, 'Contractor');
  assert.ok(acoesDoAtor(c, ator, dados).some((a) => a.id === 'capturar'));
  const alvo = c.combatentes[1];
  const cheia = chanceDeCapturaDe(c, alvo);
  alvo.pv = Math.round(alvo.pvMax * 0.1);
  assert.ok(chanceDeCapturaDe(c, alvo) > cheia + 0.3);
  // Sem meio de captura, não há botão.
  const sem = novoCombate({ grupo: [base('C', 5, { ehContractor: true })], inimigos: [base('A', 5, { capturavel: true })] });
  sem.combatentes[0].velocidade = 99;
  const a2 = avancar(sem, dados, sorte);
  assert.ok(!acoesDoAtor(sem, a2, dados).some((a) => a.id === 'capturar'));
});

test('capturar um alvo muito ferido acaba a luta com captura', () => {
  let capturou = false;
  for (let s = 1; s <= 10 && !capturou; s++) {
    const sorte = novaSorte(s);
    const c = novoCombate({
      grupo: [base('Contractor', 6, { ehContractor: true })],
      inimigos: [base('Alvo', 4, { capturavel: true, ref: { nome: 'Alvo', obra: 'Obra', tier: 4 } })],
      meiosDeCaptura: [{ nome: 'Seal', bonus: 10 }],
    });
    c.combatentes[0].velocidade = 99;
    c.combatentes[1].pv = 1;
    const ator = avancar(c, dados, sorte);
    agir(c, { acao: 'capturar', alvo: c.combatentes[1].id }, dados, sorte);
    if (c.capturados.length) {
      capturou = true;
      assert.equal(c.fim, 'vitoria');
      assert.equal(c.capturados[0].nome, 'Alvo');
    }
    assert.ok(ator);
  }
  assert.ok(capturou);
});
