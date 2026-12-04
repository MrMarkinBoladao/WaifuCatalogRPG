import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dados, partidaDe } from './ajuda.mjs';
import { descansar, irPara, usarServicoAqui, resumoDaBase, lerPartida } from '../fonte/jogo.js';
import { lancarCreditos } from '../fonte/escrita.js';
import { relacaoCom, contextoDoJogo, capturar } from '../fonte/situacoes.js';
import { membrosDaPartida, estadoDoMembro, ferirGrupo } from '../fonte/grupo.js';
import { chaveDaPessoa } from '../fonte/leitura.js';
import { medirPartida } from '../ferramentas/economia.mjs';
import { calcular } from '../vendor/builder/fonte/motor.js';

const saldo = (jogo) => calcular(jogo.build, dados).conferencia.saldoFinal;

test('salário: 10.000 dólares no dia 1 e a cada 30 dias, com bônus pelas capturas do mês', async () => {
  const jogo = await partidaDe('alvin');
  assert.equal(jogo.salario.saldo, 10000);
  capturar(contextoDoJogo(jogo, dados), { nome: 'Lucy Heartfilia', obra: 'Fairy Tail', tier: 6 }, 'teste');
  jogo.dia = 30;
  const msgs = descansar(jogo, dados); // dia 31
  assert.ok(msgs.some((m) => /salário/.test(m)), msgs.join(' | '));
  assert.equal(jogo.salario.saldo, 10000 + 10000 + 50 * 100);
});

test('serviços pagos com o salário: curandeiro (uma vez por dia), presente, transporte', async () => {
  const jogo = await partidaDe('alvin'); // em Magnolia: cidade, mercado, taverna
  const ids = resumoDaBase(jogo, dados).servicos.map((s) => s.id);
  assert.ok(ids.includes('curandeiro') && ids.includes('presente') && ids.includes('transporte'), ids.join(','));
  ferirGrupo(jogo, dados, 50);
  const antes = jogo.salario.saldo;
  const r = usarServicoAqui(jogo, dados, 'curandeiro');
  assert.ok(r.ok, r.motivo);
  assert.ok(membrosDaPartida(jogo, dados).every((m) => m.pv >= m.atributos.pvMax));
  assert.equal(jogo.salario.saldo, antes - r.servico.custo);
  assert.ok(!usarServicoAqui(jogo, dados, 'curandeiro').ok);
  const k = chaveDaPessoa('Cana Alberona', 'Fairy Tail');
  relacaoCom(jogo, { chave: k, nome: 'Cana Alberona', obra: 'Fairy Tail', tier: 5 });
  assert.ok(usarServicoAqui(jogo, dados, 'presente', { alvo: k }).ok);
  assert.equal(jogo.relacoes[k].afinidade, 10); // Cana gosta de festa: o presente certo vale +4
  assert.ok(usarServicoAqui(jogo, dados, 'transporte').ok);
  const periodo = jogo.periodo;
  irPara(jogo, dados, 'guilda');
  assert.equal(jogo.periodo, periodo);
});

test('serviços pagos em créditos: aula com mestre (o triplo do treino) e equipamento (até dois)', async () => {
  const jogo = await partidaDe('alvin');
  lancarCreditos(jogo, 'teste', 200);
  irPara(jogo, dados, 'guilda');
  const s0 = saldo(jogo);
  const x0 = estadoDoMembro(jogo, 'contractor').xp || 0;
  const r = usarServicoAqui(jogo, dados, 'mestre');
  assert.ok(r.ok, r.motivo);
  assert.equal(saldo(jogo), s0 - r.servico.custo);
  assert.ok((estadoDoMembro(jogo, 'contractor').xp || 0) > x0);
  irPara(jogo, dados, 'magnolia');
  const atk0 = membrosDaPartida(jogo, dados).find((m) => m.ehContractor).atributos.ataque;
  assert.ok(usarServicoAqui(jogo, dados, 'equipamento', { membro: 'contractor', atributo: 'ataque' }).ok);
  assert.ok(membrosDaPartida(jogo, dados).find((m) => m.ehContractor).atributos.ataque > atk0);
  jogo.servicosUsados = {};
  assert.ok(usarServicoAqui(jogo, dados, 'equipamento', { membro: 'contractor', atributo: 'defesa' }).ok);
  jogo.servicosUsados = {};
  assert.ok(!usarServicoAqui(jogo, dados, 'equipamento', { membro: 'contractor', atributo: 'vontade' }).ok);
});

test('partida do formato 5 abre no 6 com salário', async () => {
  const jogo = await partidaDe('alvin');
  const antiga = JSON.parse(JSON.stringify(jogo));
  antiga.versaoDoFormato = 5;
  delete antiga.salario;
  const nova = lerPartida(JSON.stringify(antiga));
  assert.equal(nova.salario.saldo, 0);
});

// A faixa da economia (docs/design.md#economia): por semana de jogo, um jogador que faz missões
// ganha entre 1 e 6 vezes o preço de uma pessoa do tier igual ao DR do mundo, mais o piso de 10.
test('economia: o ganho semanal fica na faixa combinada', async () => {
  for (const id of ['naruto', 'konosuba']) {
    const texto = readFileSync(new URL('./builds/' + id + '.txt', import.meta.url), 'utf8');
    const m = await medirPartida(texto, dados, { dias: 22, semente: 2 });
    const ganho = m.semanas.reduce((s, w) => s + w.missoes + w.situacoes + w.capturasEVendas, 0) / Math.max(1, m.semanas.length);
    const dr = Number(m.jogo.build.dr) || 5;
    const preco = dados.economia.precoPorTier.tier[String(dr)];
    assert.ok(ganho >= 10 && ganho <= 10 + preco * 6, id + ': ' + ganho + ' por semana (DR ' + dr + ', preço ' + preco + ')');
  }
});

test('presente para alguém do séquito: amizade; com gosto conhecido, o presente certo vale mais', async () => {
  const jogo = await partidaDe('naruto');
  const ms = membrosDaPartida(jogo, dados).filter((m) => !m.ehContractor);
  const sakura = ms.find((m) => m.nome === 'Haruno Sakura');
  jogo.salario.saldo = 1e6;
  const { relacaoDoMembro } = await import('../fonte/relacoes.js');
  const antes = relacaoDoMembro(jogo, dados, sakura).amizade;
  const lugar = resumoDaBase(jogo, dados).servicos.find((s) => s.id === 'presente');
  assert.ok(lugar, 'Konoha tem mercado');
  const r = usarServicoAqui(jogo, dados, 'presente', { alvo: 'membro:' + sakura.chave });
  assert.ok(r.ok, r.motivo);
  assert.equal(relacaoDoMembro(jogo, dados, sakura).amizade, antes + 6);
  assert.ok(r.mensagens.some((m) => m.includes('equipamento de treino')));
});
