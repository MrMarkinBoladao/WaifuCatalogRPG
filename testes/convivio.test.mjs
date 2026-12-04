import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe } from './ajuda.mjs';
import { comecarSituacao, escolherNaCena } from '../fonte/jogo.js';
import { membrosDaPartida } from '../fonte/grupo.js';
import { lacoEntre, relacaoDoMembro, reacaoAoCombate } from '../fonte/relacoes.js';

const companionsDe = (jogo) => membrosDaPartida(jogo, dados).filter((m) => !m.ehContractor);

test('dupla: a cena escolhe duas companions com o laço pedido e mexe no laço entre elas', async () => {
  const jogo = await partidaDe('naruto');
  const [a, b, c] = companionsDe(jogo);
  // Fogueira pede amizade 35+: as três são da mesma obra (30), então ninguém serve ainda.
  assert.equal(comecarSituacao(jogo, dados, 'sequito/convivio/duas-na-fogueira'), null);
  lacoEntre(jogo, a, b).amizade = 50;
  const cena = comecarSituacao(jogo, dados, 'sequito/convivio/duas-na-fogueira');
  assert.ok(cena);
  const par = [cena.companion.nome, cena.companion2.nome].sort();
  assert.deepEqual(par, [a.nome, b.nome].sort());
  assert.ok(cena.paragrafos.some((p) => p.includes(cena.companion2.nome)));
  const antes = relacaoDoMembro(jogo, dados, a).amizade;
  escolherNaCena(jogo, dados, 0);
  assert.equal(lacoEntre(jogo, a, b).amizade, 53);
  assert.equal(relacaoDoMembro(jogo, dados, a).amizade, antes + 2);
  assert.ok(jogo.cena.mudancas.some((m) => m.includes(' e ') && /Amizade \+3/.test(m)));
  assert.equal(lacoEntre(jogo, a, c).amizade, 30);
});

test('dupla: briga só com laço fraco; deixar passar o ciúme cria rivalidade', async () => {
  const jogo = await partidaDe('naruto');
  const [a, b] = companionsDe(jogo);
  for (const m of companionsDe(jogo)) relacaoDoMembro(jogo, dados, m).amizade = 10;
  assert.equal(comecarSituacao(jogo, dados, 'sequito/convivio/atencao-dividida'), null); // pede amizade 45+ com o contractor
  relacaoDoMembro(jogo, dados, a).amizade = 60;
  relacaoDoMembro(jogo, dados, b).amizade = 60;
  const cena = comecarSituacao(jogo, dados, 'sequito/convivio/atencao-dividida');
  assert.ok(cena);
  escolherNaCena(jogo, dados, 2);
  const x = companionsDe(jogo).find((m) => m.chave === cena.companion.chave);
  const y = companionsDe(jogo).find((m) => m.chave === cena.companion2.chave);
  assert.equal(lacoEntre(jogo, x, y).rivalidade, 5);
  assert.equal(relacaoDoMembro(jogo, dados, x).amizade, 57);
});

test('reação ao fim da luta: fala de quem lutou, pelo traço, sem sorteio', async () => {
  const jogo = await partidaDe('naruto');
  const sakura = companionsDe(jogo).find((m) => m.nome === 'Haruno Sakura'); // competitiva, leal
  const [v] = reacaoAoCombate(jogo, dados, [sakura], 'vitoria');
  assert.ok(dados.jogo.personalidades.reacoes.vitoria.competitiva.map((t) => t.replace('{companion}', 'Haruno Sakura')).includes(v));
  const tenten = companionsDe(jogo).find((m) => m.nome === 'Tenten');
  const [d] = reacaoAoCombate(jogo, dados, [tenten], 'derrota');
  assert.ok(d.includes('Tenten'));
  assert.deepEqual(reacaoAoCombate(jogo, dados, [sakura], 'vitoria'), [v]);
});

test('cotidiano: interesse escolhe quem chama o contractor; comemoração pede 5 vitórias', async () => {
  const { acharSituacao } = await import('../fonte/situacoes.js');
  const jogo = await partidaDe('naruto');
  const cena = comecarSituacao(jogo, dados, 'sequito/cotidiano/treino-por-conta');
  assert.ok(['Haruno Sakura', 'Tenten', 'Temari'].includes(cena.companion.nome), cena.companion.nome);
  jogo.cena = null;
  assert.equal(comecarSituacao(jogo, dados, 'sequito/cotidiano/livraria'), null); // ninguém do séquito gosta de leitura
  jogo.cena = null;
  const sit = acharSituacao(dados, 'sequito/cotidiano/comemoracao');
  const { avaliarCondicao } = await import('../fonte/condicoes.js');
  const ctx = { jogo, dados };
  assert.equal(avaliarCondicao(sit.quando, ctx), false);
  jogo.estatisticas.vitorias = 5;
  assert.equal(avaliarCondicao(sit.quando, ctx), true);
});

test('romance: só com a opção ligada e para quem é adulta pela idade (Wiz sim, Yunyun com 13 não)', async () => {
  const { ligarRomance, mudarRelacao, podeTerRomance } = await import('../fonte/relacoes.js');
  const jogo = await partidaDe('konosuba'); // Kai, com Wiz e Yunyun
  const [wiz, yunyun] = ['Wiz', 'Yunyun'].map((n) => companionsDe(jogo).find((m) => m.nome === n));
  assert.equal(podeTerRomance(jogo, dados, wiz), false); // desligado por padrão
  mudarRelacao(jogo, dados, wiz, { romance: 20 });
  assert.equal(relacaoDoMembro(jogo, dados, wiz).romance || 0, 0);
  ligarRomance(jogo, true);
  assert.equal(podeTerRomance(jogo, dados, wiz), true);
  assert.equal(podeTerRomance(jogo, dados, yunyun), false); // 13 anos
  mudarRelacao(jogo, dados, wiz, { romance: 20 });
  mudarRelacao(jogo, dados, yunyun, { romance: 20 });
  assert.equal(relacaoDoMembro(jogo, dados, yunyun).romance || 0, 0);
  const cena = comecarSituacao(jogo, dados, 'sequito/romance/entardecer');
  assert.equal(cena.companion.nome, 'Wiz');
  escolherNaCena(jogo, dados, 0);
  assert.equal(relacaoDoMembro(jogo, dados, wiz).romance, 24);
});
