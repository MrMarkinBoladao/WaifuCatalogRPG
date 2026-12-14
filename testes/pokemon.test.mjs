import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe, flags } from './ajuda.mjs';
import { irPara, resumoDaHistoria, seguirHistoria, escolherNaCena, continuar, combateAutomatico, descansar, treinar } from '../fonte/jogo.js';
import { contextoDoJogo, escolhasDaCena, iniciarSituacao, escolher } from '../fonte/situacoes.js';
import { mapaDoMundo, chaveDoMundo, periodoAtual } from '../fonte/mundo.js';
import { localAtual } from '../fonte/leitura.js';
import { estadoDaMemoria, fatosLembrados } from '../fonte/memoria.js';
import { escolherPeloDiretor } from '../fonte/diretor.js';
import { avaliarCondicao } from '../fonte/condicoes.js';

const OBRA = 'obras/pokemon/';
const sit = (id) => dados.jogo.situacoes.find((s) => s.id === OBRA + id);

// Joga a cena atual até o fim, escolhendo pela lista de padrões (na ordem); sem nenhum, a primeira.
function terminarCena(jogo, padroes) {
  for (let g = 0; g < 30 && jogo.cena; g++) {
    if (jogo.cena.tipo === 'combate') combateAutomatico(jogo, dados);
    else if (jogo.cena.fase === 'escolha') {
      const es = escolhasDaCena(contextoDoJogo(jogo, dados));
      const e = padroes.map((p) => es.find((x) => p.test(x.texto))).find(Boolean) || es[0];
      escolherNaCena(jogo, dados, e.indice);
    } else continuar(jogo, dados);
  }
}

// Joga a campanha inteira seguindo os padrões.
async function jogar(padroes, semente = 7) {
  const jogo = await partidaDe('pokemon', semente);
  for (let i = 0; i < 300 && !resumoDaHistoria(jogo, dados).concluida; i++) {
    const h = resumoDaHistoria(jogo, dados);
    if (!h.aqui) irPara(jogo, dados, h.lugares[0].id);
    else if (!h.podeSeguir) (periodoAtual(jogo) === 'noite' ? descansar : treinar)(jogo, dados);
    else {
      seguirHistoria(jogo, dados);
      terminarCena(jogo, padroes);
    }
  }
  const est = jogo.campanhas[chaveDoMundo(localAtual(jogo.build))];
  return { jogo, h: resumoDaHistoria(jogo, dados), est };
}

// Faz uma cena com teste até dar certo, trocando a semente (o teste da cena é sorte, a cadeia não).
async function ateDarCerto(preparar, deuCerto) {
  for (let semente = 1; semente <= 40; semente++) {
    const jogo = await partidaDe('pokemon', semente);
    if (preparar(jogo) && deuCerto(jogo)) return jogo;
  }
  assert.fail('nenhuma semente deu certo');
}

test('a build de Pokémon abre no mapa de Kanto, em Pallet', async () => {
  const jogo = await partidaDe('pokemon');
  const ctx = contextoDoJogo(jogo, dados);
  assert.equal(ctx.local.condicao, 'Anime (canon storyline)');
  assert.equal(mapaDoMundo(dados, ctx.local).id, 'pokemon');
  assert.equal(ctx.lugar.id, 'pallet');
  assert.ok(mapaDoMundo(dados, ctx.local).tema.clima.length > 10);
});

test('quem cuida dos Pokémon passa pelo ginásio de Cerulean e termina do lado de Kanto', async () => {
  const { jogo, h, est } = await jogar([/Acalmar o Pokémon/, /Enfrentar os recrutas/, /Devolver a pedra|Tirar o cientista/, /Aceitar o desafio/, /Desafiar/]);
  assert.equal(h.concluida, true);
  assert.ok(flags(jogo).vinculo >= 1, String(flags(jogo).vinculo));
  assert.ok(est.pulados.includes(4), 'a Ponte Pepita devia ficar para trás');
  assert.ok(['amigos-de-kanto', 'treinador'].includes(est.fim), est.fim);
});

test('quem cobra, vende e deixa para trás cai na Ponte Pepita e termina pago por quem paga mais', async () => {
  const { jogo, h, est } = await jogar([/combinando antes o pagamento/, /Deixar os recrutas/, /Ficar com um fóssil/, /Aceitar a pepita/, /Levar as provas/]);
  assert.equal(h.concluida, true);
  assert.ok(est.pulados.includes(3), 'o ginásio de Cerulean devia ficar para trás');
  assert.ok(flags(jogo).vinculo <= -2, String(flags(jogo).vinculo));
  assert.equal(est.fim, 'mercenario');
  assert.notEqual(est.fim, 'amigos-de-kanto');
});

