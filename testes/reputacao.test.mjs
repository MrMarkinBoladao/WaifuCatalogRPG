import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe } from './ajuda.mjs';
import { calendario, eventosHoje, mudarReputacao, reputacaoCom, depoisDeVencerPessoas, bonusDeReputacao, faccoesDe } from '../fonte/reputacao.js';
import { contextoDoJogo, situacaoElegivel } from '../fonte/situacoes.js';
import { avaliarCondicao } from '../fonte/condicoes.js';
import { irPara } from '../fonte/jogo.js';
import { acharNoBanco } from '../fonte/leitura.js';
import { alvoDoRegistro } from '../fonte/inimigos.js';

const mapaDe = (id) => dados.jogo.mundos.find((m) => m.id === id);

test('calendário: o dia 1 é segunda de primavera; estações de 30 dias', () => {
  assert.deepEqual([calendario(1).semana, calendario(1).estacao], ['segunda', 'primavera']);
  assert.equal(calendario(7).semana, 'domingo');
  assert.equal(calendario(31).estacao, 'verão');
  assert.equal(calendario(121).estacao, 'primavera');
});

test('eventos: semanais e a cada N dias', () => {
  const ft = mapaDe('fairy-tail');
  assert.ok(eventosHoje(ft, 6).some((e) => e.id === 'festa-na-guilda'));
  assert.ok(!eventosHoje(ft, 5).length);
  const th = mapaDe('touhou');
  assert.ok(eventosHoje(th, 10).length && eventosHoje(th, 40).length && !eventosHoje(th, 11).length);
  const rw = mapaDe('rwby');
  assert.ok([20, 21, 22].every((d) => eventosHoje(rw, d).length) && !eventosHoje(rw, 23).length);
});

test('reputação: a facção sobe, os rivais descem pela metade; vencer gente da facção pesa', async () => {
  const jogo = await partidaDe('rwby');
  const ctx = contextoDoJogo(jogo, dados);
  mudarReputacao(jogo, ctx.local, ctx.mapa, 'huntsmen', 10);
  assert.equal(reputacaoCom(jogo, ctx.local, 'huntsmen'), 10);
  assert.equal(reputacaoCom(jogo, ctx.local, 'viloes'), -5);
  const vilao = alvoDoRegistro(acharNoBanco(dados, ctx.mapa.personagens.grupos.viloes[0], 'RWBY'));
  assert.deepEqual(faccoesDe(vilao, ctx.mapa), ['viloes']);
  depoisDeVencerPessoas(ctx, [vilao]);
  assert.equal(reputacaoCom(jogo, ctx.local, 'viloes'), -8);
  assert.equal(reputacaoCom(jogo, ctx.local, 'huntsmen'), 12); // +1,5 arredonda para 2
  assert.equal(avaliarCondicao({ reputacao: { faccao: 'huntsmen', min: 10 } }, ctx), true);
});

test('reputação dá bônus no teste social com gente da facção', async () => {
  const jogo = await partidaDe('rwby');
  const ctx0 = contextoDoJogo(jogo, dados);
  const hunts = alvoDoRegistro(acharNoBanco(dados, ctx0.mapa.personagens.grupos.huntsmen[0], 'RWBY'));
  mudarReputacao(jogo, ctx0.local, ctx0.mapa, 'huntsmen', 55);
  const ctx = { ...contextoDoJogo(jogo, dados, hunts), alvo: hunts };
  assert.equal(bonusDeReputacao(ctx, 'social'), 2);
  assert.equal(bonusDeReputacao(ctx, 'combate'), 0);
});

test('a festa na guilda só acontece no sábado à noite, na guilda', async () => {
  const jogo = await partidaDe('alvin'); // Fairy Tail
  irPara(jogo, dados, 'guilda');
  const sit = dados.jogo.situacoes.find((s) => s.id.endsWith('festa-na-guilda'));
  jogo.dia = 6;
  jogo.periodo = 1;
  assert.ok(!situacaoElegivel(sit, contextoDoJogo(jogo, dados))); // à tarde, ainda não
  jogo.periodo = 2;
  assert.equal(avaliarCondicao({ evento: 'festa-na-guilda' }, contextoDoJogo(jogo, dados)), true);
  assert.ok(situacaoElegivel(sit, contextoDoJogo(jogo, dados)));
  jogo.dia = 5;
  assert.ok(!situacaoElegivel(sit, contextoDoJogo(jogo, dados)));
});
