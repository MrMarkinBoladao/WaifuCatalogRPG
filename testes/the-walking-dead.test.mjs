import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe, flags } from './ajuda.mjs';
import { irPara, resumoDaHistoria, seguirHistoria, escolherNaCena, continuar, combateAutomatico, descansar } from '../fonte/jogo.js';
import { contextoDoJogo, escolhasDaCena } from '../fonte/situacoes.js';
import { mundosForaDaLista } from '../fonte/viagem.js';
import { chaveDoMundo } from '../fonte/mundo.js';
import { localAtual } from '../fonte/leitura.js';

// Joga a campanha inteira escolhendo, em cada cena, a primeira escolha cujo texto casa com
// algum padrão da lista (na ordem); sem nenhuma, a primeira escolha.
async function jogar(padroes) {
  const jogo = await partidaDe('the-walking-dead');
  for (let i = 0; i < 300 && !resumoDaHistoria(jogo, dados).concluida; i++) {
    const h = resumoDaHistoria(jogo, dados);
    if (!h.aqui) irPara(jogo, dados, h.lugares[0].id);
    else if (!h.podeSeguir) descansar(jogo, dados);
    else {
      seguirHistoria(jogo, dados);
      for (let g = 0; g < 30 && jogo.cena; g++) {
        if (jogo.cena.tipo === 'combate') combateAutomatico(jogo, dados);
        else if (jogo.cena.fase === 'escolha') {
          const es = escolhasDaCena(contextoDoJogo(jogo, dados));
          const e = padroes.map((p) => es.find((x) => p.test(x.texto))).find(Boolean) || es[0];
          escolherNaCena(jogo, dados, e.indice);
        } else continuar(jogo, dados);
      }
    }
  }
  const est = jogo.campanhas[chaveDoMundo(localAtual(jogo.build))];
  return { jogo, h: resumoDaHistoria(jogo, dados), est };
}

test('The Walking Dead fica fora da lista, na condição Telltale Games, com DR 4', () => {
  assert.ok(mundosForaDaLista(dados).some((m) => m.mundo === 'The Walking Dead' && m.condicao === 'Telltale Games' && m.dr === 4));
});

test('quem ajuda segue a rota dos remédios e termina com o grupo', async () => {
  const { jogo, h, est } = await jogar([/Tirar Ruth/, /Convencer Tomás/, /Contar a Grace/, /Dividir a farmácia/, /Tirar todo mundo/]);
  assert.equal(h.concluida, true);
  assert.ok(flags(jogo).humanidade >= 2, String(flags(jogo).humanidade));
  assert.ok(est.pulados.includes(4), 'a rota da despensa devia ficar para trás');
  assert.ok(['comunidade', 'os-que-restaram'].includes(est.fim), est.fim);
  assert.ok(jogo.diario.some((d) => /Os primeiros dias: fim \(/.test(d.texto || d)));
});

test('quem toma e larga segue a rota da despensa e termina como o lobo', async () => {
  const { jogo, h, est } = await jogar([/Pegar a mochila do banco/, /Arrombar/, /Denunciar/, /Tomar a despensa/, /Segurar o portão/]);
  assert.equal(h.concluida, true);
  assert.ok(est.pulados.includes(3), 'a rota dos remédios devia ficar para trás');
  assert.equal(est.fim, 'lobo');
  assert.equal(h.final, 'O lobo');
});

test('quem foge sozinho da horda tem o final sozinho, seja qual for o caminho', async () => {
  const { est, h } = await jogar([/Tirar Ruth/, /Convencer Tomás/, /Contar a Grace/, /Dividir a farmácia/, /sair sozinho/]);
  assert.equal(est.fim, 'ninguem-para-tras');
  assert.equal(h.final, 'Sozinho');
});
