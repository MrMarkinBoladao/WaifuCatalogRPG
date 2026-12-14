import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe, flags } from './ajuda.mjs';
import { irPara, resumoDaHistoria, seguirHistoria, escolherNaCena, continuar, combateAutomatico, descansar } from '../fonte/jogo.js';
import { contextoDoJogo, escolhasDaCena, iniciarSituacao } from '../fonte/situacoes.js';
import { chaveDoMundo, mapaDoMundo, mudarDeLugar } from '../fonte/mundo.js';
import { localAtual } from '../fonte/leitura.js';
import { avaliarCondicao } from '../fonte/condicoes.js';
import { estadoDaMemoria, fatosLembrados } from '../fonte/memoria.js';
import { escolherPeloDiretor } from '../fonte/diretor.js';

const OBRA = 'obras/danmachi/';

// Termina a cena atual escolhendo, em cada escolha, a primeira cujo texto casa com algum padrão.
function terminarCena(jogo, padroes = []) {
  for (let g = 0; g < 30 && jogo.cena; g++) {
    if (jogo.cena.tipo === 'combate') combateAutomatico(jogo, dados);
    else if (jogo.cena.fase === 'escolha') {
      const es = escolhasDaCena(contextoDoJogo(jogo, dados));
      const e = padroes.map((p) => es.find((x) => p.test(x.texto))).find(Boolean) || es[0];
      escolherNaCena(jogo, dados, e.indice);
    } else continuar(jogo, dados);
  }
}

// Joga a campanha inteira escolhendo pelos padrões (na ordem); sem nenhum, a primeira escolha.
async function jogar(padroes, semente = 7) {
  const jogo = await partidaDe('danmachi', semente);
  for (let i = 0; i < 300 && !resumoDaHistoria(jogo, dados).concluida; i++) {
    const h = resumoDaHistoria(jogo, dados);
    if (!h.aqui) irPara(jogo, dados, h.lugares[0].id);
    else if (!h.podeSeguir) descansar(jogo, dados);
    else {
      seguirHistoria(jogo, dados);
      terminarCena(jogo, padroes);
    }
  }
  const est = jogo.campanhas[chaveDoMundo(localAtual(jogo.build))];
  return { jogo, h: resumoDaHistoria(jogo, dados), est };
}

const texto = (x) => (typeof x === 'string' ? x : x.texto);

test('Danmachi, Canon Era: a build carrega o mapa de Orario, e as outras eras usam o genérico', async () => {
  const jogo = await partidaDe('danmachi');
  const ctx = contextoDoJogo(jogo, dados);
  assert.equal(ctx.mapa.id, 'danmachi');
  assert.equal(ctx.lugar.id, 'guilda');
  assert.equal(ctx.mapa.lugares.filter((l) => l.escondido).length, 1);
  assert.ok(mapaDoMundo(dados, { mundo: 'Danmachi', condicao: 'Great Feud' }).generico);
});

test('quem protege a menina de asas passa pelo refúgio e termina como ponte entre dois mundos', async () => {
  const { jogo, h, est } = await jogar([/papelada|registro de prova/, /Segurar o minotauro/, /Fechar a ferida|Esconder a menina/, /Aceitar a aliança/, /Ficar entre os Xenos/]);
  assert.equal(h.concluida, true);
  assert.ok(flags(jogo).xenos >= 4, String(flags(jogo).xenos));
  assert.ok(est.pulados.includes(4), 'a rota das gaiolas devia ficar para trás');
  assert.equal(est.fim, 'ponte-entre-mundos');
  assert.ok(fatosLembrados(jogo, { chave: 'alianca-xenos' }).length >= 1);
});

test('quem vende a menina de asas entra no negócio das gaiolas e termina caçando Xenos', async () => {
  const { jogo, h, est } = await jogar([/papelada|registro de prova/, /Deixar o minotauro/, /Entregar a vouivre/, /Entrar no negócio/, /Caçar os monstros/]);
  assert.equal(h.concluida, true);
  assert.ok(flags(jogo).xenos <= -2, String(flags(jogo).xenos));
  assert.ok(est.pulados.includes(3), 'a rota do refúgio devia ficar para trás');
  assert.equal(est.fim, 'cacador-de-xenos');
  assert.ok(fatosLembrados(jogo, { chave: 'vendeu-wienne' }).length >= 1);
});

test('a cobrança da Soma Familia volta dias depois, com a mesma pessoa, que lembra quem ajudou', async () => {
  const jogo = await partidaDe('danmachi');
  mudarDeLugar(jogo, dados, 'rua-dedalo');
  const sit = dados.jogo.situacoes.find((s) => s.id === OBRA + 'cobranca-da-soma');
  const cena = iniciarSituacao(contextoDoJogo(jogo, dados), sit);
  assert.ok(cena && cena.alvo, 'algum aventureiro devia estar encostado na parede');
  const alvo = cena.alvo;
  terminarCena(jogo, [/Pagar a .taxa./]);
  assert.equal(fatosLembrados(jogo, { chave: 'taxa-da-soma' }).length, 1);
  const [p] = estadoDaMemoria(jogo).pendentes;
  assert.equal(p.situacao, OBRA + 'soma-volta');
  jogo.dia = p.ate;
  const volta = escolherPeloDiretor(contextoDoJogo(jogo, dados));
  assert.equal(volta.id, OBRA + 'soma-volta');
  assert.equal(volta.alvo.chave, alvo.chave);
  assert.ok(volta.paragrafos.some((x) => /não veio pedir socorro/.test(texto(x))));
});

test('a briga na taverna lembra do minotauro do quinto andar', async () => {
  const jogo = await partidaDe('danmachi');
  seguirHistoria(jogo, dados);
  terminarCena(jogo, [/papelada/]);
  irPara(jogo, dados, 'masmorra-alta');
  seguirHistoria(jogo, dados);
  terminarCena(jogo, [/Segurar o minotauro/]);
  assert.ok(fatosLembrados(jogo, { chave: 'minotauro-do-quinto' }).length >= 1);
  mudarDeLugar(jogo, dados, 'fertilidade');
  const sit = dados.jogo.situacoes.find((s) => s.id === OBRA + 'briga-na-fertilidade');
  const cena = iniciarSituacao(contextoDoJogo(jogo, dados), sit);
  assert.ok(cena.paragrafos.some((x) => /segurou o minotauro/.test(texto(x))));
});

test('a promessa dos chifres feita na forja se cumpre nos andares médios', async () => {
  const jogo = await partidaDe('danmachi');
  mudarDeLugar(jogo, dados, 'babel');
  const forja = dados.jogo.situacoes.find((s) => s.id === OBRA + 'encomenda-na-forja');
  assert.ok(iniciarSituacao(contextoDoJogo(jogo, dados), forja));
  terminarCena(jogo, [/Prometer trazer/]);
  mudarDeLugar(jogo, dados, 'rivira');
  const chifres = dados.jogo.situacoes.find((s) => s.id === OBRA + 'chifres-de-minotauro');
  assert.ok(iniciarSituacao(contextoDoJogo(jogo, dados), chifres));
  terminarCena(jogo, [/Pagar o preço/]);
  assert.equal(avaliarCondicao({ promessa: { chave: 'chifres-para-a-forja', estado: 'cumprida' } }, contextoDoJogo(jogo, dados)), true);
});
