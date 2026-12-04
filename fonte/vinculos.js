// As Bindings em jogo: cada árvore captura do seu jeito e tem recursos próprios. Puro: sem DOM.
// Regras em bindings/*.md da referência; como o RPG as aplica, em docs/design.md#bindings.
//   selo   (Seal of Approval, Mystic Tattoo): o pincel marca o alvo na luta; a captura se
//          completa 72 horas depois. Mystic Tattoo dá tatuagens aos membros.
//   manto  (Shroud of Power): captura na hora; quem é preso pelo Shroud sobe de tier.
//   joia   (Tempest Jewelry): uma joia por dia, em estoque; a joia fecha na luta e a captura se
//          completa em 3 dias (alvo vencido) ou 7.
//   chantagem (Tormentor's Toolbox): vigiar junta registros; chantagear com eles dá Compliance;
//          5 Compliances capturam.
//   ritual (Tantric Arts): preparar o ritual junta Ressonância; a Arte da amarração captura quem
//          tem ligação (já encontrado).
import { resultadoDaBuild, chaveDaPessoa, mundoEhDaObra, localAtual } from './leitura.js';
import { efeitosDaBuild, estadoDoMembro, membrosDaPartida } from './grupo.js';
import { estaNaBuild } from './escrita.js';
import { passouNaChance } from './sorte.js';
import {
  PERIODOS, tierComoNumero, chanceDoTeste, PERIODOS_DO_SELO, DIAS_DA_JOIA, DIAS_DA_JOIA_VENCIDA, COMPLIANCES_PARA_CAPTURA,
  custoDaAmarracao, TIER_DO_REBAIXADO,
} from './regras.js';

// Tier em jogo (Shroud e Demoted): ver tierNoSequito em grupo.js.

function periodoAgora(jogo) {
  return (jogo.dia - 1) * PERIODOS.length + (jogo.periodo || 0);
}

// Estado das bindings na partida (formato 5).
export function estadoDosVinculos(jogo) {
  if (!jogo.vinculos) jogo.vinculos = {};
  const v = jogo.vinculos;
  if (!Array.isArray(v.emAndamento)) v.emAndamento = []; // capturas que levam tempo
  if (v.joias == null) v.joias = null; // estoque da Tempest Jewelry (null: ainda não começou)
  if (!v.ressonancia) v.ressonancia = 0;
  if (!v.registros) v.registros = {}; // chave -> registros ativos de Blackmail
  if (!v.compliances) v.compliances = {}; // chave -> Compliances que a pessoa já cedeu
  return v;
}

