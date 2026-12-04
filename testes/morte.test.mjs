import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dados, partidaDe } from './ajuda.mjs';
import { descansar, explorar, comprarPessoaDoBanco, lerPartida, resumoDaBase, irPara } from '../fonte/jogo.js';
import { combateLetal, chanceDeMorteNaLuta, resolverMortes, diasDeRenascimento, periodoAbsoluto, ressuscitadores } from '../fonte/morte.js';
import { registrarCaptura, lancarCreditos } from '../fonte/escrita.js';
import { efeitosDoGrupo, membrosDaPartida } from '../fonte/grupo.js';
import { VERSAO_DO_FORMATO, CHANCE_DE_MORTE, CHANCE_DE_MORTE_COMUM } from '../fonte/regras.js';

// Uma luta perdida de mentira: todos os membros ativos caíram.
function lutaPerdida(jogo, quem = null) {
  const ms = membrosDaPartida(jogo, dados).filter((m) => m.ativo);
  return {
    combatentes: ms.filter((m) => !quem || quem.includes(m.chave)).map((m) => ({ lado: 'grupo', chave: m.chave, nome: m.nome, ehContractor: m.ehContractor, fora: true })),
  };
}

const morrer = (jogo, quem) => resolverMortes(jogo, dados, lutaPerdida(jogo, quem), { chance: 1 });

test('risco de morte: letal 35%, luta de verdade 20%; amistosa, letal: false e sem fuga não matam', async () => {
  const jogo = await partidaDe('alvin');
  const g = efeitosDoGrupo(jogo, dados);
  assert.equal(chanceDeMorteNaLuta({ letal: true }, g), CHANCE_DE_MORTE);
  assert.equal(chanceDeMorteNaLuta({}, g), CHANCE_DE_MORTE_COMUM);
  assert.equal(chanceDeMorteNaLuta({ amistoso: true }, g), 0);
  assert.equal(chanceDeMorteNaLuta({ letal: false }, g), 0);
  assert.equal(chanceDeMorteNaLuta({ podeFugir: false }, g), 0);
  assert.equal(combateLetal({ letal: true }, [], { ...g, defesas: { id: 2 } }), false);
  // As lutas letais do conteúdo deixam fugir.
  const letais = dados.jogo.situacoes.filter((s) => JSON.stringify(s).includes('"letal":true'));
  assert.ok(letais.length >= 3);
});

test('companion morta com alguém que ressuscita no séquito: volta na hora, sem garantia', async () => {
  const jogo = await partidaDe('alvin');
  lancarCreditos(jogo, 'teste', 2000);
  const aqua = ressuscitadores(dados).find((p) => p.nome === 'Aqua');
  assert.ok(comprarPessoaDoBanco(jogo, dados, { nome: 'Aqua', obra: aqua.obra, tier: aqua.tier }).ok);
  const msgs = morrer(jogo, ['yui|sword art online']);
  assert.ok(msgs.some((m) => /Yui volta a respirar/.test(m)), msgs.join(' | '));
  assert.equal(jogo.build.companions.find((c) => c.nome === 'Yui').estado, 'no séquito');
});

test('companion morre sem garantia: a linha vira `morta` e ela sai do séquito', async () => {
  const jogo = await partidaDe('alvin');
  const msgs = morrer(jogo, ['yui|sword art online']);
  assert.ok(msgs.some((m) => /Yui morreu\./.test(m)), msgs.join(' | '));
  assert.equal(jogo.build.companions.find((c) => c.nome === 'Yui').estado, 'morta');
  assert.ok(!membrosDaPartida(jogo, dados).some((m) => m.nome === 'Yui'));
});

test('Warranty Plan: renasce em 90 dias; Express Delivery em 3; Disabled Warranty desliga', async () => {
  const jogo = await partidaDe('alvin');
  lancarCreditos(jogo, 'teste', 1000);
  jogo.build.compras.push({ id: 'outros-perks/warranty-plan' });
  assert.equal(diasDeRenascimento(jogo, dados), 90);
  morrer(jogo, ['yui|sword art online']);
  assert.equal(jogo.renascimentos[0].dia, 91);
  jogo.dia = 90;
  const msgs = descansar(jogo, dados);
  assert.ok(msgs.some((m) => /Yui renasce/.test(m)), msgs.join(' | '));
  assert.equal(jogo.build.companions.find((c) => c.nome === 'Yui').estado, 'no séquito');
  jogo.build.compras.push({ id: 'outros-perks/express-delivery' });
  assert.equal(diasDeRenascimento(jogo, dados), 3);
  jogo.build.intensity.push('intensity/disabled-warranty');
  assert.equal(diasDeRenascimento(jogo, dados), null);
});

