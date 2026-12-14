// Relações do séquito: o que cada membro sente pelo contractor, em dimensões, e o laço entre
// duas companions. Puro: sem DOM. Como funciona: docs/design.md#relações.
//
// Dimensões com o contractor (0 a 100): amizade, confiança, respeito, lealdade, rivalidade e,
// só onde o jogador ligou e a pessoa é adulta em toda versão possível (idades.js), romance.
// Quem não tem idade conhecida fica de fora: o jogo nunca supõe.
// Laço entre duas companions: amizade e rivalidade.
import { nomeDoContractor } from './nome.js';
import { normalizarNome } from '../vendor/builder/fonte/motor.js';
import { resultadoDaBuild } from './leitura.js';
import { membrosDaPartida } from './grupo.js';
import { trocarMarcadores } from './textos.js';
import { estadoDaIdade, textoDaIdade } from './idades.js';
import { DIMENSOES, RELACAO_INICIAL, LEALDADE_MINIMA_PARA_LUTAR, DIAS_ATE_SENTIR_FALTA } from './regras.js';
import { etapaDeArco, falaDeConversa } from './dialogos.js';

// Traços de personalidade de quem a obra define (dados/personalidades.json). Sem sorteio.
export function tracosDe(dados, membro) {
  const lista = (dados.jogo && dados.jogo.personalidades && dados.jogo.personalidades.pessoas) || [];
  const p = lista.find((x) => normalizarNome(x.nome) === normalizarNome(membro.nome) && normalizarNome(x.obra) === normalizarNome(membro.obra || ''));
  return p ? p.tracos : [];
}

function tem(dados, membro, traco) {
  return tracosDe(dados, membro).includes(traco);
}

function limitar(v) {
  return Math.max(0, Math.min(100, Math.round(v)));
}

export function estadoDasRelacoes(jogo) {
  if (!jogo.lacos) jogo.lacos = {}; // "chaveA|chaveB" (ordem alfabética) -> { amizade, rivalidade }
  if (!jogo.conversas) jogo.conversas = {}; // chave -> dia da última conversa
  if (!jogo.opcoes) jogo.opcoes = {};
  if (jogo.opcoes.romance == null) jogo.opcoes.romance = false;
  return jogo;
}

// No Loyalty (ou mais restrita): a binding não dá lealdade; quem entra começa com a afinidade.
function semLealdadeDeBinding(jogo, dados) {
  const posse = resultadoDaBuild(jogo, dados).posse || {};
  return posse['intensity/no-loyalty'] > 0 || posse['intensity/no-bindings'] > 0;
}

// O que um membro sente pelo contractor (cria na primeira vez).
export function relacaoDoMembro(jogo, dados, membro) {
  const est = jogo.membros[membro.chave] || (jogo.membros[membro.chave] = {});
  if (!est.relacao) {
    const r = { ...RELACAO_INICIAL };
    if (semLealdadeDeBinding(jogo, dados)) {
      const conhecido = Object.values(jogo.relacoes || {}).find((x) => normalizarNome(x.nome) === normalizarNome(membro.nome));
      r.lealdade = limitar(conhecido ? conhecido.afinidade : 20);
    }
    est.relacao = r;
  }
  return est.relacao;
}

export function mudarRelacao(jogo, dados, membro, mudancas) {
  const r = relacaoDoMembro(jogo, dados, membro);
  for (const [k, v] of Object.entries(mudancas)) {
    if (k === 'romance' && !podeTerRomance(jogo, dados, membro)) continue;
    if (!DIMENSOES.includes(k)) continue;
    r[k] = limitar((r[k] || 0) + v);
  }
  if (tem(dados, membro, 'leal') && r.lealdade < 60 && !semLealdadeDeBinding(jogo, dados)) r.lealdade = 60;
  return r;
}

// Romance: opcional (desligado por padrão), não explícito, e só com quem é adulta pela regra de
// idade (idades.js): 18 anos ou mais na versão dela, ou em toda versão possível quando a versão
// não é certa. Idade desconhecida não libera. A idade avança com os dias, então quem entrou menor
// passa a poder quando faz 18; o valor de romance guardado nunca se perde, só fica sem efeito.
export function podeTerRomance(jogo, dados, membro) {
  if (!jogo.opcoes || !jogo.opcoes.romance || membro.ehContractor) return false;
  return estadoDaIdade(jogo, dados, membro).estado === 'maior';
}

