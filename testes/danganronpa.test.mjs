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
  const jogo = await partidaDe('danganronpa');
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

test('o mapa da Pico da Esperança vale na condição Fall of Hope\'s Peak e carrega para a build', async () => {
  const jogo = await partidaDe('danganronpa');
  const mapa = mapaDoMundo(dados, localAtual(jogo.build));
  assert.equal(mapa.id, 'danganronpa');
  assert.equal(contextoDoJogo(jogo, dados).lugar.id, 'bairro-da-academia');
  assert.ok(mapa.tema && mapa.moeda);
  assert.equal(mapa.lugares.filter((l) => l.escondido).length, 1);
  // As outras condições (os jogos de morte) usam o mapa genérico.
  assert.notEqual(mapaDoMundo(dados, { mundo: 'Danganronpa', condicao: 'V3', dr: 4 }).id, 'danganronpa');
});

test('quem protege os alunos segue a rota da reunião trancada e fecha a escola-abrigo', async () => {
  const { jogo, h, est } = await jogar([/Mostrar os papéis e pedir/, /faxina-desafio/, /Conversar com os alunos da reserva/, /Arrombar/, /lacrar o prédio/]);
  assert.equal(h.concluida, true);
  assert.ok(flags(jogo).esperanca >= 3, String(flags(jogo).esperanca));
  assert.ok(est.pulados.includes(4), 'a rota da marcha devia ficar para trás');
  assert.equal(est.fim, 'abrigo');
  assert.equal(fatosLembrados(jogo, { chave: 'conselho-salvo' }).length, 1);
});

test('quem lucra com a revolta segue a rota da marcha e termina vendendo o fim', async () => {
  const { jogo, h, est } = await jogar([/Denunciar o aluno/, /Vender à coordenação/, /Ajudar a espalhar/, /Filmar tudo/, /Levar as gravações/]);
  assert.equal(h.concluida, true);
  assert.ok(est.pulados.includes(3), 'a rota da reunião trancada devia ficar para trás');
  assert.equal(est.fim, 'desespero');
  assert.equal(h.final, 'Os que venderam o fim');
  assert.ok(flags(jogo).esperanca <= -2);
});

test('o aluno roubado no beco volta dias depois e lembra quem riu junto', async () => {
  const jogo = await partidaDe('danganronpa');
  const cena = iniciarSituacao(contextoDoJogo(jogo, dados), dados.jogo.situacoes.find((s) => s.id === 'obras/danganronpa/talento-em-apuros'));
  assert.ok(cena && cena.alvo);
  const alvo = cena.alvo;
  escolherPorTexto(jogo, /divide o que tiver/);
  continuar(jogo, dados);
  const pend = estadoDaMemoria(jogo).pendentes;
  assert.equal(pend.length, 1);
  assert.equal(pend[0].situacao, 'obras/danganronpa/o-aluno-volta');
  jogo.dia = pend[0].ate;
  const volta = escolherPeloDiretor(contextoDoJogo(jogo, dados));
  assert.equal(volta.id, 'obras/danganronpa/o-aluno-volta');
  assert.equal(volta.alvo.nome, alvo.nome);
  assert.ok(volta.paragrafos.some((p) => /da poça e de quem riu junto/.test(p)));
});

test('o aluno defendido no beco volta para retribuir', async () => {
  const jogo = await partidaDe('danganronpa');
  const cena = iniciarSituacao(contextoDoJogo(jogo, dados), dados.jogo.situacoes.find((s) => s.id === 'obras/danganronpa/talento-em-apuros'));
  const alvo = cena.alvo;
  escolherPorTexto(jogo, /^Mandar os três/);
  for (let g = 0; g < 20 && jogo.cena; g++) {
    if (jogo.cena.tipo === 'combate') combateAutomatico(jogo, dados);
    else continuar(jogo, dados);
  }
  const pend = estadoDaMemoria(jogo).pendentes;
  assert.equal(pend[0].situacao, 'obras/danganronpa/o-aluno-volta');
  jogo.dia = pend[0].ate;
  const volta = escolherPeloDiretor(contextoDoJogo(jogo, dados));
  assert.equal(volta.alvo.nome, alvo.nome);
  assert.ok(volta.paragrafos.some((p) => /Lembra do beco atrás da loja/.test(p)));
  const es = escolhasDaCena(contextoDoJogo(jogo, dados)).map((e) => e.texto);
  assert.ok(es.some((t) => /Aceitar o presente/.test(t)));
  assert.ok(!es.some((t) => /Pedir desculpas/.test(t)));
});

test('a promessa feita na fonte vira escolha na loja de usados', async () => {
  const jogo = await partidaDe('danganronpa');
  irPara(jogo, dados, 'praca-da-fonte');
  iniciarSituacao(contextoDoJogo(jogo, dados), dados.jogo.situacoes.find((s) => s.id === 'obras/danganronpa/ultimate-no-patio'));
  escolherPorTexto(jogo, /^Prometer/);
  continuar(jogo, dados);
  irPara(jogo, dados, 'bairro-da-academia');
  iniciarSituacao(contextoDoJogo(jogo, dados), dados.jogo.situacoes.find((s) => s.id === 'obras/danganronpa/loja-de-usados'));
  assert.ok(escolhasDaCena(contextoDoJogo(jogo, dados)).some((e) => /Achar a peça/.test(e.texto)));
});
