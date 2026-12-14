// Morte, R.I.P. e garantia. Puro: sem DOM.
// Regras: regras-adicionais.md#rip, negociacoes-intensity.md#death e #warranty-plan,
// outros-perks.md#warranty-plan e #express-delivery, defenses.md#fatality-defense.
// Como o RPG as aplica: docs/design.md#morte-e-garantia.
import { nomeDoContractor } from './nome.js';
import { resultadoDaBuild, chaveDaPessoa, acharNoBanco } from './leitura.js';
import { efeitosDoGrupo, membrosDaPartida, estadoDoMembro } from './grupo.js';
import { passouNaChance } from './sorte.js';
import { trocarMarcadores } from './textos.js';
import {
  PERIODOS, CHANCE_DE_MORTE, CHANCE_DE_MORTE_COMUM, DIAS_COMO_ESPIRITO, PRAZO_DO_RIP, GARANTIA_PADRAO, GARANTIA_EXPRESSA, GARANTIA_MINIMA,
} from './regras.js';

const TAG_FATAL = 'id'; // Fatality: morte instantânea

// Índice do período desde o começo da partida (dia 1, manhã = 0).
export function periodoAbsoluto(jogo) {
  return (jogo.dia - 1) * PERIODOS.length + (jogo.periodo || 0);
}

// Risco de morte de uma luta: a chance de cada um que caiu morrer, se o grupo perder.
//   - `letal: true` no dado (o demônio renegado, o general do Rei Demônio): CHANCE_DE_MORTE.
//   - luta de verdade sem marca (emboscada, monstro, vilão): CHANCE_DE_MORTE_COMUM.
//   - sem risco: luta amistosa (treino, duelo, torneio), `letal: false` (duelo de spell cards,
//     polícia que prende) e luta sem fuga (o jogo nunca mata sem deixar fugir).
// A tag Fatality sozinha não muda nada; imunidade a Fatality (Defense comprada duas vezes) tira o risco.
export function chanceDeMorteNaLuta(spec, g) {
  if (!spec || spec.amistoso || spec.letal === false || spec.podeFugir === false) return 0;
  if ((g.defesas[TAG_FATAL] || 0) >= 2) return 0;
  return spec.letal ? CHANCE_DE_MORTE : CHANCE_DE_MORTE_COMUM;
}

export function combateLetal(spec, inimigos, g) {
  return chanceDeMorteNaLuta(spec, g) > 0;
}

function temFatalityDefense(g) {
  return (g.defesas[TAG_FATAL] || 0) >= 1 || g.lista.some((x) => x.opcao === 'defenses/fatality-defense');
}

// ---------------------------------------------------------------------------
// Garantia (Warranty Plan, Express Delivery e as variantes de Intensity)

export function diasDeRenascimento(jogo, dados) {
  const r = resultadoDaBuild(jogo, dados);
  const g = efeitosDoGrupo(jogo, dados);
  if (g.contrato.garantia === 'desligada' || !((r.posse || {})['outros-perks/warranty-plan'] > 0)) return null;
  const expressa = (r.posse || {})['outros-perks/express-delivery'] > 0;
  // Brick and Mortar: a redução conta todos os subjects (o RPG não sabe quem é amazona, então sem
  // essa cláusula não há redução).
  const n = g.contrato.garantia === 'tijolo' ? membrosDaPartida(jogo, dados).filter((m) => !m.ehContractor).length : 0;
  if (expressa) return n >= 24 ? GARANTIA_MINIMA : GARANTIA_EXPRESSA;
  const reducao = Math.min(n, 30) + (n > 30 ? Math.floor(Math.sqrt(n - 30)) : 0);
  return Math.max(30, GARANTIA_PADRAO - reducao);
}

function linhaNoSequito(jogo, chave) {
  return (jogo.build.companions || []).find((c) => chaveDaPessoa(c.nome, c.obra) === chave && (c.estado || 'no séquito') === 'no séquito');
}