// Idade para a tela: estado, texto curto, por quê e de onde vem o dado.
function idadeParaATela(jogo, dados, m) {
  const e = estadoDaIdade(jogo, dados, m);
  return { estado: e.estado, texto: textoDaIdade(e), motivo: e.motivo, fonte: e.fonte, versao: e.versao };
}

export function ligarRomance(jogo, ligado) {
  estadoDasRelacoes(jogo).opcoes.romance = !!ligado;
  return jogo.opcoes.romance;
}

// Lealdade baixa (só acontece com No Loyalty): a pessoa não aceita lutar ainda.
export function recusaLutar(jogo, dados, membro) {
  if (membro.ehContractor) return false;
  return relacaoDoMembro(jogo, dados, membro).lealdade < LEALDADE_MINIMA_PARA_LUTAR;
}

// ---------------------------------------------------------------------------
// Ficha: o histórico do relacionamento de cada companion (o que aconteceu entre os dois), para o perfil.

export const MAX_DA_FICHA = 40;

export function anotarNaFicha(jogo, chave, texto) {
  if (!chave || !texto) return;
  const est = jogo.membros[chave] || (jogo.membros[chave] = {});
  const f = est.ficha || (est.ficha = []);
  if (f.length && f[f.length - 1].dia === jogo.dia && f[f.length - 1].texto === texto) return;
  f.push({ dia: jogo.dia, texto });
  if (f.length > MAX_DA_FICHA) f.splice(0, f.length - MAX_DA_FICHA);
}

// Perfil de uma companion: quem é, o que sente, com quem se dá e o que já viveu com o contractor.
export function perfilDoMembro(jogo, dados, chave) {
  estadoDasRelacoes(jogo);
  const cs = companions(jogo, dados);
  const m = cs.find((x) => x.chave === chave);
  if (!m) return null;
  const ficha = ((jogo.membros[chave] || {}).ficha || []).slice().reverse();
  const pessoas = (dados.jogo && dados.jogo.personalidades && dados.jogo.personalidades.pessoas) || [];
  const p = pessoas.find((x) => normalizarNome(x.nome) === normalizarNome(m.nome) && normalizarNome(x.obra) === normalizarNome(m.obra || ''));
  return {
    chave, nome: m.nome, obra: m.obra, tier: m.tierNum, papel: m.papel,
    tracos: p ? p.tracos || [] : [],
    interesses: p ? p.interesses || [] : [],
    relacao: { ...relacaoDoMembro(jogo, dados, m) },
    romancePossivel: podeTerRomance(jogo, dados, m),
    idade: idadeParaATela(jogo, dados, m),
    lacos: cs.filter((x) => x.chave !== chave).map((x) => ({ nome: x.nome, ...lacoAtual(jogo, m, x) })).sort((a, b) => b.amizade + b.rivalidade - (a.amizade + a.rivalidade)),
    ficha,
  };
}

// ---------------------------------------------------------------------------
// Laços entre companions

function chaveDoLaco(a, b) {
  return a < b ? a + '|' + b : b + '|' + a;
}

// O laço sem criar (para conferir condições sem mexer na partida).
export function lacoAtual(jogo, a, b) {
  const l = (jogo.lacos || {})[chaveDoLaco(a.chave, b.chave)];
  if (l) return l;
  const mesmaObra = normalizarNome(a.obra || '') && normalizarNome(a.obra || '') === normalizarNome(b.obra || '');
  return { amizade: mesmaObra ? 30 : 10, rivalidade: 0 };
}

export function mudarLaco(jogo, a, b, mudancas) {
  const l = lacoEntre(jogo, a, b);
  for (const k of ['amizade', 'rivalidade']) if (mudancas[k]) l[k] = limitar(l[k] + mudancas[k]);
  return l;
}

export function lacoEntre(jogo, a, b) {
  estadoDasRelacoes(jogo);
  const k = chaveDoLaco(a.chave, b.chave);
  if (!jogo.lacos[k]) {
    const mesmaObra = normalizarNome(a.obra || '') && normalizarNome(a.obra || '') === normalizarNome(b.obra || '');
    jogo.lacos[k] = { amizade: mesmaObra ? 30 : 10, rivalidade: 0 };
  }
  return jogo.lacos[k];
}

