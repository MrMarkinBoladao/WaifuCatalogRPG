import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe, flags } from './ajuda.mjs';
import { comecarSituacao, escolherNaCena, continuar, combateAutomatico, ofertasDeMissao, irPara, resumoDaBase } from '../fonte/jogo.js';
import { contextoDoJogo, escolhasDaCena, situacoesElegiveis } from '../fonte/situacoes.js';
import { resolverInimigos } from '../fonte/inimigos.js';
import { atualizarOfertas } from '../fonte/missoes.js';

const OBRAS = {
  rwby: 'RWBY',
  naruto: 'Naruto',
  dragonball: 'Dragonball',
  'my-hero-academia': 'My Hero Academia',
  'high-school-dxd': 'High School DxD',
  konosuba: 'Konosuba',
  nekopara: 'Nekopara',
  'the-walking-dead': 'The Walking Dead',
};

for (const [arq, obra] of Object.entries(OBRAS)) {
  test(obra + ': as situações da obra aparecem nos lugares do mundo dela, e só nele', async () => {
    const jogo = await partidaDe(arq);
    const vistas = new Set();
    // Passa por todos os lugares do mapa, nos três períodos.
    for (const l of resumoDaBase(jogo, dados).lugares) {
      jogo.lugares = { [Object.keys(jogo.flags)[0] || '']: l.id };
      irPara(jogo, dados, l.id);
      for (let p = 0; p < 3; p++) {
        jogo.periodo = p;
        for (const s of situacoesElegiveis(contextoDoJogo(jogo, dados))) vistas.add(s.id);
      }
    }
    const ids = [...vistas];
    assert.ok(ids.some((id) => id.startsWith('obras/' + arq + '/')), 'nenhuma situação de ' + obra + ' elegível: ' + ids.join(', '));
    assert.ok(!ids.some((id) => id.startsWith('obras/') && !id.startsWith('obras/' + arq + '/')), 'situação de outra obra elegível');
  });
}

test('missões de obra só são oferecidas no mundo dela', async () => {
  const jogo = await partidaDe('konosuba');
  const ctx = contextoDoJogo(jogo, dados);
  const vistas = new Set();
  for (let i = 0; i < 20; i++) for (const m of atualizarOfertas(ctx, 0, { forcar: true })) vistas.add(m.modelo);
  assert.ok(vistas.has('quest-de-subjugacao'));
  assert.ok(!vistas.has('contrato-de-huntsman') && !vistas.has('missao-rank-b'));
  assert.ok(ofertasDeMissao(jogo, dados).length > 0);
});

test('Dragonball: sete esferas chamam Shenlong, e o desejo apaga as esferas', async () => {
  const jogo = await partidaDe('dragonball');
  comecarSituacao(jogo, dados, 'obras/dragonball/radar');
  escolherNaCena(jogo, dados, 0);
  assert.equal(flags(jogo).esferas, 1);
  continuar(jogo, dados);
  comecarSituacao(jogo, dados, 'obras/dragonball/shenlong');
  const antes = jogo.membros.contractor ? jogo.membros.contractor.nivel || 1 : 1;
  escolherNaCena(jogo, dados, 0);
  assert.equal(flags(jogo).esferas, undefined);
  assert.equal(flags(jogo).desejo, 1);
  assert.ok((jogo.membros.contractor.nivel || 1) > antes);
});

test('o alvo pode ganhar habilidades a mais no combate (Stain)', async () => {
  const jogo = await partidaDe('my-hero-academia');
  comecarSituacao(jogo, dados, 'obras/my-hero-academia/assassino-de-herois');
  const ctx = { ...contextoDoJogo(jogo, dados), alvo: jogo.cena.alvo };
  const [stain] = resolverInimigos([{ alvo: true, acoes: ['encanto', 'furia-selvagem'] }], ctx, { dr: 5 });
  assert.ok(stain.capturavel);
  assert.ok(stain.acoes.includes('encanto') && stain.acoes.includes('furia-selvagem'));
});

test('RWBY: Caçada em campo só sorteia huntsmen, e encontros com pessoas nunca sorteiam Grimm', async () => {
  const jogo = await partidaDe('rwby');
  const ctx = contextoDoJogo(jogo, dados);
  const { candidatosDoBanco } = await import('../fonte/inimigos.js');
  const huntsmen = candidatosDoBanco({ tierMin: 1, tierMax: 10, grupo: 'huntsmen' }, ctx, { dr: 6 }).map((p) => p.nome);
  assert.ok(huntsmen.includes('Ruby Rose') && !huntsmen.includes('Roman Torchwick') && !huntsmen.includes('Beringel'));
  const pessoas = candidatosDoBanco({ tierMin: 1, tierMax: 10 }, ctx, { dr: 6 }).map((p) => p.nome);
  for (const g of ['Beringel', 'Beowolf', 'Ursa', 'Nevermore']) assert.ok(!pessoas.includes(g), g + ' contou como pessoa');
  const criaturas = candidatosDoBanco({ tierMin: 1, tierMax: 10, tipo: 'criatura' }, ctx, { dr: 6 }).map((p) => p.nome);
  assert.ok(criaturas.includes('Beringel'));
});