// Uma companion morre: a linha vira `morta`; com garantia, o renascimento fica marcado.
function morrerCompanion(jogo, dados, x, g, mortos) {
  const msgs = [];
  // Alguém do séquito que ressuscita (e não morreu junto) traz de volta na hora.
  const quem = ressuscitadorNoSequito(jogo, dados, mortos);
  if (quem && quem.chave !== x.chave) {
    const est = jogo.membros[x.chave];
    if (est) est.pv = 1;
    msgs.push(x.nome + ' morre. ' + trocarMarcadores(quem.como, { contractor: x.nome }) + ' ' + x.nome + ' volta a respirar.');
    return msgs;
  }
  if (temFatalityDefense(g)) {
    jogo.ausentes[x.chave] = { ate: jogo.dia + DIAS_COMO_ESPIRITO, nome: x.nome, motivo: 'espirito' };
    msgs.push(x.nome + ' caiu, mas a Fatality Defense segura a alma: fica como espírito sem corpo até o dia ' + (jogo.dia + DIAS_COMO_ESPIRITO) + '.');
    return msgs;
  }
  const linha = linhaNoSequito(jogo, x.chave);
  if (!linha) return msgs;
  const dias = diasDeRenascimento(jogo, dados);
  linha.estado = 'morta';
  delete jogo.membros[x.chave];
  if (dias != null) {
    jogo.renascimentos.push({ chave: x.chave, nome: x.nome, obra: linha.obra || '', dia: jogo.dia + dias });
    msgs.push(x.nome + ' morreu. A garantia da Company entrega um corpo novo no dia ' + (jogo.dia + dias) + '.');
  } else msgs.push(x.nome + ' morreu.');
  return msgs;
}

// Fim de uma luta perdida com risco: quem caiu pode morrer (pela sorte da partida). Ordem: quem
// ressuscita no séquito, Fatality Defense, Warranty Plan (Express Delivery encurta); o contractor
// sem nada disso entra em R.I.P., e no fim do prazo o contrato acaba (fim de jogo).
export function resolverMortes(jogo, dados, combate, { chance = combate.chanceDeMorte != null ? combate.chanceDeMorte : CHANCE_DE_MORTE } = {}) {
  estadoDaMorte(jogo);
  const msgs = [];
  const g = efeitosDoGrupo(jogo, dados);
  const mortos = combate.combatentes.filter((x) => x.lado === 'grupo' && x.chave && x.fora && passouNaChance(jogo.sorte, chance));
  const chaves = new Set(mortos.map((x) => x.chave));
  for (const x of mortos) if (!x.ehContractor) msgs.push(...morrerCompanion(jogo, dados, x, g, chaves));
  if (mortos.some((x) => x.ehContractor)) msgs.push(...morrerContractor(jogo, dados, g, chaves));
  return msgs;
}

// ---------------------------------------------------------------------------
// R.I.P.

export function ressuscitadores(dados) {
  return ((dados.jogo && dados.jogo.ressurreicao && dados.jogo.ressurreicao.pessoas) || []).map((p) => {
    const b = acharNoBanco(dados, p.nome, p.obra);
    return { ...p, tier: b ? b.tier : null, chave: chaveDaPessoa(b ? b.nome : p.nome, b ? b.obra : p.obra) };
  });
}

// Quem ressuscita e está no séquito, vivo: fora quem acabou de morrer na mesma luta.
function ressuscitadorNoSequito(jogo, dados, mortos = null) {
  const lista = ressuscitadores(dados);
  const membros = membrosDaPartida(jogo, dados);
  for (const p of lista) {
    const m = membros.find((x) => !x.ehContractor && x.chave === p.chave && (mortos ? !mortos.has(x.chave) : x.pv > 0));
    if (m) return p;
  }
  return null;
}

function trazerDeVolta(jogo, dados, p) {
  const contractor = membrosDaPartida(jogo, dados).find((m) => m.ehContractor);
  if (contractor) estadoDoMembro(jogo, contractor.chave).pv = 1;
  jogo.rip = null;
  return trocarMarcadores(p.como, { contractor: nomeDoContractor(jogo, 'o contractor') }) + ' ' + nomeDoContractor(jogo, 'O contractor') + ' volta a respirar.';
}

