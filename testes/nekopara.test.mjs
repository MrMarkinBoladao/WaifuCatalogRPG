import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe, flags } from './ajuda.mjs';
import { irPara, resumoDaHistoria, seguirHistoria, escolherNaCena, continuar, combateAutomatico, descansar, resumoDaBase } from '../fonte/jogo.js';
import { contextoDoJogo, escolhasDaCena } from '../fonte/situacoes.js';
import { mundosForaDaLista } from '../fonte/viagem.js';
import { listaDeMundos } from '../fonte/leitura.js';
import { registrarCaptura } from '../fonte/escrita.js';
import { membrosDaPartida } from '../fonte/grupo.js';
import { estadoDaIdade } from '../fonte/idades.js';
import { podeTerRomance, ligarRomance } from '../fonte/relacoes.js';

function resolverCena(jogo) {
  for (let g = 0; g < 30 && jogo.cena; g++) {
    if (jogo.cena.tipo === 'combate') combateAutomatico(jogo, dados);
    else if (jogo.cena.fase === 'escolha') escolherNaCena(jogo, dados, escolhasDaCena(contextoDoJogo(jogo, dados))[0].indice);
    else continuar(jogo, dados);
  }
}

test('Nekopara fica fora da lista oficial, mas o portal sorteia (DR 2 da tabela não oficial)', () => {
  assert.ok(!listaDeMundos(dados).some((m) => m.mundo === 'Nekopara'));
  assert.ok(mundosForaDaLista(dados).some((m) => m.mundo === 'Nekopara' && m.condicao === '' && m.dr === 2));
});

test('Nekopara: começa na rua comercial e a campanha da La Soleil vai até a prova do sino', async () => {
  const jogo = await partidaDe('nekopara');
  assert.equal(resumoDaBase(jogo, dados).lugar.id, 'rua-comercial');
  for (let i = 0; i < 200 && !resumoDaHistoria(jogo, dados).concluida; i++) {
    const h = resumoDaHistoria(jogo, dados);
    if (!h.aqui) irPara(jogo, dados, h.lugares[0].id);
    else if (!h.podeSeguir) {
      if (h.periodoCerto === 'manha') descansar(jogo, dados);
      else descansar(jogo, dados);
    } else {
      seguirHistoria(jogo, dados);
      resolverCena(jogo);
    }
  }
  const fim = resumoDaHistoria(jogo, dados);
  assert.equal(fim.titulo, 'La Soleil abre as portas');
  assert.equal(fim.concluida, true);
  assert.equal(flags(jogo)['la-soleil'], 4);
});

test('Nekopara: ninguém tem idade conhecida, e o romance não vale para ninguém', async () => {
  const jogo = await partidaDe('nekopara');
  ligarRomance(jogo, true);
  for (const nome of ['Vanilla & Chocola', 'Shigure Minaduki', 'Azuki', 'Maple', 'Coconut', 'Cinnamon']) {
    registrarCaptura(jogo, dados, { nome, obra: 'Nekopara' });
  }
  for (const m of membrosDaPartida(jogo, dados).filter((x) => !x.ehContractor)) {
    assert.equal(estadoDaIdade(jogo, dados, m).estado, 'desconhecida', m.nome);
    assert.equal(podeTerRomance(jogo, dados, m), false, m.nome);
  }
});
