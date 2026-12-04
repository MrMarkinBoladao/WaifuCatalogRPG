// Economia do dia a dia: o salário da Company e os serviços dos lugares. Puro: sem DOM.
// Salário (servicos-e-missoes.md#salário): 10.000 dólares a cada 30 dias, mais um bônus pelas
// capturas do mês (preço de lista, 1 crédito = 100 dólares), em dinheiro do mundo. Serviços em
// `dados/servicos.json`: os de `salario` gastam esse dinheiro; os de `creditos` viram linha da
// build. Como o RPG aplica, em docs/design.md#economia.
import { lancarCreditos } from './escrita.js';
import { resultadoDaBuild, mundoEhDaObra, localAtual } from './leitura.js';
import { curarGrupo, darExperiencia, estadoDoMembro, membrosDaPartida } from './grupo.js';
import { lugarCombina, mapaDoMundo } from './mundo.js';
import { fatorDePrecoDoMundo } from './variancia.js';
import { calcularExpressao } from './textos.js';
import { interessesDaPessoa } from './condicoes.js';
import { mudarRelacao, anotarNaFicha } from './relacoes.js';

export const BONUS_DO_PRESENTE_CERTO = 4;

// O presente certo para o interesse (dados/personalidades.json, `interesses`).
function presenteDoInteresse(dados, k) {
  const i = (dados.jogo && dados.jogo.personalidades && dados.jogo.personalidades.interesses || {})[k];
  return (i && i.presente) || 'algo do gosto';
}
import { experienciaDoTreino, SALARIO_MENSAL, PERIODO_DE_SALARIO, DOLARES_POR_CREDITO, MAX_EQUIPAMENTOS } from './regras.js';

export function estadoDoSalario(jogo) {
  if (!jogo.salario) jogo.salario = { saldo: 0, ultimoPagamento: 0, capturasDoMes: 0 };
  return jogo.salario;
}

// Preço de lista de uma captura (tabela oficial do Builder), para o bônus do mês.
export function anotarCapturaNoSalario(jogo, dados, tier) {
  const tabela = (dados.economia && dados.economia.precoPorTier && dados.economia.precoPorTier.tier) || {};
  estadoDoSalario(jogo).capturasDoMes += Number(tabela[String(tier)]) || 0;
}

// No começo de cada dia: paga o salário no dia 1 e a cada 30 dias.
export function pagarSalario(jogo, dados) {
  const s = estadoDoSalario(jogo);
  if (s.ultimoPagamento && jogo.dia - s.ultimoPagamento < PERIODO_DE_SALARIO) return [];
  const bonus = s.capturasDoMes * DOLARES_POR_CREDITO;
  s.saldo += SALARIO_MENSAL + bonus;
  s.ultimoPagamento = jogo.dia;
  s.capturasDoMes = 0;
  const moeda = dados ? moedaDoMundo(jogo, dados) : MOEDA_PADRAO;
  return ['O salário da Company caiu no Smart Device: ' + dinheiro(SALARIO_MENSAL + bonus, moeda) + (bonus ? ' (com ' + dinheiro(bonus, moeda) + ' de bônus pelas capturas)' : '') + '.'];
}

// Dinheiro do mundo: o salário fica guardado em dólares, e o Smart Device mostra no dinheiro de
// onde o grupo está (`moeda` do mapa, docs/mundos.md). Mundo sem moeda própria: dólares.
const MOEDA_PADRAO = { formato: 'US$ {v}', porDolar: 1 };

export function moedaDoMundo(jogo, dados) {
  const mapa = mapaDoMundo(dados, localAtual(jogo.build));
  return (mapa && mapa.moeda) || MOEDA_PADRAO;
}

export function dinheiro(v, moeda = MOEDA_PADRAO) {
  const n = v * (moeda.porDolar || 1);
  const arred = n >= 1000 ? Math.round(n / 10) * 10 : Math.round(n);
  return moeda.formato.replace('{v}', arred.toLocaleString('pt-BR'));
}

function servicosDosDados(dados) {
  return (dados.jogo && dados.jogo.servicos) || [];
}

export function precoDoServico(s, local) {
  return Math.max(0, Math.round(calcularExpressao(s.preco, { dr: Number(local.dr) || 1 })));
}

// Serviços do lugar atual, com preço e se dá para usar hoje.
export function servicosAqui(jogo, dados, lugar) {
  if (!lugar || lugar.casa) return [];
  const local = localAtual(jogo.build);
  const usados = jogo.servicosUsados || {};
  return servicosDosDados(dados).filter((s) => lugarCombina(s.lugar, lugar)).map((s) => ({
    ...s,
    custo: s.moeda === 'creditos' ? precoDoServico(s, local) : Math.round(precoDoServico(s, local) * fatorDePrecoDoMundo(jogo, local)),
    usadoHoje: usados[s.id] === jogo.dia,
  }));
}

function podePagar(jogo, dados, s, custo) {
  if (s.moeda === 'creditos') {
    const r = resultadoDaBuild(jogo, dados);
    if (r.conferencia.divida) return 'Com dívida, a Company não paga nada por você.';
    return r.conferencia.saldoFinal >= custo ? null : 'Créditos insuficientes.';
  }
  return estadoDoSalario(jogo).saldo >= custo ? null : 'Dinheiro do salário insuficiente.';
}