function morrerContractor(jogo, dados, g, mortos = null) {
  const nome = nomeDoContractor(jogo, 'O contractor');
  // Fatality Defense: a alma se agarra à vida e volta depois de um tempo (ressurreição automática).
  if (temFatalityDefense(g)) {
    jogo.diasPendentes = (jogo.diasPendentes || 0) + DIAS_COMO_ESPIRITO;
    return [nome + ' cai, mas a Fatality Defense segura a alma. O séquito espera ' + DIAS_COMO_ESPIRITO + ' dias até ' + nome + ' se forçar de volta à vida.'];
  }
  // Alguém do séquito que ressuscita: o R.I.P. nem começa.
  const quem = ressuscitadorNoSequito(jogo, dados, mortos);
  if (quem) return [nome + ' morre. ' + trazerDeVolta(jogo, dados, quem)];
  if (g.contrato.morte === 'hardcore') return encerrarContrato(jogo, nome + ' morreu. Com Hardcore, não há R.I.P.: o contrato acabou.');
  const prazo = PRAZO_DO_RIP[g.contrato.morte] != null ? PRAZO_DO_RIP[g.contrato.morte] : PRAZO_DO_RIP.padrao;
  jogo.rip = { inicio: periodoAbsoluto(jogo), limite: periodoAbsoluto(jogo) + prazo, dia: jogo.dia };
  const horas = { padrao: '72 horas', hustle: '24 horas', peril: '1 hora' }[g.contrato.morte] || '72 horas';
  return [nome + ' morreu. Começa o R.I.P.: o séquito tem ' + horas + ' para trazê-lo de volta. O app de compras mostra quem consegue.'];
}

// Depois de cada compra, entrega ou chegada: alguém que ressuscita entrou no séquito?
export function tentarRessurreicao(jogo, dados) {
  if (!jogo.rip) return [];
  const quem = ressuscitadorNoSequito(jogo, dados);
  return quem ? [trazerDeVolta(jogo, dados, quem)] : [];
}

// A cada período que passa: o prazo do R.I.P. acabou?
export function conferirRip(jogo) {
  if (!jogo.rip || periodoAbsoluto(jogo) <= jogo.rip.limite) return [];
  return encerrarContrato(jogo, 'O prazo do R.I.P. acabou. O contrato de ' + nomeDoContractor(jogo, 'o contractor') + ' foi encerrado: o séquito está livre, e os perks da Company se apagaram.');
}

export function encerrarContrato(jogo, motivo) {
  jogo.encerrada = { motivo, dia: jogo.dia };
  jogo.rip = null;
  jogo.cena = null;
  return [motivo];
}

// ---------------------------------------------------------------------------
// Renascimentos e espíritos, no começo de cada dia.

export function conferirRenascimentos(jogo) {
  const msgs = [];
  jogo.renascimentos = (jogo.renascimentos || []).filter((r) => {
    if (r.dia > jogo.dia) return true;
    const linha = (jogo.build.companions || []).find((c) => chaveDaPessoa(c.nome, c.obra) === r.chave && c.estado === 'morta');
    if (linha) {
      linha.estado = 'no séquito';
      delete jogo.membros[r.chave];
      msgs.push(r.nome + ' renasce num corpo novo, entregue pela garantia da Company, com todas as memórias.');
    }
    return false;
  });
  for (const [chave, a] of Object.entries(jogo.ausentes || {})) {
    if (a.ate > jogo.dia) continue;
    delete jogo.ausentes[chave];
    const est = jogo.membros[chave];
    if (est) est.pv = 1;
    msgs.push(a.nome + ' se força de volta a um corpo e volta ao séquito.');
  }
  return msgs;
}

export function estadoDaMorte(jogo) {
  if (!Array.isArray(jogo.renascimentos)) jogo.renascimentos = [];
  if (!jogo.ausentes) jogo.ausentes = {};
  if (jogo.rip === undefined) jogo.rip = null;
  if (jogo.encerrada === undefined) jogo.encerrada = null;
  return jogo;
}

// Para a tela.
export function resumoDaMorte(jogo, dados) {
  estadoDaMorte(jogo);
  const out = {
    encerrada: jogo.encerrada,
    rip: null,
    renascimentos: jogo.renascimentos.slice(),
    espiritos: Object.entries(jogo.ausentes).map(([chave, a]) => ({ chave, ...a })),
  };
  if (jogo.rip) {
    out.rip = { periodosRestantes: Math.max(0, jogo.rip.limite - periodoAbsoluto(jogo)), ressuscitadores: ressuscitadores(dados) };
  }
  return out;
}