function companions(jogo, dados) {
  return membrosDaPartida(jogo, dados).filter((m) => !m.ehContractor);
}

// ---------------------------------------------------------------------------
// O que mexe nas relações (chamado por jogo.js). Cada um devolve as mensagens.

// Vitória: quem lutou respeita mais o contractor, e quem lutou junto fica mais próximo.
export function depoisDaVitoria(jogo, dados, chavesQueLutaram) {
  const ms = companions(jogo, dados).filter((m) => chavesQueLutaram.includes(m.chave));
  for (const m of ms) mudarRelacao(jogo, dados, m, { respeito: tem(dados, m, 'competitiva') ? 4 : 2, confianca: 1, lealdade: 1 });
  for (let i = 0; i < ms.length; i++) for (let j = i + 1; j < ms.length; j++) {
    const l = lacoEntre(jogo, ms[i], ms[j]);
    l.amizade = limitar(l.amizade + 1);
  }
  return reacaoAoCombate(jogo, dados, ms, 'vitoria');
}

// Derrota: quem lutou perde um pouco de confiança, menos quem é leal; a reação vem igual.
export function depoisDaDerrota(jogo, dados, chavesQueLutaram) {
  const ms = companions(jogo, dados).filter((m) => chavesQueLutaram.includes(m.chave));
  for (const m of ms) if (!tem(dados, m, 'leal')) mudarRelacao(jogo, dados, m, { confianca: -1 });
  return reacaoAoCombate(jogo, dados, ms, 'derrota');
}

// Uma companion que lutou comenta o resultado, do jeito do traço dela (dados/personalidades.json,
// `reacoes`). Quem fala gira pelo dia, sem sorteio; quem não tem traço usa a fala padrão.
export function reacaoAoCombate(jogo, dados, ms, resultado) {
  const reacoes = ((dados.jogo && dados.jogo.personalidades && dados.jogo.personalidades.reacoes) || {})[resultado];
  if (!reacoes || !ms.length) return [];
  const m = ms[jogo.dia % ms.length];
  const traco = tracosDe(dados, m).find((t) => reacoes[t]);
  const lista = reacoes[traco || 'padrao'] || [];
  if (!lista.length) return [];
  const texto = lista[(jogo.dia + ms.length) % lista.length];
  return [trocarMarcadores(texto, { companion: m.nome, contractor: nomeDoContractor(jogo, 'o contractor') })];
}

// Treino junto: amizade.
export function depoisDoTreino(jogo, dados, chaves) {
  for (const m of companions(jogo, dados).filter((x) => chaves.includes(x.chave))) mudarRelacao(jogo, dados, m, { amizade: 2, respeito: tem(dados, m, 'seria') ? 3 : 1 });
  return [];
}

// Venda: quem fica reage. A confiança no contractor cai para todos, mais para quem era amiga da
// vendida; quem era rival quase não se abala.
export function depoisDaVenda(jogo, dados, vendida) {
  const msgs = [];
  for (const m of companions(jogo, dados)) {
    if (m.chave === vendida.chave) continue;
    const l = lacoEntre(jogo, m, vendida);
    let golpe = l.rivalidade > l.amizade ? 2 : 5 + Math.round(l.amizade / 10);
    if (tem(dados, m, 'leal')) golpe = Math.round(golpe * 1.5);
    if (tem(dados, m, 'calculista')) golpe = Math.round(golpe / 2);
    mudarRelacao(jogo, dados, m, { confianca: -golpe, lealdade: -Math.ceil(golpe / 2) });
    if (l.amizade >= 40) anotarNaFicha(jogo, m.chave, 'Sentiu muito a venda de ' + vendida.nome + '.');
    if (l.amizade >= 40) msgs.push(m.nome + ' não fala com ' + nomeDoContractor(jogo, 'o contractor') + ' pelo resto do dia: ' + vendida.nome + ' era amiga.');
    else if (l.rivalidade > l.amizade && l.rivalidade >= 30) msgs.push(m.nome + ' não parece sentir falta de ' + vendida.nome + '.');
  }
  return msgs;
}

