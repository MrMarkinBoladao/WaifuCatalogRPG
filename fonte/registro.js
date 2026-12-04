// Enciclopédia dos mundos e conquistas (docs/design.md#registro). Puro: sem DOM.
//
// Enciclopédia: para cada mundo por onde o grupo passou, os lugares (os visitados com descrição, os
// outros só pelo nome que o mapa dá), as facções e a reputação, quem o grupo conhece de lá e o
// andamento das histórias.
// Conquistas: dados/conquistas.json, cada uma com faixas sobre o placar da partida.
import { localAtual, mundoEhDaObra } from './leitura.js';
import { mapaDoMundo, chaveDoMundo, lugarAtual, lugarDescoberto } from './mundo.js';
import { faccoesDoMundo } from './reputacao.js';
import { membrosDaPartida } from './grupo.js';
import { dentroDosLimites } from './condicoes.js';

function mundosDaPartida(build) {
  const lista = [{ mundo: build.mundo || '', condicao: build.condicao || '', dr: Number(build.dr) || 1 }].concat(build.mundosVisitados || []);
  const vistos = new Map();
  for (const m of lista) if (m.mundo) vistos.set(chaveDoMundo(m), { mundo: m.mundo, condicao: m.condicao || '', dr: Number(m.dr) || 1 });
  return [...vistos.values()];
}

export function enciclopediaDaPartida(jogo, dados) {
  const atual = chaveDoMundo(localAtual(jogo.build));
  const aqui = lugarAtual(jogo, dados);
  return mundosDaPartida(jogo.build).map((local) => {
    const k = chaveDoMundo(local);
    const mapa = mapaDoMundo(dados, local);
    const vistos = new Set(((jogo.lugaresVistos || {})[k] || []).concat(k === atual && aqui ? [aqui.id] : []));
    const inicio = mapa.lugares.find((l) => l.inicio) || mapa.lugares[0];
    if (inicio) vistos.add(inicio.id);
    const rep = (jogo.reputacao || {})[k] || {};
    const est = (jogo.campanhas || {})[k] || null;
    return {
      mundo: local.mundo,
      condicao: local.condicao,
      dr: local.dr,
      atual: k === atual,
      lugares: mapa.lugares.filter((l) => !l.casa && lugarDescoberto(jogo, local, l)).map((l) => ({ nome: l.nome, visto: vistos.has(l.id), descricao: vistos.has(l.id) ? l.descricao || '' : '' })),
      faccoes: Object.entries(faccoesDoMundo(mapa)).map(([id, f]) => ({ nome: f.nome, reputacao: rep[id] || 0 })),
      conhecidos: Object.values(jogo.relacoes || {}).filter((r) => r.obra && mundoEhDaObra(dados, local.mundo, r.obra)).map((r) => ({ nome: r.nome, afinidade: r.afinidade, capturada: !!r.capturada })).sort((a, b) => b.afinidade - a.afinidade),
      historias: (mapa.campanhas || []).map((c) => ({
        titulo: c.titulo,
        concluida: !!(est && ((est.id === c.id && est.concluida) || (est.concluidas || []).includes(c.id))),
        emAndamento: !!(est && est.id === c.id && !est.concluida),
      })),
    };
  });
}

// O placar sobre o qual as conquistas olham.
export function placarDaPartida(jogo, dados) {
  const e = jogo.estatisticas || {};
  const companions = membrosDaPartida(jogo, dados).filter((m) => !m.ehContractor);
  const lacos = Object.values(jogo.lacos || {});
  const rels = companions.map((m) => (jogo.membros[m.chave] || {}).relacao || {});
  const reps = Object.values(jogo.reputacao || {}).flatMap((r) => Object.values(r));
  const campanhas = Object.values(jogo.campanhas || {}).reduce((s, c) => s + new Set((c.concluidas || []).concat(c.concluida ? [c.id] : [])).size, 0);
  return {
    dias: jogo.dia || 1,
    lutas: e.lutas || 0,
    vitorias: e.vitorias || 0,
    capturas: e.capturas || 0,
    situacoes: e.situacoes || 0,
    mundos: mundosDaPartida(jogo.build).length,
    lugares: Object.values(jogo.lugaresVistos || {}).reduce((s, l) => s + l.length, 0),
    sequito: companions.length,
    conhecidos: Object.keys(jogo.relacoes || {}).length,
    campanhas,
    maiorLaco: lacos.reduce((m, l) => Math.max(m, l.amizade || 0), 0),
    maiorLealdade: rels.reduce((m, r) => Math.max(m, r.lealdade || 0), 0),
    maiorAmizade: rels.reduce((m, r) => Math.max(m, r.amizade || 0), 0),
    maiorReputacao: reps.reduce((m, r) => Math.max(m, r), 0),
    contatosPvp: ((jogo.pvp || {}).conhecidos || []).length,
  };
}

export const CHAVES_DO_PLACAR = ['dias', 'lutas', 'vitorias', 'capturas', 'situacoes', 'mundos', 'lugares', 'sequito', 'conhecidos', 'campanhas', 'maiorLaco', 'maiorLealdade', 'maiorAmizade', 'maiorReputacao', 'contatosPvp'];

function listaDeConquistas(dados) {
  return (dados.jogo && dados.jogo.conquistas && dados.jogo.conquistas.conquistas) || [];
}

// Confere as conquistas novas; guarda o dia em jogo.conquistas e devolve as mensagens.
export function conferirConquistas(jogo, dados) {
  const feitas = (jogo.conquistas = jogo.conquistas || {});
  const lista = listaDeConquistas(dados).filter((c) => feitas[c.id] == null);
  if (!lista.length) return [];
  const placar = placarDaPartida(jogo, dados);
  const msgs = [];
  for (const c of lista) {
    if (!dentroDosLimites(placar, c.placar)) continue;
    feitas[c.id] = jogo.dia;
    msgs.push('Conquista: ' + c.nome + '.');
  }
  return msgs;
}

export function resumoDasConquistas(jogo, dados) {
  const feitas = jogo.conquistas || {};
  return listaDeConquistas(dados).map((c) => ({ id: c.id, nome: c.nome, descricao: c.descricao, dia: feitas[c.id] != null ? feitas[c.id] : null }));
}

