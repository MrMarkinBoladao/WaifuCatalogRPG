import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe, flags } from './ajuda.mjs';
import { irPara, resumoDaHistoria, seguirHistoria, escolherNaCena, continuar, combateAutomatico, descansar } from '../fonte/jogo.js';
import { contextoDoJogo, escolhasDaCena, iniciarSituacao, escolher } from '../fonte/situacoes.js';
import { chaveDoMundo, mapaDoMundo, mudarDeLugar } from '../fonte/mundo.js';
import { localAtual } from '../fonte/leitura.js';
import { escolherPeloDiretor } from '../fonte/diretor.js';
import { PERIODOS } from '../fonte/regras.js';
import { fatosLembrados, estadoDaMemoria } from '../fonte/memoria.js';

const sit = (id) => dados.jogo.situacoes.find((s) => s.id === 'obras/overlord/' + id);
const textoDe = (p) => (typeof p === 'string' ? p : p.texto);

// Joga a campanha inteira escolhendo, em cada cena, a primeira escolha cujo texto casa com
// algum padrão da lista (na ordem); sem nenhuma, a primeira escolha.
async function jogar(padroes) {
  const jogo = await partidaDe('overlord');
  for (let i = 0; i < 300 && !resumoDaHistoria(jogo, dados).concluida; i++) {
    const h = resumoDaHistoria(jogo, dados);
    if (!h.aqui) irPara(jogo, dados, h.lugares[0].id);
    else if (!h.podeSeguir) {
      // Capítulo que só começa de tarde ou de noite: o grupo espera a hora certa na vila.
      const certo = [].concat(h.periodoCerto || []);
      if (certo.length && !certo.includes('manha') && !certo.includes(PERIODOS[jogo.periodo || 0])) jogo.periodo = PERIODOS.indexOf(certo[0]);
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

// Termina a cena aberta (combates no automático).
function terminarCena(jogo) {
  for (let g = 0; g < 10 && jogo.cena; g++) {
    if (jogo.cena.tipo === 'combate') combateAutomatico(jogo, dados);
    else continuar(jogo, dados);
  }
}

test('a build do Novo Mundo (Canon Start) carrega o mapa da fronteira e começa em Carne', async () => {
  const jogo = await partidaDe('overlord');
  const ctx = contextoDoJogo(jogo, dados);
  assert.equal(ctx.mapa.id, 'overlord');
  assert.equal(ctx.lugar.id, 'vila-de-carne');
  assert.equal(resumoDaHistoria(jogo, dados).titulo, 'Sombras sobre E-Rantel');
  // As outras condições (e o Overlord de Murayama, que divide o apelido com este) usam o mapa genérico.
  assert.equal(mapaDoMundo(dados, { mundo: 'Overlord (Maruyama)', condicao: 'New World (No Nazarick)' }).generico, true);
  assert.equal(mapaDoMundo(dados, { mundo: 'Overlord (Murayama)', condicao: 'Mass for the Dead' }).generico, true);
});

test('quem arrisca a pele pelos outros desce ao cemitério e termina herói de E-Rantel', async () => {
  const { jogo, h, est } = await jogar([/Lutar contra os cavaleiros/, /Cavalgar ao lado de Gazef/, /Aceitar a escolta/, /Abrir caminho até o mausoléu/, /Olhar nos olhos dela/]);
  assert.equal(h.concluida, true);
  assert.ok(flags(jogo).heroismo >= 3, String(flags(jogo).heroismo));
  assert.ok(est.pulados.includes(4), 'o encontro com Clementine na estrada devia ficar para trás');
  assert.equal(est.fim, 'herois-de-e-rantel');
  assert.equal(fatosLembrados(jogo, { chave: 'coleira-da-vampira' }).length, 1);
});

test('quem vende Gazef e Nfirea encontra Clementine na estrada e termina mercenário', async () => {
  const { jogo, h, est } = await jogar([/Esperar de longe/, /Negociar com a Escritura/, /Vender à mulher de capa/, /Aceitar o serviço/, /Recuar em silêncio/]);
  assert.equal(h.concluida, true);
  assert.ok(flags(jogo).heroismo <= -2, String(flags(jogo).heroismo));
  assert.ok(est.pulados.includes(3), 'a noite do cemitério devia ficar para trás');
  assert.equal(est.fim, 'mercenarios');
  assert.equal(h.final, 'Mercenários da fronteira');
});

test('quem salvou Carne mas não virou herói fica com a amizade da vila', async () => {
  const { jogo, h, est } = await jogar([/Esconder Enri e Nemu/, /Negociar com a Escritura/, /Aceitar a escolta/, /Enfrentar Clementine/, /Recuar em silêncio/]);
  assert.equal(h.concluida, true);
  assert.ok(flags(jogo)['carne-salva']);
  assert.equal(est.fim, 'amigos-de-carne');
});

test('a cadeia de Brain: o espadachim volta dias depois lembrando da beira da estrada', async () => {
  const jogo = await partidaDe('overlord');
  mudarDeLugar(jogo, dados, 'estrada-do-reino');
  jogo.periodo = PERIODOS.indexOf('manha');
  const cena = iniciarSituacao(contextoDoJogo(jogo, dados), sit('brain-na-estrada'));
  assert.equal(cena.alvo.nome, 'Brain Unglaus');
  escolher(contextoDoJogo(jogo, dados), 0);
  continuar(jogo, dados);
  assert.equal(fatosLembrados(jogo, { chave: 'brain-na-estrada' }).length, 1);
  mudarDeLugar(jogo, dados, 'capital-real');
  jogo.dia = estadoDaMemoria(jogo).pendentes.find((p) => /brain-volta/.test(p.situacao)).ate;
  jogo.periodo = PERIODOS.indexOf('tarde');
  const volta = escolherPeloDiretor(contextoDoJogo(jogo, dados));
  assert.equal(volta.id, 'obras/overlord/brain-volta');
  assert.equal(volta.alvo.nome, 'Brain Unglaus');
  assert.ok(volta.paragrafos.some((p) => /beira da estrada/.test(textoDe(p))));
});

test('Nfirea lembra de quem salvou Carne, e a promessa a Ninya se cumpre na capital', async () => {
  const jogo = await partidaDe('overlord');
  iniciarSituacao(contextoDoJogo(jogo, dados), sit('fogo-em-carne'));
  const i = escolhasDaCena(contextoDoJogo(jogo, dados)).findIndex((e) => /Lutar contra os cavaleiros/.test(e.texto));
  escolher(contextoDoJogo(jogo, dados), i);
  terminarCena(jogo);
  assert.equal(fatosLembrados(jogo, { chave: 'carne-salva' }).length, 1);
  mudarDeLugar(jogo, dados, 'e-rantel');
  jogo.periodo = PERIODOS.indexOf('manha');
  const pocao = iniciarSituacao(contextoDoJogo(jogo, dados), sit('pocao-vermelha'));
  assert.ok(pocao.paragrafos.some((p) => /Enri falou do grupo/.test(textoDe(p))));
  terminarCena(jogo);
  jogo.cena = null;

  mudarDeLugar(jogo, dados, 'estrada-do-reino');
  jogo.periodo = PERIODOS.indexOf('noite');
  iniciarSituacao(contextoDoJogo(jogo, dados), sit('fogueira-das-espadas'));
  escolher(contextoDoJogo(jogo, dados), escolhasDaCena(contextoDoJogo(jogo, dados)).findIndex((e) => /Perguntar a Ninya/.test(e.texto)));
  continuar(jogo, dados);
  assert.ok(estadoDaMemoria(jogo).promessas.some((p) => p.chave === 'irma-de-ninya' && p.situacao === 'aberta'));
  mudarDeLugar(jogo, dados, 'capital-real');
  jogo.periodo = PERIODOS.indexOf('tarde');
  const tuare = iniciarSituacao(contextoDoJogo(jogo, dados), sit('tuare-na-capital'));
  assert.ok(tuare.paragrafos.some((p) => /mesmos olhos de Ninya/.test(textoDe(p))));
  escolher(contextoDoJogo(jogo, dados), escolhasDaCena(contextoDoJogo(jogo, dados)).findIndex((e) => /Contar a Tuare/.test(e.texto)));
  continuar(jogo, dados);
  assert.ok(estadoDaMemoria(jogo).promessas.some((p) => p.chave === 'irma-de-ninya' && p.situacao !== 'aberta'));
});
