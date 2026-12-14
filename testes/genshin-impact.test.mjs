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
  const jogo = await partidaDe('genshin-impact');
  for (let i = 0; i < 300 && !resumoDaHistoria(jogo, dados).concluida; i++) {
    const h = resumoDaHistoria(jogo, dados);
    if (!h.aqui) irPara(jogo, dados, h.lugares[0].id);
    else if (!h.podeSeguir) {
      if (h.periodoCerto === 'noite') jogo.periodo = 2;
      else descansar(jogo, dados);
    }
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

const sit = (id) => dados.jogo.situacoes.find((s) => s.id === 'obras/genshin-impact/' + id);
const texto = (cena) => cena.paragrafos.map((p) => (typeof p === 'string' ? p : p.texto)).join(' ');

// Joga uma cena avulsa até o fim, escolhendo a primeira escolha cujo texto casa com o padrão.
function jogarCena(jogo, id, padrao) {
  const cena = iniciarSituacao(contextoDoJogo(jogo, dados), sit(id));
  assert.ok(cena, 'a cena ' + id + ' devia começar');
  const es = escolhasDaCena(contextoDoJogo(jogo, dados));
  escolher(contextoDoJogo(jogo, dados), (es.find((e) => padrao.test(e.texto)) || es[0]).indice);
  for (let g = 0; g < 10 && jogo.cena; g++) {
    if (jogo.cena.tipo === 'combate') combateAutomatico(jogo, dados);
    else continuar(jogo, dados);
  }
  return cena;
}

test('Genshin Impact (Mondstadt) usa o mapa de Mondstadt, e as outras regiões ficam no genérico', async () => {
  const jogo = await partidaDe('genshin-impact');
  const ctx = contextoDoJogo(jogo, dados);
  assert.equal(ctx.mapa.id, 'genshin-impact');
  assert.equal(ctx.lugar.id, 'lago-starfell');
  assert.equal(resumoDaHistoria(jogo, dados).titulo, 'O dragão da tempestade');
  const { mapaDoMundo } = await import('../fonte/mundo.js');
  assert.notEqual(mapaDoMundo(dados, { mundo: 'Genshin Impact', condicao: 'Liyue (Canon era)' }).id, 'genshin-impact');
});

test('quem ajuda o bardo e o dragão passa por Windrise e vira cavaleiro honorário', async () => {
  const { jogo, h, est } = await jogar([/^Seguir o rastro/, /^Estudar o cristal/, /^Ajudar .* a entrar/, /^Proteger o bardo/, /^Chamar .* pelo que/]);
  assert.equal(h.concluida, true);
  assert.equal(flags(jogo).fatui || 0, 0);
  assert.ok(flags(jogo).liberdade >= 2, String(flags(jogo).liberdade));
  assert.ok(est.pulados.includes(4), 'a proposta da Signora devia ficar para trás');
  assert.equal(est.fim, 'cavaleiro-honorario');
});

test('quem faz negócio com os Fatui recebe a proposta da Signora e termina com contrato', async () => {
  const { jogo, h, est } = await jogar([/^Vender aos Fatui/, /^Entregar um pedaço/, /^Avisar os Fatui/, /^Aceitar a proposta/, /^Deixar os Fatui/]);
  assert.equal(h.concluida, true);
  assert.ok(flags(jogo).fatui >= 2, String(flags(jogo).fatui));
  assert.ok(est.pulados.includes(3), 'a canção em Windrise devia ficar para trás');
  assert.equal(est.fim, 'contrato-de-snezhnaya');
  assert.equal(h.final, 'Contrato com Snezhnaya');
});

test('o cavaleiro do mercador sumido volta com um recado do quartel', async () => {
  const jogo = await partidaDe('genshin-impact');
  jogo.periodo = 0; // manhã
  const cena = jogarCena(jogo, 'pedido-de-cavaleiro', /^Procurar o mercador/);
  const alvo = cena.alvo;
  assert.equal(fatosLembrados(jogo, { chave: 'mercador-da-ravina' }).length, 1);
  const pendente = estadoDaMemoria(jogo).pendentes.find((p) => p.situacao === 'obras/genshin-impact/cavaleiro-volta');
  assert.ok(pendente, 'a volta devia ficar marcada');
  jogo.dia = pendente.ate;
  const volta = escolherPeloDiretor(contextoDoJogo(jogo, dados));
  assert.equal(volta.id, 'obras/genshin-impact/cavaleiro-volta');
  assert.equal(volta.alvo.nome, alvo.nome);
  assert.match(texto(volta), /mercador da ravina/);
});

test('a taverna lembra da lira, e o tratado prometido volta para a biblioteca', async () => {
  const jogo = await partidaDe('genshin-impact');
  jogo.periodo = 2; // noite
  const antes = iniciarSituacao(contextoDoJogo(jogo, dados), sit('noite-no-angels-share'));
  assert.doesNotMatch(texto(antes), /acalmou o dragão/);
  jogo.cena = null;
  jogarCena(jogo, 'lira-da-catedral', /^Pedir a lira/);
  assert.equal(fatosLembrados(jogo, { chave: 'lira-da-catedral' }).length, 0);
  const outro = await partidaDe('genshin-impact');
  outro.periodo = 2;
  jogarCena(outro, 'lira-da-catedral', /^Ajudar .* a entrar/);
  assert.equal(fatosLembrados(outro, { chave: 'lira-da-catedral' }).length, 1);
  const depois = iniciarSituacao(contextoDoJogo(outro, dados), sit('noite-no-angels-share'));
  assert.match(texto(depois), /acalmou o dragão/);
  outro.cena = null;
  irPara(outro, dados, 'cidade-de-mondstadt'); // a bibliotecária fica na cidade de dia
  outro.periodo = 0;
  jogarCena(outro, 'livros-atrasados', /^Prometer trazer/);
  assert.equal(avaliarCondicao({ promessa: 'tratado-de-alquimia' }, contextoDoJogo(outro, dados)), true);
  jogarCena(outro, 'acampamento-no-bosque', /^Recuperar o tratado/);
  assert.equal(avaliarCondicao({ promessa: { chave: 'tratado-de-alquimia', estado: 'cumprida' } }, contextoDoJogo(outro, dados)), true);
  assert.equal(fatosLembrados(outro, { chave: 'tratado-devolvido' }).length, 1);
});
