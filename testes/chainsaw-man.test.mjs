import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe, flags } from './ajuda.mjs';
import { irPara, resumoDaHistoria, seguirHistoria, escolherNaCena, continuar, combateAutomatico, descansar } from '../fonte/jogo.js';
import { contextoDoJogo, escolhasDaCena, iniciarSituacao, escolher } from '../fonte/situacoes.js';
import { chaveDoMundo } from '../fonte/mundo.js';
import { localAtual } from '../fonte/leitura.js';
import { escolherPeloDiretor } from '../fonte/diretor.js';
import { fatosLembrados, estadoDaMemoria } from '../fonte/memoria.js';
import { avaliarCondicao } from '../fonte/condicoes.js';

// Joga a campanha inteira escolhendo, em cada cena, a primeira escolha cujo texto casa com
// algum padrão da lista (na ordem); sem nenhuma, a primeira escolha.
async function jogar(padroes) {
  const jogo = await partidaDe('chainsaw-man');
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

const sit = (id) => dados.jogo.situacoes.find((s) => s.id === 'obras/chainsaw-man/' + id);
const texto = (cena) => cena.paragrafos.map((p) => (typeof p === 'string' ? p : p.texto)).join(' ');

test('Chainsaw Man (Earth) usa o mapa de Tóquio', async () => {
  const jogo = await partidaDe('chainsaw-man');
  const ctx = contextoDoJogo(jogo, dados);
  assert.equal(ctx.mapa.id, 'chainsaw-man');
  assert.equal(ctx.lugar.id, 'ruas-de-toquio');
  assert.equal(resumoDaHistoria(jogo, dados).titulo, 'Caçadores da Divisão 4');
});

test('quem cuida dos colegas segue a rota do café e termina em família', async () => {
  const { jogo, h, est } = await jogar([/^Negociar os termos/, /^Segurar o corredor/, /^Cobrir os caçadores/, /^Conversar com/, /^Tirar os civis/]);
  assert.equal(h.concluida, true);
  assert.ok(flags(jogo).parceiros >= 3, String(flags(jogo).parceiros));
  assert.ok(est.pulados.includes(4), 'a rota da lista devia ficar para trás');
  assert.equal(est.fim, 'familia');
  assert.equal(h.final, 'Família de mentira');
});

test('quem obedece sem perguntar segue a rota da lista e termina como cão de guarda', async () => {
  const { jogo, h, est } = await jogar([/^Assinar do jeito/, /^Entregar ao demônio/, /^Deixar os feridos/, /^Cumprir a lista/, /^Usar os clientes/]);
  assert.equal(h.concluida, true);
  assert.ok(est.pulados.includes(3), 'a rota do café devia ficar para trás');
  assert.ok(flags(jogo).coleira >= 3, String(flags(jogo).coleira));
  assert.equal(est.fim, 'cao-da-chefia');
});

test('quem vende o coração de motosserra tem o final do traidor, seja qual for a rota', async () => {
  const { est, h } = await jogar([/^Negociar os termos/, /^Segurar o corredor/, /^Cobrir os caçadores/, /^Conversar com/, /^Vender aos assassinos/]);
  assert.equal(est.fim, 'preco-de-um-cao');
  assert.equal(h.final, 'O preço de um cão');
});

test('a patrulha ajudada volta dias depois, com a mesma pessoa e lembrando o mercadinho', async () => {
  const jogo = await partidaDe('chainsaw-man');
  jogo.periodo = 0; // manhã
  const cena = iniciarSituacao(contextoDoJogo(jogo, dados), sit('patrulha'));
  assert.ok(cena && cena.alvo, 'a patrulha devia sortear alguém da Divisão 4');
  const alvo = cena.alvo;
  escolher(contextoDoJogo(jogo, dados), 0);
  for (let g = 0; g < 10 && jogo.cena; g++) {
    if (jogo.cena.tipo === 'combate') combateAutomatico(jogo, dados);
    else continuar(jogo, dados);
  }
  assert.equal(fatosLembrados(jogo, { chave: 'patrulha-do-mercadinho' }).length, 1);
  const pendente = estadoDaMemoria(jogo).pendentes.find((p) => p.situacao === 'obras/chainsaw-man/patrulha-volta');
  assert.ok(pendente, 'a volta devia ficar marcada');
  jogo.dia = pendente.ate; // último dia da validade: a volta acontece com certeza
  const volta = escolherPeloDiretor(contextoDoJogo(jogo, dados));
  assert.equal(volta.id, 'obras/chainsaw-man/patrulha-volta');
  assert.equal(volta.alvo.nome, alvo.nome);
  assert.match(texto(volta), /dívida do mercadinho/);
});

test('o apartamento lembra o oitavo andar', async () => {
  const { jogo } = await jogar([/^Negociar os termos/, /^Segurar o corredor/, /^Cobrir os caçadores/, /^Conversar com/, /^Tirar os civis/]);
  assert.ok(fatosLembrados(jogo, { chave: 'oitavo-andar' }).length >= 1);
  irPara(jogo, dados, 'apartamento');
  jogo.periodo = 2; // noite
  const cena = iniciarSituacao(contextoDoJogo(jogo, dados), sit('noite-no-apartamento'));
  assert.match(texto(cena), /virou anedota/);
});

test('os devotos enganados lembram da escala falsa e voltam', async () => {
  const jogo = await partidaDe('chainsaw-man');
  const devotos = sit('devotos-voltam');
  jogo.periodo = 2; // noite
  assert.equal(avaliarCondicao(devotos.quando, contextoDoJogo(jogo, dados)), false);
  iniciarSituacao(contextoDoJogo(jogo, dados), sit('devotos-da-arma'));
  const i = escolhasDaCena(contextoDoJogo(jogo, dados)).find((e) => /escala falsa/.test(e.texto)).indice;
  escolher(contextoDoJogo(jogo, dados), i);
  continuar(jogo, dados);
  assert.equal(fatosLembrados(jogo, { chave: 'enganou-os-devotos' }).length, 1);
  assert.equal(avaliarCondicao(devotos.quando, contextoDoJogo(jogo, dados)), true);
});
