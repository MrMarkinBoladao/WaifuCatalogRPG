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
  const jogo = await partidaDe('league-of-legends');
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

function resolverCena(jogo) {
  for (let g = 0; g < 30 && jogo.cena; g++) {
    if (jogo.cena.tipo === 'combate') combateAutomatico(jogo, dados);
    else if (jogo.cena.fase === 'escolha') break;
    else continuar(jogo, dados);
  }
}

test('o mapa de Piltover e Zaun carrega para a build, com tema, moeda e um lugar escondido', async () => {
  const jogo = await partidaDe('league-of-legends');
  const mapa = mapaDoMundo(dados, localAtual(jogo.build));
  assert.equal(mapa.id, 'league-of-legends');
  assert.equal(contextoDoJogo(jogo, dados).lugar.id, 'piltover');
  assert.ok(mapa.tema && mapa.moeda);
  assert.equal(mapa.lugares.filter((l) => l.escondido).length, 1);
});

test('quem ouve Zaun antes de culpar desce ao Fosso e termina como ponte entre as cidades', async () => {
  const { jogo, h, est } = await jogar([/Ouvir o zelador/, /Convencer o fiscal/, /Ajudar os Vagalumes/, /Desligar a bomba/, /Desarmar o dispositivo/]);
  assert.equal(h.concluida, true);
  assert.ok(flags(jogo).zaun >= 2, String(flags(jogo).zaun));
  assert.ok(est.pulados.includes(4), 'a rota da batida devia ficar para trás');
  assert.equal(est.fim, 'ponte');
  assert.equal(h.final, 'A ponte');
  assert.equal(fatosLembrados(jogo, { chave: 'fosso-limpo' }).length, 1);
  // O Fosso lembra a bomba desligada: os punks abrem caminho.
  irPara(jogo, dados, 'fosso');
  const cena = iniciarSituacao(contextoDoJogo(jogo, dados), dados.jogo.situacoes.find((s) => s.id === 'obras/league-of-legends/gangue-do-quimtec'));
  assert.ok(cena.paragrafos.some((p) => /bomba quebrada/.test(p)));
  assert.ok(escolhasDaCena(contextoDoJogo(jogo, dados)).some((e) => /Passar sem pagar/.test(e.texto)));
});

test('quem entrega zaunitas e vende rotas aos barões segue a rota da batida e termina mercenário', async () => {
  const { jogo, h, est } = await jogar([/Concordar com o professor/, /apontar quem parece suspeito/, /Vender aos barões a rota/, /Saquear/]);
  assert.equal(h.concluida, true);
  assert.ok(flags(jogo).zaun <= -2, String(flags(jogo).zaun));
  assert.ok(est.pulados.includes(3), 'a rota do Fosso devia ficar para trás');
  assert.equal(est.fim, 'mercenario');
  assert.equal(fatosLembrados(jogo, { chave: 'fosso-limpo' }).length, 0);
});

test('o inventor que viu o protótipo embarcar volta e lembra quem ajudou os contrabandistas', async () => {
  const jogo = await partidaDe('league-of-legends');
  irPara(jogo, dados, 'porto');
  const cena = iniciarSituacao(contextoDoJogo(jogo, dados), dados.jogo.situacoes.find((s) => s.id === 'obras/league-of-legends/inventor-roubado'));
  assert.ok(cena && cena.alvo);
  const alvo = cena.alvo;
  escolherPorTexto(jogo, /^Oferecer aos contrabandistas/);
  continuar(jogo, dados);
  const pend = estadoDaMemoria(jogo).pendentes;
  assert.equal(pend.length, 1);
  assert.equal(pend[0].situacao, 'obras/league-of-legends/inventor-volta');
  irPara(jogo, dados, 'piltover');
  jogo.dia = pend[0].ate;
  const volta = escolherPeloDiretor(contextoDoJogo(jogo, dados));
  assert.equal(volta.id, 'obras/league-of-legends/inventor-volta');
  assert.equal(volta.alvo.nome, alvo.nome);
  assert.ok(volta.paragrafos.some((p) => /recomeçar do zero/.test(p)));
  const es = escolhasDaCena(contextoDoJogo(jogo, dados)).map((e) => e.texto);
  assert.ok(es.some((t) => /Pagar o prejuízo/.test(t)));
  assert.ok(!es.some((t) => /Ver o protótipo/.test(t)));
});

test('o inventor cuja caixa voltou da prancha traz o protótipo funcionando', async () => {
  const jogo = await partidaDe('league-of-legends');
  irPara(jogo, dados, 'porto');
  const cena = iniciarSituacao(contextoDoJogo(jogo, dados), dados.jogo.situacoes.find((s) => s.id === 'obras/league-of-legends/inventor-roubado'));
  const alvo = cena.alvo;
  escolherPorTexto(jogo, /^Tirar a caixa/);
  resolverCena(jogo);
  const pend = estadoDaMemoria(jogo).pendentes;
  assert.equal(pend[0].situacao, 'obras/league-of-legends/inventor-volta');
  irPara(jogo, dados, 'academia');
  jogo.dia = pend[0].ate;
  const volta = escolherPeloDiretor(contextoDoJogo(jogo, dados));
  assert.equal(volta.id, 'obras/league-of-legends/inventor-volta');
  assert.equal(volta.alvo.nome, alvo.nome);
  assert.ok(volta.paragrafos.some((p) => /mesma caixa das docas/.test(p)));
});

test('a promessa do filtro do Fosso se cumpre na oficina da Academia', async () => {
  const jogo = await partidaDe('league-of-legends');
  irPara(jogo, dados, 'fosso');
  iniciarSituacao(contextoDoJogo(jogo, dados), dados.jogo.situacoes.find((s) => s.id === 'obras/league-of-legends/agua-do-fosso'));
  escolherPorTexto(jogo, /^Prometer trazer a peça/);
  resolverCena(jogo);
  irPara(jogo, dados, 'academia');
  iniciarSituacao(contextoDoJogo(jogo, dados), dados.jogo.situacoes.find((s) => s.id === 'obras/league-of-legends/oficina-da-academia'));
  escolherPorTexto(jogo, /^Montar a peça do filtro/);
  resolverCena(jogo);
  assert.equal(fatosLembrados(jogo, { chave: 'filtro-consertado' }).length, 1);
});
