import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe, flags } from './ajuda.mjs';
import { irPara, resumoDaHistoria, seguirHistoria, escolherNaCena, continuar, combateAutomatico, descansar } from '../fonte/jogo.js';
import { contextoDoJogo, escolhasDaCena, iniciarSituacao } from '../fonte/situacoes.js';
import { chaveDoMundo, mapaDoMundo } from '../fonte/mundo.js';
import { localAtual } from '../fonte/leitura.js';
import { estadoDaMemoria, fatosLembrados } from '../fonte/memoria.js';
import { escolherPeloDiretor } from '../fonte/diretor.js';

// Joga a campanha inteira escolhendo, em cada cena, a primeira escolha cujo texto casa com
// algum padrão da lista (na ordem); sem nenhuma, a primeira escolha.
async function jogar(padroes) {
  const jogo = await partidaDe('black-clover');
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

function escolherPorTexto(jogo, padrao) {
  const es = escolhasDaCena(contextoDoJogo(jogo, dados));
  const e = es.find((x) => padrao.test(x.texto));
  assert.ok(e, 'escolha não encontrada: ' + padrao + ' em ' + es.map((x) => x.texto).join(' | '));
  escolherNaCena(jogo, dados, e.indice);
}

test('o mapa do Reino do Trevo carrega para a build, com tema, moeda e um lugar escondido', async () => {
  const jogo = await partidaDe('black-clover');
  const mapa = mapaDoMundo(dados, localAtual(jogo.build));
  assert.equal(mapa.id, 'black-clover');
  assert.equal(contextoDoJogo(jogo, dados).lugar.id, 'hage');
  assert.ok(mapa.tema && mapa.moeda);
  assert.equal(mapa.lugares.filter((l) => l.escondido).length, 1);
});

test('quem protege os plebeus segue a rota da Cidade-Castelo e ganha um lugar entre os Cavaleiros', async () => {
  const { jogo, h, est } = await jogar([/Ir até o examinador/, /Enfrentar o mago/, /Ficar ao lado dos Cavaleiros/, /Segurar a rua/, /Lutar com as bruxas/]);
  assert.equal(h.concluida, true);
  assert.ok(flags(jogo).honra >= 3, String(flags(jogo).honra));
  assert.ok(est.pulados.includes(4), 'a rota do preço da informação devia ficar para trás');
  assert.equal(est.fim, 'cavaleiros');
  assert.equal(fatosLembrados(jogo, { chave: 'capital-defendida' }).length, 1);
  // A Cidade-Castelo lembra a noite do ataque.
  irPara(jogo, dados, 'capital');
  const cena = iniciarSituacao(contextoDoJogo(jogo, dados), dados.jogo.situacoes.find((s) => s.id === 'obras/black-clover/nobre-na-cidade'));
  assert.ok(cena.paragrafos.some((p) => /noite do ataque/.test(p)));
});

test('quem vende e saqueia segue a rota do preço da informação e termina do lado da sombra', async () => {
  const { jogo, h, est } = await jogar([/Apostar com os nobres/, /Não se meter/, /Vender ao capitão/, /Vender o mapa e não/, /Mostrar ao Olho/]);
  assert.equal(h.concluida, true);
  assert.ok(est.pulados.includes(3), 'a rota da Cidade-Castelo devia ficar para trás');
  assert.equal(est.fim, 'sombra');
  assert.equal(h.final, 'Do lado da sombra');
  assert.equal(fatosLembrados(jogo, { chave: 'vendeu-ao-olho' }).length, 1);
});

test('o cavaleiro entregue ao Diamante volta dias depois e lembra quem o vendeu', async () => {
  const jogo = await partidaDe('black-clover');
  irPara(jogo, dados, 'fronteira');
  const cena = iniciarSituacao(contextoDoJogo(jogo, dados), dados.jogo.situacoes.find((s) => s.id === 'obras/black-clover/mago-ferido'));
  assert.ok(cena && cena.alvo);
  const alvo = cena.alvo;
  escolherPorTexto(jogo, /^Entregar/);
  continuar(jogo, dados);
  const pend = estadoDaMemoria(jogo).pendentes;
  assert.equal(pend.length, 1);
  assert.equal(pend[0].situacao, 'obras/black-clover/cavaleiro-cobra');
  jogo.dia = pend[0].ate;
  const volta = escolherPeloDiretor(contextoDoJogo(jogo, dados));
  assert.equal(volta.id, 'obras/black-clover/cavaleiro-cobra');
  assert.equal(volta.alvo.nome, alvo.nome);
  assert.ok(volta.paragrafos.some((p) => /O olhar é o mesmo da fronteira/.test(p)));
});

test('o cavaleiro escondido no capim volta para pagar a dívida', async () => {
  const jogo = await partidaDe('black-clover');
  irPara(jogo, dados, 'fronteira');
  const cena = iniciarSituacao(contextoDoJogo(jogo, dados), dados.jogo.situacoes.find((s) => s.id === 'obras/black-clover/mago-ferido'));
  const alvo = cena.alvo;
  escolherPorTexto(jogo, /^Esconder/);
  continuar(jogo, dados);
  const pend = estadoDaMemoria(jogo).pendentes;
  assert.equal(pend[0].situacao, 'obras/black-clover/cavaleiro-retribui');
  irPara(jogo, dados, 'saussy');
  jogo.dia = pend[0].ate;
  const volta = escolherPeloDiretor(contextoDoJogo(jogo, dados));
  assert.equal(volta.id, 'obras/black-clover/cavaleiro-retribui');
  assert.equal(volta.alvo.nome, alvo.nome);
  assert.ok(volta.paragrafos.some((p) => /capim alto de Kiten/.test(p)));
});
