import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe } from './ajuda.mjs';
import { precoDePessoa, comprarPessoaDoBanco, mestresPossiveis, buscarPessoas } from '../fonte/jogo.js';
import { lancarCreditos } from '../fonte/escrita.js';
import { membrosDaPartida } from '../fonte/grupo.js';
import { tierComoNumero } from '../fonte/regras.js';

// Alguém do banco, da obra de um membro do séquito, com tier menor que o dele.
function seguidorPossivel(jogo) {
  for (const m of membrosDaPartida(jogo, dados).filter((x) => !x.ehContractor && x.obra)) {
    const p = buscarPessoas(jogo, dados, m.obra, 400).find((x) => !x.naBuild && x.preco && tierComoNumero(x.tier) < m.tierNum);
    if (p) return { mestre: m, p };
  }
  return null;
}

test('Slightly Used: 30% mais barata e chega com a relação mais fria', async () => {
  const jogo = await partidaDe('alvin');
  lancarCreditos(jogo, 'teste', 2000);
  const p = buscarPessoas(jogo, dados, 'konosuba', 400).find((x) => !x.naBuild && x.preco >= 10);
  const cheio = precoDePessoa(jogo, dados, p);
  const usado = precoDePessoa(jogo, dados, p, { usado: true });
  assert.ok(usado.usado);
  assert.ok(usado.custo < cheio.custo, usado.custo + ' < ' + cheio.custo);
  assert.equal(cheio.custo - usado.custo, Math.round(cheio.custo * 0.3), 'desconto de 30%');
  const r = comprarPessoaDoBanco(jogo, dados, p, { usado: true });
  assert.ok(r.ok);
  assert.equal(jogo.membros[r.chave].relacao.amizade, 10);
  assert.equal(jogo.membros[r.chave].relacao.confianca, 20);
  assert.ok(jogo.build.companions.some((c) => c.nome === p.nome && c.perk === 'slightly-used'));
});

test('follower: metade do preço, só de alguém da mesma obra e de tier maior', async () => {
  const jogo = await partidaDe('alvin');
  lancarCreditos(jogo, 'teste', 2000);
  const achado = seguidorPossivel(jogo);
  assert.ok(achado, 'o teste precisa de um follower possível na build do alvin');
  const { mestre, p } = achado;
  assert.ok(mestresPossiveis(jogo, dados, p).some((m) => m.nome === mestre.nome));
  const cheio = precoDePessoa(jogo, dados, p);
  const follower = precoDePessoa(jogo, dados, p, { mestre: mestre.nome });
  assert.equal(follower.custo, cheio.custo - Math.floor(cheio.custo / 2));
  assert.equal(precoDePessoa(jogo, dados, p, { mestre: 'Ninguém' }).pode, false);
  assert.throws(() => comprarPessoaDoBanco(jogo, dados, p, { mestre: 'Ninguém' }));
  const r = comprarPessoaDoBanco(jogo, dados, p, { mestre: mestre.nome });
  assert.ok(r.ok);
  const linha = jogo.build.companions.find((c) => c.nome === p.nome);
  assert.equal(linha.papel, 'follower');
  assert.equal(linha.de, mestre.nome);
});