// Usa um serviço. opcoes: { alvo: chave do conhecido (presente), membro: chave, atributo (equipamento) }.
export function usarServico(jogo, dados, lugar, id, opcoes = {}) {
  const s = servicosAqui(jogo, dados, lugar).find((x) => x.id === id);
  if (!s) return { ok: false, motivo: 'Esse serviço não existe aqui.' };
  if (s.usadoHoje) return { ok: false, motivo: 'Já usaram esse serviço hoje.' };
  const falta = podePagar(jogo, dados, s, s.custo);
  if (falta) return { ok: false, motivo: falta };
  const ef = s.efeito || {};
  const msgs = [];
  if (ef.presente) {
    // Para alguém do séquito ("membro:<chave>") ou para um conhecido deste mundo. Quem tem interesse
    // conhecido (dados/personalidades.json) ganha o presente certo, que vale mais.
    const alvo = String(opcoes.alvo || '');
    if (alvo.startsWith('membro:')) {
      const m = membrosDaPartida(jogo, dados).find((y) => !y.ehContractor && y.chave === alvo.slice(7));
      if (!m) return { ok: false, motivo: 'Escolha alguém do séquito.' };
      const certo = interessesDaPessoa(dados, m)[0];
      const r = mudarRelacao(jogo, dados, m, { amizade: certo ? 6 : 3, confianca: 1 });
      anotarNaFicha(jogo, m.chave, 'Ganhou ' + (certo ? presenteDoInteresse(dados, certo) : 'um presente') + '.');
      msgs.push(m.nome + ' recebe ' + (certo ? presenteDoInteresse(dados, certo) + ', bem o que queria' : 'o presente') + '. Amizade: ' + r.amizade + '.');
    } else {
      const x = jogo.relacoes[alvo];
      if (!x || x.capturada || !mundoEhDaObra(dados, localAtual(jogo.build).mundo, x.obra)) return { ok: false, motivo: 'Escolha alguém que o grupo conhece neste mundo.' };
      const certo = interessesDaPessoa(dados, x)[0];
      const n = ef.presente + (certo ? BONUS_DO_PRESENTE_CERTO : 0);
      x.afinidade = Math.min(99, x.afinidade + n);
      msgs.push(x.nome + ' recebe ' + (certo ? presenteDoInteresse(dados, certo) + ', bem o que queria' : 'o presente') + '. Afinidade: +' + n + ' (' + x.afinidade + '/100).');
    }
  }
  if (ef.equipamento) {
    const m = membrosDaPartida(jogo, dados).find((y) => y.chave === opcoes.membro);
    if (!m) return { ok: false, motivo: 'Escolha um membro do séquito.' };
    if (!['pvMax', 'ataque', 'defesa', 'velocidade', 'vontade'].includes(opcoes.atributo)) return { ok: false, motivo: 'Escolha um atributo.' };
    const est = estadoDoMembro(jogo, m.chave);
    est.equipamento = est.equipamento || [];
    if (est.equipamento.length >= MAX_EQUIPAMENTOS) return { ok: false, motivo: m.nome + ' já tem ' + MAX_EQUIPAMENTOS + ' peças sob medida.' };
    est.equipamento.push({ atributo: opcoes.atributo, percentual: ef.equipamento });
    msgs.push('Equipamento novo para ' + m.nome + ': +' + ef.equipamento + '%.');
  }
  if (ef.curar) {
    curarGrupo(jogo, dados, ef.curar);
    msgs.push(ef.curar >= 100 ? 'O séquito sai inteiro.' : 'O séquito recupera um pouco.');
  }
  if (ef.treino) {
    const ativos = membrosDaPartida(jogo, dados).filter((m) => m.ativo);
    const xp = experienciaDoTreino(localAtual(jogo.build).dr) * ef.treino;
    msgs.push('O mestre puxa todo mundo ao limite: +' + xp + ' de experiência.');
    msgs.push(...darExperiencia(jogo, ativos.map((m) => m.chave), xp, Object.fromEntries(ativos.map((m) => [m.chave, m.nome]))));
  }
  if (ef.mover) {
    jogo.transporte = jogo.dia;
    msgs.push('O transporte espera: a próxima ida a outro lugar hoje não gasta período.');
  }
  if (ef.portal) {
    jogo.bonusDePortal = (jogo.bonusDePortal || 0) + ef.portal;
    msgs.push('A dica entra na barra do portal da próxima exploração (+' + ef.portal + ').');
  }
  if (s.moeda === 'creditos') lancarCreditos(jogo, 'serviço: ' + s.nome + ', dia ' + jogo.dia, -s.custo);
  else estadoDoSalario(jogo).saldo -= s.custo;
  jogo.servicosUsados = jogo.servicosUsados || {};
  jogo.servicosUsados[s.id] = jogo.dia;
  return { ok: true, servico: s, mensagens: msgs, gastaPeriodo: !!s.gastaPeriodo };
}