// Os recursos que a build dá: { tatuagem: { vagas, percentual }, joias: { porDia, estoque },
// ressonancia: { porPreparo, maximo }, chantagem: { porVigia, bonus } } (só o que houver).
export function recursosDeVinculo(jogo, dados) {
  const out = {};
  for (const { efeito: ef, quantidade } of efeitosDaBuild(jogo, dados)) {
    if (ef.tipo === 'tatuagem') {
      out.tatuagem = out.tatuagem || { vagas: 0, percentual: 0 };
      out.tatuagem.vagas += (ef.vagas || 1) * Math.max(1, quantidade);
      out.tatuagem.percentual = Math.max(out.tatuagem.percentual, ef.percentual || 0);
    } else if (ef.tipo === 'joias') {
      out.joias = out.joias || { porDia: 0, estoque: 0 };
      out.joias.porDia += (ef.porDia || 0) * Math.max(1, quantidade);
      out.joias.estoque += (ef.estoque || 0) * Math.max(1, quantidade);
    } else if (ef.tipo === 'ressonancia') {
      out.ressonancia = out.ressonancia || { porPreparo: 0, maximo: 0 };
      out.ressonancia.porPreparo += ef.porPreparo || 0;
      out.ressonancia.maximo = Math.max(out.ressonancia.maximo, ef.maximo || 0);
    } else if (ef.tipo === 'chantagem') {
      out.chantagem = out.chantagem || { porVigia: 0, bonus: 0 };
      out.chantagem.porVigia += ef.porVigia || 0;
      out.chantagem.bonus += ef.bonus || 0;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Capturas que levam tempo (selo, joia)

export function emAndamento(jogo) {
  return estadoDosVinculos(jogo).emAndamento;
}

export function capturaEmAndamento(jogo, nome, obra) {
  const k = chaveDaPessoa(nome, obra);
  return emAndamento(jogo).some((x) => x.chave === k);
}

// O meio de captura vale nesta luta? A joia precisa de estoque.
export function meiosDisponiveis(jogo, dados, meios) {
  const v = estadoDosVinculos(jogo);
  return meios.filter((m) => m.metodo !== 'joia' || (v.joias == null ? 1 : v.joias) > 0);
}

// Começa a captura do alvo cedido na luta. Devolve { imediata, mensagem }.
export function comecarCaptura(jogo, dados, pessoa, meio, { vencida = true } = {}) {
  const metodo = (meio && meio.metodo) || 'imediato';
  const v = estadoDosVinculos(jogo);
  if (metodo === 'selo' || metodo === 'joia') {
    let periodos = PERIODOS_DO_SELO;
    if (metodo === 'joia') {
      if (v.joias == null) v.joias = estoqueMaximo(jogo, dados);
      v.joias = Math.max(0, v.joias - 1);
      periodos = (vencida ? DIAS_DA_JOIA_VENCIDA : DIAS_DA_JOIA) * PERIODOS.length;
    }
    const fim = periodoAgora(jogo) + periodos;
    v.emAndamento.push({ chave: chaveDaPessoa(pessoa.nome, pessoa.obra), nome: pessoa.nome, obra: pessoa.obra, tier: pessoa.tier, metodo, fim, dia: Math.floor(fim / PERIODOS.length) + 1, ...(pessoa.figurante ? { figurante: true } : {}) });
    const quando = 'no dia ' + (Math.floor(fim / PERIODOS.length) + 1);
    return {
      imediata: false,
      mensagem: metodo === 'selo'
        ? 'O selo se forma na pele de ' + pessoa.nome + '. A captura se completa em 72 horas, ' + quando + '.'
        : 'A joia se fecha em ' + pessoa.nome + ' e o fecho some. A captura se completa ' + quando + '.',
    };
  }
  return { imediata: true, metodo };
}

// A cada período: capturas que se completaram. Devolve [{ pessoa, metodo }].
export function capturasCompletas(jogo) {
  const v = estadoDosVinculos(jogo);
  const agora = periodoAgora(jogo);
  const prontas = v.emAndamento.filter((x) => x.fim <= agora);
  v.emAndamento = v.emAndamento.filter((x) => x.fim > agora);
  return prontas;
}

// ---------------------------------------------------------------------------
// Tempest Jewelry: uma joia por dia, até o estoque (mais uma por companion que já usa joia).

function estoqueMaximo(jogo, dados) {
  const r = recursosDeVinculo(jogo, dados).joias;
  if (!r) return 0;
  const usando = membrosDaPartida(jogo, dados).filter((m) => !m.ehContractor).length;
  return r.estoque + usando;
}

export function joiasDoDia(jogo, dados) {
  const r = recursosDeVinculo(jogo, dados).joias;
  if (!r) return [];
  const v = estadoDosVinculos(jogo);
  const max = estoqueMaximo(jogo, dados);
  if (v.joias == null) v.joias = max;
  else v.joias = Math.min(max, v.joias + r.porDia);
  return [];
}

// ---------------------------------------------------------------------------
// Mystic Tattoo: cada membro recebe até `vagas` tatuagens, cada uma soma o percentual a um atributo.

export function tatuagensDe(jogo, chave) {
  return (jogo.membros[chave] && jogo.membros[chave].tatuagens) || [];
}

export function tatuar(jogo, dados, chave, atributo) {
  const r = recursosDeVinculo(jogo, dados).tatuagem;
  if (!r) return { ok: false, motivo: 'Tatuagens pedem Mystic Tattoo.' };
  if (!['pvMax', 'ataque', 'defesa', 'velocidade', 'vontade'].includes(atributo)) return { ok: false, motivo: 'Atributo desconhecido.' };
  if (!membrosDaPartida(jogo, dados).some((m) => m.chave === chave)) return { ok: false, motivo: 'Essa pessoa não está no séquito.' };
  const est = estadoDoMembro(jogo, chave);
  est.tatuagens = est.tatuagens || [];
  if (est.tatuagens.length >= r.vagas) return { ok: false, motivo: 'Não há espaço para outra tatuagem.' };
  est.tatuagens.push(atributo);
  return { ok: true, percentual: r.percentual };
}

// ---------------------------------------------------------------------------
// Tormentor's Toolbox: vigiar e chantagear quem o grupo conhece, no mundo onde a pessoa vive.

function conhecidoAqui(jogo, dados, chave) {
  const x = jogo.relacoes[chave];
  if (!x || x.capturada || estaNaBuild(jogo, x.nome, x.obra)) return null;
  if (!mundoEhDaObra(dados, localAtual(jogo.build).mundo, x.obra)) return null;
  return x;
}

export function vigiar(jogo, dados, chave) {
  const r = recursosDeVinculo(jogo, dados).chantagem;
  if (!r) return { ok: false, motivo: 'Vigiar pede o Tormentor’s Toolbox.' };
  const x = conhecidoAqui(jogo, dados, chave);
  if (!x) return { ok: false, motivo: 'Só se vigia quem o grupo conhece e vive neste mundo.' };
  const v = estadoDosVinculos(jogo);
  const contractor = membrosDaPartida(jogo, dados).find((m) => m.ehContractor);
  const valor = 3 + ((contractor && contractor.bonusTeste.furtivo) || 0);
  const chance = chanceDoTeste(valor, tierComoNumero(x.tier));
  const ok = passouNaChance(jogo.sorte, chance);
  if (ok) v.registros[chave] = (v.registros[chave] || 0) + r.porVigia;
  return { ok: true, sucesso: ok, chance, registros: v.registros[chave] || 0, nome: x.nome };
}

export function chantagear(jogo, dados, chave) {
  const r = recursosDeVinculo(jogo, dados).chantagem;
  if (!r) return { ok: false, motivo: 'Chantagear pede o Tormentor’s Toolbox.' };
  const x = conhecidoAqui(jogo, dados, chave);
  if (!x) return { ok: false, motivo: 'Só se chantageia quem o grupo conhece e vive neste mundo.' };
  const v = estadoDosVinculos(jogo);
  const registros = v.registros[chave] || 0;
  const contractor = membrosDaPartida(jogo, dados).find((m) => m.ehContractor);
  const valor = 3 + ((contractor && contractor.bonusTeste.social) || 0) + registros + r.bonus;
  const chance = chanceDoTeste(valor, tierComoNumero(x.tier));
  const cedeu = passouNaChance(jogo.sorte, chance);
  if (!cedeu) return { ok: true, cedeu: false, chance, nome: x.nome, compliances: v.compliances[chave] || 0 };
  v.registros[chave] = 0; // os registros mostrados ficam gastos
  v.compliances[chave] = (v.compliances[chave] || 0) + 1;
  const capturou = v.compliances[chave] >= COMPLIANCES_PARA_CAPTURA;
  if (capturou) {
    delete v.compliances[chave];
    delete v.registros[chave];
  }
  return { ok: true, cedeu: true, chance, nome: x.nome, compliances: capturou ? COMPLIANCES_PARA_CAPTURA : v.compliances[chave], capturou, pessoa: capturou ? { nome: x.nome, obra: x.obra, tier: x.tier } : null };
}

// ---------------------------------------------------------------------------
// Tantric Arts: preparar o ritual junta Ressonância; a amarração gasta conforme a estrela do alvo.

export function prepararRitual(jogo, dados) {
  const r = recursosDeVinculo(jogo, dados).ressonancia;
  if (!r) return { ok: false, motivo: 'Rituais pedem Tantric Arts.' };
  const v = estadoDosVinculos(jogo);
  const antes = v.ressonancia;
  v.ressonancia = Math.min(r.maximo, v.ressonancia + r.porPreparo);
  return { ok: true, ganho: v.ressonancia - antes, ressonancia: v.ressonancia, maximo: r.maximo };
}

export function amarrar(jogo, dados, chave) {
  if (!recursosDeVinculo(jogo, dados).ressonancia) return { ok: false, motivo: 'A amarração pede Tantric Arts.' };
  const x = conhecidoAqui(jogo, dados, chave);
  if (!x) return { ok: false, motivo: 'A Arte precisa de ligação: alguém que o grupo conhece e que vive neste mundo.' };
  const v = estadoDosVinculos(jogo);
  const custo = custoDaAmarracao(x.tier);
  if (v.ressonancia < custo) return { ok: false, motivo: 'Faltam ' + (custo - v.ressonancia) + ' de Ressonância (a amarração custa ' + custo + ').' };
  v.ressonancia -= custo;
  return { ok: true, custo, pessoa: { nome: x.nome, obra: x.obra, tier: x.tier } };
}

// Marca na partida como a pessoa foi presa (para o Shroud e o Demoted).
export function marcarCaptura(jogo, dados, pessoa, metodo) {
  const chave = chaveDaPessoa(pessoa.nome, pessoa.obra);
  const est = estadoDoMembro(jogo, chave);
  if (metodo) est.vinculo = metodo;
  const r = resultadoDaBuild(jogo, dados);
  if ((r.posse || {})['intensity/demoted'] > 0 && tierComoNumero(pessoa.tier) > TIER_DO_REBAIXADO) est.rebaixada = true;
  return est;
}

// Para a tela.
export function resumoDosVinculos(jogo, dados) {
  const v = estadoDosVinculos(jogo);
  const r = recursosDeVinculo(jogo, dados);
  return {
    recursos: r,
    emAndamento: v.emAndamento.slice(),
    joias: r.joias ? (v.joias == null ? estoqueMaximo(jogo, dados) : v.joias) : null,
    joiasMax: r.joias ? estoqueMaximo(jogo, dados) : null,
    ressonancia: r.ressonancia ? v.ressonancia : null,
    registros: { ...v.registros },
    compliances: { ...v.compliances },
  };
}