test('Fatality Defense: quem cairia fica como espírito por 7 dias e volta', async () => {
  const jogo = await partidaDe('alvin');
  lancarCreditos(jogo, 'teste', 1000);
  jogo.build.compras.push({ id: 'outros-perks/everlasting-tune-up' }, { id: 'defenses/fatality-defense' });
  const msgs = morrer(jogo, ['yui|sword art online']);
  assert.ok(msgs.some((m) => /espírito/.test(m)), msgs.join(' | '));
  assert.equal(jogo.build.companions.find((c) => c.nome === 'Yui').estado, 'no séquito');
  assert.ok(!membrosDaPartida(jogo, dados).some((m) => m.nome === 'Yui'));
  jogo.dia = 7;
  const volta = descansar(jogo, dados);
  assert.ok(volta.some((m) => /Yui se força de volta/.test(m)), volta.join(' | '));
  assert.ok(membrosDaPartida(jogo, dados).some((m) => m.nome === 'Yui'));
  // No contractor, a alma também segura: o séquito espera em vez de entrar em R.I.P.
  const c = morrer(jogo, ['contractor']);
  assert.ok(!jogo.rip && jogo.diasPendentes === 7, c.join(' | '));
});

test('R.I.P.: 9 períodos no padrão; o séquito só usa o app; comprar quem ressuscita traz o contractor de volta', async () => {
  const jogo = await partidaDe('alvin');
  jogo.build.intensity = jogo.build.intensity.filter((id) => id !== 'intensity/hustle');
  lancarCreditos(jogo, 'Intensity menor, budget maior', 0);
  morrer(jogo, ['contractor']);
  assert.ok(jogo.rip);
  assert.equal(jogo.rip.limite - periodoAbsoluto(jogo), 9);
  assert.throws(() => explorar(jogo, dados), /R\.I\.P\./);
  assert.ok(resumoDaBase(jogo, dados).morte.rip.ressuscitadores.length >= 3);
  lancarCreditos(jogo, 'teste', 500);
  const chiyo = ressuscitadores(dados).find((p) => p.nome === 'Chiyo');
  const r = comprarPessoaDoBanco(jogo, dados, { nome: chiyo.nome, obra: chiyo.obra, tier: chiyo.tier });
  assert.ok(r.ok);
  assert.ok(r.mensagens.some((m) => /volta a respirar/.test(m)), r.mensagens.join(' | '));
  assert.equal(jogo.rip, null);
  assert.ok(explorar(jogo, dados));
});

test('R.I.P.: o prazo acaba e o contrato se encerra; Hustle e Peril encurtam; Hardcore encerra na hora', async () => {
  const jogo = await partidaDe('alvin'); // tem Hustle
  jogo.build.intensity = jogo.build.intensity.filter((id) => id !== 'intensity/hustle');
  morrer(jogo, ['contractor']);
  descansar(jogo, dados); // manhã do dia 2: 3 períodos
  descansar(jogo, dados); // dia 3: 6
  assert.ok(!jogo.encerrada);
  const fim = descansar(jogo, dados).concat(descansar(jogo, dados)); // dia 4 (9), dia 5 (12)
  assert.ok(jogo.encerrada, fim.join(' | '));
  assert.throws(() => descansar(jogo, dados), /contrato acabou/);

  const hustle = await partidaDe('alvin');
  morrer(hustle, ['contractor']);
  assert.equal(hustle.rip.limite - periodoAbsoluto(hustle), 3);
  const peril = await partidaDe('alvin');
  peril.build.intensity = peril.build.intensity.filter((id) => id !== 'intensity/hustle').concat('intensity/peril');
  morrer(peril, ['contractor']);
  assert.equal(peril.rip.limite - periodoAbsoluto(peril), 0);
  irPara(peril, dados, resumoDaBase(peril, dados).lugares.find((l) => l.id !== resumoDaBase(peril, dados).lugar.id).id);
  assert.ok(peril.encerrada);
  const hard = await partidaDe('alvin');
  hard.build.intensity = hard.build.intensity.filter((id) => id !== 'intensity/hustle').concat('intensity/hardcore');
  const m = morrer(hard, ['contractor']);
  assert.ok(hard.encerrada && /Hardcore/.test(m.join(' ')));
});

test('ressurreição automática: alguém do séquito que ressuscita evita o R.I.P.', async () => {
  const jogo = await partidaDe('alvin');
  registrarCaptura(jogo, dados, { nome: 'Aqua', obra: 'KonoSuba', tier: 8 });
  const msgs = morrer(jogo, ['contractor']);
  assert.equal(jogo.rip, null);
  assert.ok(msgs.some((m) => /Resurrection/.test(m)), msgs.join(' | '));
});

test('partida do formato 3 abre no 4 com os campos da morte', async () => {
  const jogo = await partidaDe('alvin');
  const antiga = JSON.parse(JSON.stringify(jogo));
  antiga.versaoDoFormato = 3;
  for (const k of ['renascimentos', 'ausentes', 'rip', 'encerrada']) delete antiga[k];
  const nova = lerPartida(JSON.stringify(antiga));
  assert.equal(nova.versaoDoFormato, VERSAO_DO_FORMATO);
  assert.deepEqual(nova.renascimentos, []);
  assert.equal(nova.rip, null);
});