// Um dia novo: quem está na reserva há muito tempo sente falta de ir junto.
export function conferirAusencias(jogo, dados) {
  const msgs = [];
  for (const m of companions(jogo, dados)) {
    const est = jogo.membros[m.chave];
    if (!est) continue;
    if (m.ativo) {
      est.reservaDesde = null;
      continue;
    }
    if (!est.reservaDesde) est.reservaDesde = jogo.dia;
    if (tem(dados, m, 'alegre')) continue;
    const dias = jogo.dia - est.reservaDesde;
    const limite = tem(dados, m, 'orgulhosa') ? 4 : DIAS_ATE_SENTIR_FALTA;
    if (dias >= limite) {
      mudarRelacao(jogo, dados, m, { amizade: -1, confianca: -1 });
      if (dias === limite) msgs.push(m.nome + (limite < DIAS_ATE_SENTIR_FALTA ? ' não aguenta mais ficar de fora e diz isso na cara.' : ' está há uma semana na reserva e pergunta se ainda vai junto em alguma coisa.'));
    }
  }
  return msgs;
}

// Conversar com um membro (uma vez por dia): amizade e confiança; com romance ligado e a pessoa
// elegível, o romance cresce devagar, sem nada explícito.
export function conversar(jogo, dados, chave) {
  estadoDasRelacoes(jogo);
  const m = companions(jogo, dados).find((x) => x.chave === chave);
  if (!m) return { ok: false, motivo: 'Essa pessoa não está no séquito.' };
  if (jogo.conversas[chave] === jogo.dia) return { ok: false, motivo: 'Vocês já conversaram hoje.' };
  jogo.conversas[chave] = jogo.dia;
  const mud = { amizade: 3, confianca: 2 };
  if (tem(dados, m, 'gentil')) mud.amizade += 2;
  if (tem(dados, m, 'timida') && relacaoDoMembro(jogo, dados, m).amizade < 40) {
    mud.amizade -= 1;
    mud.confianca += 2;
  }
  if (podeTerRomance(jogo, dados, m) && relacaoDoMembro(jogo, dados, m).amizade >= 50) mud.romance = 2;
  const r = mudarRelacao(jogo, dados, m, mud);
  if (r.lealdade < 100 && semLealdadeDeBinding(jogo, dados)) r.lealdade = limitar(r.lealdade + 3);
  // O que ela diz (dialogos.js): a próxima etapa do arco dela, se destravou; senão, uma lembrança
  // ou uma fala do humor. A etapa do arco mexe um pouco na relação (nunca em romance).
  const arco = etapaDeArco(jogo, dados, m);
  let falas = [];
  if (arco) {
    mudarRelacao(jogo, dados, m, arco.relacao);
    anotarNaFicha(jogo, chave, 'Abriu-se com ' + nomeDoContractor(jogo, 'o contractor') + ': ' + arco.titulo + '.');
    falas = arco.falas;
  } else {
    const f = falaDeConversa(jogo, dados, m);
    if (f) falas = [f];
  }
  const tom = r.amizade >= 70 ? 'como velhos amigos' : r.amizade >= 40 ? 'à vontade' : 'ainda medindo as palavras';
  anotarNaFicha(jogo, chave, 'Conversaram, ' + tom + '.');
  return {
    ok: true, nome: m.nome, relacao: r,
    mensagens: [nomeDoContractor(jogo, 'O contractor') + ' e ' + m.nome + ' conversam um tempo, ' + tom + '.'],
    falas,
    arco: arco ? { traco: arco.traco, etapa: arco.etapa, titulo: arco.titulo, relacao: arco.relacao } : null,
  };
}

// Para a tela: a relação de cada companion, e os laços mais fortes.
export function resumoDasRelacoes(jogo, dados) {
  estadoDasRelacoes(jogo);
  const cs = companions(jogo, dados);
  const membros = cs.map((m) => ({ chave: m.chave, nome: m.nome, tracos: tracosDe(dados, m), relacao: { ...relacaoDoMembro(jogo, dados, m) }, romancePossivel: podeTerRomance(jogo, dados, m), idade: idadeParaATela(jogo, dados, m), recusa: recusaLutar(jogo, dados, m), conversouHoje: jogo.conversas[m.chave] === jogo.dia }));
  const lacos = [];
  for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
    const l = lacoEntre(jogo, cs[i], cs[j]);
    lacos.push({ a: cs[i].nome, b: cs[j].nome, ...l });
  }
  lacos.sort((x, y) => Math.max(y.amizade, y.rivalidade) - Math.max(x.amizade, x.rivalidade));
  return { membros, lacos: lacos.slice(0, 8), romance: !!jogo.opcoes.romance };
}