test('quem aceita o lugar oferecido por Giovanni ganha a insígnia vermelha', async () => {
  const { est } = await jogar([/Acalmar o Pokémon/, /Enfrentar os recrutas/, /Tirar o cientista/, /Aceitar o desafio/, /Aceitar o lugar/]);
  assert.equal(est.fim, 'insignia-vermelha');
});

test('o Pokémon tratado volta dias depois, o mesmo, lembrando de quem o ajudou', async () => {
  let nome;
  const jogo = await ateDarCerto((j) => {
    irPara(j, dados, 'floresta-de-viridian');
    const cena = iniciarSituacao(contextoDoJogo(j, dados), sit('pokemon-ferido'));
    if (!cena || !cena.alvo) return false;
    nome = cena.alvo.nome;
    const i = sit('pokemon-ferido').escolhas.findIndex((e) => /Soltar a pata/.test(e.texto));
    escolher(contextoDoJogo(j, dados), i);
    continuar(j, dados);
    return true;
  }, (j) => estadoDaMemoria(j).pendentes.length === 1);
  const pend = estadoDaMemoria(jogo).pendentes;
  assert.equal(pend[0].situacao, OBRA + 'pokemon-volta');
  jogo.dia = pend[0].ate;
  const volta = escolherPeloDiretor(contextoDoJogo(jogo, dados));
  assert.equal(volta.id, OBRA + 'pokemon-volta');
  assert.equal(volta.categoria, 'consequencia');
  assert.equal(volta.alvo.nome, nome);
  assert.match(volta.retorno, /Pokémon que o grupo salvou/);
  assert.ok(volta.paragrafos.some((p) => /Quer ser seguido/.test(p)));
});

test('o Pokémon do laboratório volta na floresta e no jantar em Pallet', async () => {
  const jogo = await partidaDe('pokemon');
  seguirHistoria(jogo, dados);
  terminarCena(jogo, [/Acalmar o Pokémon/]);
  assert.equal(flags(jogo).kanto, 1);
  assert.equal(fatosLembrados(jogo, { chave: 'pokemon-do-laboratorio' }).length, 1);
  const noite = iniciarSituacao(contextoDoJogo(jogo, dados), sit('noite-em-pallet'));
  assert.ok(noite.paragrafos.some((p) => /primeiro dia/.test(p)));
  jogo.cena = null;
  irPara(jogo, dados, 'floresta-de-viridian');
  const redes = iniciarSituacao(contextoDoJogo(jogo, dados), sit('redes-na-floresta'));
  assert.ok(redes.paragrafos.some((p) => /mesmo nó/.test(p)));
});

test('a promessa de Bill abre a visita ao professor, que a cumpre', async () => {
  const jogo = await ateDarCerto((j) => {
    const dadosDeBill = sit('os-dados-de-bill');
    assert.equal(avaliarCondicao(dadosDeBill.quando, contextoDoJogo(j, dados)), false);
    irPara(j, dados, 'ponte-pepita');
    const cena = iniciarSituacao(contextoDoJogo(j, dados), sit('a-casa-de-bill'));
    assert.equal(cena.alvo.nome, 'Bill');
    const i = sit('a-casa-de-bill').escolhas.findIndex((e) => /Operar o painel/.test(e.texto));
    escolher(contextoDoJogo(j, dados), i);
    continuar(j, dados);
    return true;
  }, (j) => avaliarCondicao({ promessa: 'dados-do-bill' }, contextoDoJogo(j, dados)));
  const dadosDeBill = sit('os-dados-de-bill');
  assert.equal(avaliarCondicao(dadosDeBill.quando, contextoDoJogo(jogo, dados)), true);
  irPara(jogo, dados, 'pallet');
  if (periodoAtual(jogo) === 'noite') descansar(jogo, dados);
  const cena = iniciarSituacao(contextoDoJogo(jogo, dados), dadosDeBill);
  assert.equal(cena.alvo.nome, 'Professor Samuel Oak');
  escolher(contextoDoJogo(jogo, dados), 0);
  terminarCena(jogo, []);
  assert.equal(avaliarCondicao({ promessa: { chave: 'dados-do-bill', estado: 'cumprida' } }, contextoDoJogo(jogo, dados)), true);
});
