import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe, flags } from './ajuda.mjs';
import { irPara, resumoDaHistoria, seguirHistoria, escolherNaCena, continuar, combateAutomatico, descansar, comecarSituacao } from '../fonte/jogo.js';
import { contextoDoJogo, escolhasDaCena } from '../fonte/situacoes.js';
import { chaveDoMundo, mapaDoMundo, lugarAtual } from '../fonte/mundo.js';
import { localAtual } from '../fonte/leitura.js';
import { consequenciasProntas, fatosLembrados } from '../fonte/memoria.js';
import { escolherPeloDiretor } from '../fonte/diretor.js';

// Resolve a cena atual (lutas no automático), escolhendo pela lista de padrões.
function resolverCena(jogo, padroes = []) {
  for (let g = 0; g < 30 && jogo.cena; g++) {
    if (jogo.cena.tipo === 'combate') combateAutomatico(jogo, dados);
    else if (jogo.cena.fase === 'escolha') {
      const es = escolhasDaCena(contextoDoJogo(jogo, dados));
      const e = padroes.map((p) => es.find((x) => p.test(x.texto))).find(Boolean) || es[0];
      escolherNaCena(jogo, dados, e.indice);
    } else continuar(jogo, dados);
  }
}

// Joga a campanha inteira escolhendo, em cada cena, a primeira escolha que casa com um padrão.
async function jogar(padroes) {
  const jogo = await partidaDe('kimetsu-no-yaiba');
  for (let i = 0; i < 300 && !resumoDaHistoria(jogo, dados).concluida; i++) {
    const h = resumoDaHistoria(jogo, dados);
    if (!h.aqui) irPara(jogo, dados, h.lugares[0].id);
    else if (!h.podeSeguir && h.periodoCerto !== 'noite') descansar(jogo, dados);
    else {
      if (h.periodoCerto === 'noite') jogo.periodo = 2; // os demônios só aparecem de noite
      seguirHistoria(jogo, dados);
      resolverCena(jogo, padroes);
    }
  }
  const est = jogo.campanhas[chaveDoMundo(localAtual(jogo.build))];
  return { jogo, h: resumoDaHistoria(jogo, dados), est };
}

const PONTE = [/Ficar com o demônio acorrentado/, /Guardar o segredo/, /Libertar a moça-aranha/, /Pôr a própria vida/, /Colar na testa/];
const LAMINA = [/Cortar o demônio que chora/, /Entregar o endereço/, /Queimar as teias/, /treino de recuperação/, /vagão por vagão/];

test('a build de Kimetsu no Yaiba cai no mapa da era Taishō', async () => {
  const jogo = await partidaDe('kimetsu-no-yaiba');
  const mapa = mapaDoMundo(dados, localAtual(jogo.build));
  assert.equal(mapa.id, 'kimetsu-no-yaiba');
  assert.equal(lugarAtual(jogo, dados).id, 'casa-das-glicinias');
});

test('quem ouve os demônios vai a julgamento e termina entre a lâmina e a glicínia', async () => {
  const { jogo, h, est } = await jogar(PONTE);
  assert.equal(h.concluida, true);
  assert.ok(flags(jogo).misericordia >= 2, String(flags(jogo).misericordia));
  assert.ok(est.pulados.includes(4), 'a Mansão das Borboletas devia ficar para trás');
  assert.equal(est.fim, 'ponte');
  assert.equal(h.final, 'Entre a lâmina e a glicínia');
});

test('quem corta sem perguntar vai direto à Mansão e termina como lâmina sem pena', async () => {
  const { jogo, h, est } = await jogar(LAMINA);
  assert.equal(h.concluida, true);
  assert.ok(flags(jogo).misericordia <= -2, String(flags(jogo).misericordia));
  assert.ok(est.pulados.includes(3), 'o julgamento devia ficar para trás');
  assert.equal(est.fim, 'lamina-fria');
});

test('o caçador ferido da vila espera o grupo no bosque, dias depois', async () => {
  const jogo = await partidaDe('kimetsu-no-yaiba');
  irPara(jogo, dados, 'vila-da-estrada');
  jogo.periodo = 0;
  const cena = comecarSituacao(jogo, dados, 'obras/kimetsu-no-yaiba/cacador-ferido');
  assert.ok(cena && cena.alvo);
  const alvo = cena.alvo;
  resolverCena(jogo, [/Prometer voltar/]);
  assert.equal(fatosLembrados(jogo, { chave: 'cacada-prometida' }).length, 1);
  const local = contextoDoJogo(jogo, dados).local;
  jogo.dia += 7; // último dia da validade: a volta é certa
  jogo.periodo = 2; // o demônio só sai de noite
  assert.equal(consequenciasProntas(jogo, local).length, 1);
  const volta = escolherPeloDiretor(contextoDoJogo(jogo, dados));
  assert.equal(volta.id, 'obras/kimetsu-no-yaiba/o-demonio-do-bosque');
  assert.equal(volta.alvo.nome, alvo.nome);
  assert.match(JSON.stringify(volta.paragrafos), /veio mesmo, como prometeu/);
  assert.match(volta.retorno, /vai voltar ao bosque/);
});

test('um Hashira de passagem lembra a aranha poupada no Natagumo', async () => {
  const { jogo } = await jogar(PONTE);
  irPara(jogo, dados, 'casa-das-glicinias');
  jogo.periodo = 0;
  const cena = comecarSituacao(jogo, dados, 'obras/kimetsu-no-yaiba/hashira-de-passagem');
  assert.ok(cena);
  assert.match(JSON.stringify(cena.paragrafos), /aranha que o grupo deixou ir/);
});
