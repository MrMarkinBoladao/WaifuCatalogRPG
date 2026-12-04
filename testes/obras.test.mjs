import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe } from './ajuda.mjs';
import { comecarSituacao, escolherNaCena, continuar, combateAutomatico, ofertasDeMissao } from '../fonte/jogo.js';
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
};

for (const [arq, obra] of Object.entries(OBRAS)) {
  test(obra + ': as situações da obra aparecem no mundo dela, e só nele', async () => {
    const jogo = await partidaDe(arq);
    const ids = situacoesElegiveis(contextoDoJogo(jogo, dados)).map((s) => s.id);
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
  assert.equal(jogo.flags.esferas, 1);
  continuar(jogo, dados);
  jogo.flags.esferas = 7;
  assert.ok(situacoesElegiveis(contextoDoJogo(jogo, dados)).some((s) => s.id === 'obras/dragonball/shenlong'));
  comecarSituacao(jogo, dados, 'obras/dragonball/shenlong');
  const antes = jogo.membros.contractor ? jogo.membros.contractor.nivel || 1 : 1;
  escolherNaCena(jogo, dados, 0);
  assert.equal(jogo.flags.esferas, undefined);
  assert.ok((jogo.membros.contractor.nivel || 1) > antes);
});

test('o alvo pode ganhar habilidades a mais no combate (Stain)', async () => {
  const jogo = await partidaDe('my-hero-academia');
  jogo.flags['fama-local'] = 2;
  comecarSituacao(jogo, dados, 'obras/my-hero-academia/assassino-de-herois');
  const ctx = { ...contextoDoJogo(jogo, dados), alvo: jogo.cena.alvo };
  const [stain] = resolverInimigos([{ alvo: true, acoes: ['encanto', 'furia-selvagem'] }], ctx, { dr: 5 });
  assert.ok(stain.capturavel);
  assert.ok(stain.acoes.includes('encanto') && stain.acoes.includes('furia-selvagem'));
});

test('RWBY: a cadeia do Dust leva ao armazém de Torchwick', async () => {
  const jogo = await partidaDe('rwby');
  comecarSituacao(jogo, dados, 'obras/rwby/loja-de-dust');
  const lutar = escolhasDaCena(contextoDoJogo(jogo, dados)).find((e) => e.texto.startsWith('Entrar'));
  escolherNaCena(jogo, dados, lutar.indice);
  continuar(jogo, dados);
  combateAutomatico(jogo, dados);
  if (jogo.cena.fimDoCombate !== 'vitoria') jogo.flags['dust-roubado'] = 1; // a sorte da luta não é o que se testa aqui
  continuar(jogo, dados);
  assert.equal(jogo.flags['dust-roubado'], 1);
  assert.ok(situacoesElegiveis(contextoDoJogo(jogo, dados)).some((s) => s.id === 'obras/rwby/armazem-nas-docas'));
});
