// Combate por turnos, puro (sem DOM). Todo o estado fica num objeto simples, que a partida
// grava; a sorte é a da partida. Regras em docs/design.md#combate.
//
//   const c = novoCombate({ grupo, inimigos, defesas, meiosDeCaptura, podeFugir }, dados, sorte);
//   avancar(c, dados, sorte);              // inimigos agem até a vez de alguém do grupo
//   acoesDoAtor(c, atorAtual(c), dados)    // o que a pessoa pode escolher
//   agir(c, { acao, alvo }, dados, sorte); // resolve e avança de novo
//   c.fim → null | 'vitoria' | 'derrota' | 'fuga'
import { multiplicadorElemental } from './elementos.js';
import { sortear, sortearDaLista, passouNaChance } from './sorte.js';
import { chanceDeCaptura } from './regras.js';

// Estados que um combatente pode ter. `turnos` conta as vezes do próprio combatente.
// Nomes e frases sem gênero: o banco de personagens não diz se é ele ou ela.
export const ESTADOS_DE_COMBATE = {
  veneno: { nome: 'Veneno', ruim: true, frase: 'fica sob efeito de veneno' },
  atordoado: { nome: 'Atordoamento', ruim: true, frase: 'fica sem reação' },
  enfraquecido: { nome: 'Fraqueza', ruim: true, frase: 'perde força' },
  vulneravel: { nome: 'Guarda baixa', ruim: true, frase: 'baixa a guarda' },
  azar: { nome: 'Má sorte', ruim: true, frase: 'fica sob má sorte' },
  confuso: { nome: 'Confusão', ruim: true, frase: 'perde o rumo' },
  esquiva: { nome: 'Esquiva', ruim: false, frase: 'entra em postura de esquiva' },
  concentrado: { nome: 'Concentração', ruim: false, frase: 'entra em concentração' },
};

const ACOES_BASICAS = {
  atacar: { nome: 'Atacar', alvo: 'inimigo', descricao: 'Ataque normal.' },
  defender: { nome: 'Defender', alvo: 'proprio', descricao: 'Metade do dano até a próxima vez.' },
  capturar: { nome: 'Capturar', alvo: 'inimigo', descricao: 'Tenta capturar um alvo nomeado ou um figurante (gente comum, que vale pouco). Quanto mais ferido, mais fácil.' },
  fugir: { nome: 'Fugir', alvo: 'nenhum', descricao: 'O grupo tenta escapar.' },
  conjunto: { nome: 'Ataque conjunto', alvo: 'inimigo', descricao: 'Ataca junto com quem tem laço forte, uma vez por luta para cada dupla.' },
};
// Ataque conjunto (equipe.js): cada uma bate com este multiplicador, sem errar.
const MULT_DO_ATAQUE_CONJUNTO = 1.25;

function acoesDosDados(dados) {
  return (dados.jogo && dados.jogo.acoes && dados.jogo.acoes.acoes) || {};
}

export function definicaoDaAcao(id, dados) {
  return ACOES_BASICAS[id] || acoesDosDados(dados)[id] || null;
}

// Combatente a partir de um membro do séquito (grupo.js) ou de um inimigo já resolvido.
export function combatente(base, lado, indice) {
  const a = base.atributos;
  return {
    id: (lado === 'grupo' ? 'g' : 'i') + indice,
    lado,
    nome: base.nome,
    obra: base.obra || '',
    tier: base.tierNum || base.tier || 1,
    tags: base.tags || [],
    chave: base.chave || null,
    ehContractor: !!base.ehContractor,
    capturavel: lado === 'inimigos' && !!base.capturavel,
    figurante: !!base.figurante,
    elementos: base.elementos || [],
    ref: base.ref || null,
    pvMax: a.pvMax,
    pv: base.pv == null ? a.pvMax : Math.max(0, Math.min(a.pvMax, base.pv)),
    ataque: a.ataque,
    defesa: a.defesa,
    velocidade: a.velocidade,
    vontade: a.vontade,
    acoes: (base.acoes || []).slice(),
    recargas: {},
    estados: {},
    regeneracao: base.regeneracao || 0,
    recargaMenos: base.recarga || 0,
    defendendo: false,
    fora: false,
    capturado: false,
  };
}

export function novoCombate({ grupo, inimigos, defesas = {}, meiosDeCaptura = [], podeFugir = true, bonusFuga = 0 }) {
  const comb = grupo.map((m, i) => combatente(m, 'grupo', i)).concat(inimigos.map((m, i) => combatente(m, 'inimigos', i)));
  // Quem já entra sem vida não luta (não acontece com o grupo: a base cura para 1 PV).
  for (const c of comb) if (c.pv <= 0) c.fora = true;
  const contractor = comb.find((c) => c.ehContractor);
  return {
    combatentes: comb,
    rodada: 0,
    fila: [],
    vez: 0,
    log: [],
    fim: null,
    podeFugir,
    bonusFuga,
    automatico: false,
    defesas,
    meiosDeCaptura,
    tierContractor: contractor ? contractor.tier : 1,
    capturados: [],
    derrotados: [],
    parceiros: {}, // id -> ids de quem pode atacar junto (equipe.js)
    conjuntosUsados: [], // "idA|idB"
  };
}

// Parceira viva que ainda não atacou junto com o ator nesta luta.
function parceiraDoConjunto(c, ator) {
  for (const id of (c.parceiros || {})[ator.id] || []) {
    const p = porId(c, id);
    const k = ator.id < id ? ator.id + '|' + id : id + '|' + ator.id;
    if (p && !p.fora && !p.capturado && !(c.conjuntosUsados || []).includes(k)) return { p, k };
  }
  return null;
}

function vivos(c, lado) {
  return c.combatentes.filter((x) => x.lado === lado && !x.fora && !x.capturado);
}

function porId(c, id) {
  return c.combatentes.find((x) => x.id === id);
}

function registrar(c, texto) {
  c.log.push(texto);
  if (c.log.length > 200) c.log.splice(0, c.log.length - 200);
}

function conferirFim(c) {
  if (c.fim) return c.fim;
  if (!vivos(c, 'inimigos').length) c.fim = 'vitoria';
  else if (!vivos(c, 'grupo').length) c.fim = 'derrota';
  return c.fim;
}

function novaRodada(c) {
  c.rodada++;
  c.fila = c.combatentes
    .filter((x) => !x.fora && !x.capturado)
    .sort((a, b) => b.velocidade - a.velocidade || (a.lado === 'grupo' ? -1 : 1))
    .map((x) => x.id);
  c.vez = 0;
}

export function atorAtual(c) {
  if (c.fim) return null;
  return porId(c, c.fila[c.vez]) || null;
}

// ---------------------------------------------------------------------------
// Defesas e tags

// Nível de proteção do alvo contra um efeito com a tag: 0, 1 (resistência) ou 2 (imunidade).
function protecao(c, alvo, tag) {
  if (!tag) return 0;
  let n = 0;
  if (alvo.lado === 'grupo') n = c.defesas[tag] || 0;
  if ((alvo.tags || []).includes(tag)) n = Math.max(n, 1);
  return n;
}

function aplicarEstado(c, alvo, estado, tag, sorte) {
  const nivel = protecao(c, alvo, tag);
  if (nivel >= 2) {
    registrar(c, alvo.nome + ' tem imunidade (' + ESTADOS_DE_COMBATE[estado.id].nome.toLowerCase() + ').');
    return;
  }
  let turnos = estado.turnos || 1;
  if (nivel === 1) turnos = Math.floor(turnos / 2);
  if (turnos <= 0) {
    registrar(c, alvo.nome + ' resiste.');
    return;
  }
  alvo.estados[estado.id] = Math.max(alvo.estados[estado.id] || 0, turnos);
  registrar(c, alvo.nome + ' ' + ESTADOS_DE_COMBATE[estado.id].frase + '.');
}

// ---------------------------------------------------------------------------
// Dano

function ataqueEfetivo(x) {
  return x.ataque * (x.estados.enfraquecido ? 0.7 : 1);
}

function defesaEfetiva(x) {
  return x.defesa * (x.estados.vulneravel ? 0.7 : 1);
}

export function danoBase(atacante, alvo) {
  const a = ataqueEfetivo(atacante);
  const d = defesaEfetiva(alvo);
  return (a * a) / (a + d);
}

function chanceDeAcerto(atacante, alvo) {
  let p = 0.95;
  if (atacante.estados.azar) p -= 0.3;
  if (alvo.estados.esquiva) p -= 0.3;
  if (atacante.estados.concentrado) p = 1;
  return p;
}

function causarDano(c, atacante, alvo, mult, sorte, { semErro = false } = {}) {
  if (!semErro && !passouNaChance(sorte, chanceDeAcerto(atacante, alvo))) {
    registrar(c, atacante.nome + ' erra ' + alvo.nome + '.');
    return 0;
  }
  let dano = danoBase(atacante, alvo) * mult * (0.85 + 0.3 * sortear(sorte));
  if (atacante.estados.concentrado) {
    dano *= 1.5;
    delete atacante.estados.concentrado;
  }
  if (alvo.defendendo) dano /= 2;
  dano = Math.max(1, Math.round(dano));
  alvo.pv = Math.max(0, alvo.pv - dano);
  registrar(c, atacante.nome + ' acerta ' + alvo.nome + ': ' + dano + ' de dano.');
  if (alvo.pv <= 0) derrubar(c, alvo);
  return dano;
}

function derrubar(c, alvo) {
  if (alvo.fora) return;
  alvo.fora = true;
  alvo.pv = 0;
  alvo.estados = {};
  registrar(c, alvo.nome + (alvo.lado === 'grupo' ? ' cai inconsciente.' : ' está fora da luta.'));
  if (alvo.lado === 'inimigos') c.derrotados.push({ nome: alvo.nome, tier: alvo.tier, ref: alvo.ref });
}

// ---------------------------------------------------------------------------
// Ações

export function chanceDeCapturaDe(c, alvo) {
  if (!c.meiosDeCaptura.length || !alvo.capturavel) return 0;
  const bonus = Math.max(...c.meiosDeCaptura.map((m) => m.bonus || 0));
  return chanceDeCaptura({
    bonusDoMeio: bonus,
    pvAtual: alvo.pv,
    pvMax: alvo.pvMax,
    tierAlvo: alvo.tier,
    tierContractor: c.tierContractor,
    vontadeAlvo: alvo.vontade,
  });
}

function chanceDeFuga(c) {
  const g = Math.max(...vivos(c, 'grupo').map((x) => x.velocidade));
  const i = Math.max(...vivos(c, 'inimigos').map((x) => x.velocidade));
  return Math.min(0.95, Math.max(0.1, 0.5 + 0.03 * (g - i) + (c.bonusFuga || 0) / 100));
}

// Ações que o ator pode escolher agora: [{ id, nome, alvo, descricao, pronta, recarga, chance }].
export function acoesDoAtor(c, ator, dados) {
  if (!ator) return [];
  const out = [];
  const add = (id, extra = {}) => {
    const d = definicaoDaAcao(id, dados);
    if (!d) return;
    out.push({ id, nome: d.nome, alvo: d.alvo, descricao: d.descricao || '', pronta: true, ...extra });
  };
  add('atacar');
  for (const id of ator.acoes) {
    const resta = ator.recargas[id] || 0;
    add(id, { pronta: resta <= 0, recarga: resta });
  }
  if (ator.lado === 'grupo') {
    const par = parceiraDoConjunto(c, ator);
    if (par) add('conjunto', { parceira: par.p.nome, descricao: 'Com ' + par.p.nome + ', uma vez nesta luta.' });
  }
  add('defender');
  if (ator.lado === 'grupo' && ator.ehContractor && c.meiosDeCaptura.length && vivos(c, 'inimigos').some((x) => x.capturavel)) {
    add('capturar', { meio: c.meiosDeCaptura.map((m) => m.nome).join(', ') });
  }
  if (ator.lado === 'grupo' && c.podeFugir) add('fugir', { chance: chanceDeFuga(c) });
  return out;
}

function usarHabilidade(c, ator, id, alvo, dados, sorte) {
  const d = definicaoDaAcao(id, dados);
  // recarga N: a ação fica indisponível nas N vezes seguintes do ator (o +1 é porque a conta
  // desconta no começo de cada vez).
  const recarga = Math.max(0, (d.recarga || 0) - (ator.recargaMenos || 0));
  ator.recargas[id] = recarga + 1;
  registrar(c, ator.nome + ' usa ' + d.nome + '.');
  const outroLado = ator.lado === 'grupo' ? 'inimigos' : 'grupo';
  let alvos;
  if (d.alvo === 'inimigos') alvos = vivos(c, outroLado);
  else if (d.alvo === 'aliados') alvos = vivos(c, ator.lado);
  else if (d.alvo === 'proprio') alvos = [ator];
  else if (d.alvo === 'aliado') alvos = [alvo && alvo.lado === ator.lado ? alvo : ator];
  else alvos = [alvo && !alvo.fora ? alvo : sortearDaLista(sorte, vivos(c, outroLado))];
  for (const a of alvos) {
    if (!a || a.fora || a.capturado) continue;
    const hostil = a.lado !== ator.lado;
    let dano = 0;
    if (d.dano) {
      const nivel = hostil ? protecao(c, a, d.tag) : 0;
      // Golpe elemental (elementos.js): contra o elemento oposto, +50%; contra o mesmo, metade.
      const el = d.elemental && hostil ? multiplicadorElemental(dados, ator.elementos, a.elementos) : 1;
      if (el > 1) registrar(c, 'O elemento oposto pega ' + a.nome + ' em cheio.');
      else if (el < 1) registrar(c, a.nome + ' é do mesmo elemento e aguenta melhor.');
      dano = causarDano(c, ator, a, d.dano * (nivel >= 2 ? 0.5 : 1) * el, sorte, { semErro: d.alvo === 'inimigos' });
    }
    if (a.fora) continue;
    if (d.dreno && dano > 0) {
      const nivel = protecao(c, a, d.tag);
      const cura = Math.round(dano * d.dreno * (nivel >= 2 ? 0 : nivel === 1 ? 0.5 : 1));
      if (cura > 0) {
        ator.pv = Math.min(ator.pvMax, ator.pv + cura);
        registrar(c, ator.nome + ' recupera ' + cura + ' PV.');
      }
    }
    if (d.fatal && hostil && a.pv / a.pvMax < 0.5) {
      const nivel = protecao(c, a, d.tag);
      const p = nivel >= 2 ? 0 : d.fatal * (nivel === 1 ? 0.5 : 1);
      if (p > 0 && passouNaChance(sorte, p)) {
        registrar(c, 'O golpe é fatal.');
        derrubar(c, a);
        continue;
      }
    }
    if (d.estado) {
      if (hostil) aplicarEstado(c, a, d.estado, d.tag, sorte);
      else {
        a.estados[d.estado.id] = Math.max(a.estados[d.estado.id] || 0, d.estado.turnos || 1);
        registrar(c, a.nome + ' ' + ESTADOS_DE_COMBATE[d.estado.id].frase + '.');
      }
    }
    if (d.cura && !hostil) {
      const cura = Math.round(a.pvMax * d.cura);
      a.pv = Math.min(a.pvMax, a.pv + cura);
      registrar(c, a.nome + ' recupera ' + cura + ' PV.');
    }
    if (d.limpar && !hostil) {
      for (const k of Object.keys(a.estados)) if (ESTADOS_DE_COMBATE[k] && ESTADOS_DE_COMBATE[k].ruim) delete a.estados[k];
    }
  }
}

function resolver(c, ator, escolha, dados, sorte) {
  const { acao } = escolha;
  let alvo = escolha.alvo ? porId(c, escolha.alvo) : null;
  const outroLado = ator.lado === 'grupo' ? 'inimigos' : 'grupo';
  if (acao === 'defender') {
    ator.defendendo = true;
    registrar(c, ator.nome + ' se defende.');
    return;
  }
  if (acao === 'fugir') {
    if (!c.podeFugir) return;
    if (passouNaChance(sorte, chanceDeFuga(c))) {
      registrar(c, 'O grupo foge.');
      c.fim = 'fuga';
    } else registrar(c, 'A fuga falha.');
    return;
  }
  if (acao === 'capturar') {
    if (!alvo || alvo.lado !== 'inimigos' || alvo.fora || alvo.capturado || !alvo.capturavel) return;
    const p = chanceDeCapturaDe(c, alvo);
    if (passouNaChance(sorte, p)) {
      alvo.capturado = true;
      alvo.estados = {};
      c.capturados.push({ nome: alvo.nome, obra: alvo.obra, tier: alvo.tier, ref: alvo.ref, figurante: alvo.figurante });
      registrar(c, ator.nome + ' captura ' + alvo.nome + '!');
    } else {
      registrar(c, ator.nome + ' tenta capturar ' + alvo.nome + ', mas não consegue (' + Math.round(p * 100) + '%).');
    }
    return;
  }
  if (!alvo || alvo.fora || alvo.capturado) alvo = null;
  if (acao === 'conjunto') {
    const par = ator.lado === 'grupo' ? parceiraDoConjunto(c, ator) : null;
    if (!alvo || alvo.lado === ator.lado) alvo = sortearDaLista(sorte, vivos(c, outroLado));
    if (!alvo) return;
    if (!par) {
      causarDano(c, ator, alvo, 1, sorte);
      return;
    }
    (c.conjuntosUsados = c.conjuntosUsados || []).push(par.k);
    registrar(c, ator.nome + ' e ' + par.p.nome + ' atacam em dupla.');
    causarDano(c, ator, alvo, MULT_DO_ATAQUE_CONJUNTO, sorte, { semErro: true });
    if (!alvo.fora) causarDano(c, par.p, alvo, MULT_DO_ATAQUE_CONJUNTO, sorte, { semErro: true });
    return;
  }
  if (acao === 'atacar') {
    if (!alvo || alvo.lado === ator.lado) alvo = sortearDaLista(sorte, vivos(c, outroLado));
    if (alvo) causarDano(c, ator, alvo, 1, sorte);
    return;
  }
  if (ator.acoes.includes(acao) && !(ator.recargas[acao] > 0)) usarHabilidade(c, ator, acao, alvo, dados, sorte);
  else if (alvo || vivos(c, outroLado).length) causarDano(c, ator, alvo || sortearDaLista(sorte, vivos(c, outroLado)), 1, sorte);
}

// Começo da vez: recargas, estados que passam e o que impede de agir.
// Devolve false se o ator perde a vez.
function comecarVez(c, ator, sorte) {
  ator.defendendo = false;
  for (const k of Object.keys(ator.recargas)) if (ator.recargas[k] > 0) ator.recargas[k]--;
  if (ator.regeneracao > 0 && ator.pv < ator.pvMax) {
    ator.pv = Math.min(ator.pvMax, ator.pv + Math.max(1, Math.round((ator.pvMax * ator.regeneracao) / 100)));
  }
  if (ator.estados.veneno) {
    const d = Math.max(1, Math.round(ator.pvMax * 0.08));
    ator.pv = Math.max(0, ator.pv - d);
    registrar(c, ator.nome + ' sofre ' + d + ' do veneno.');
    if (ator.pv <= 0) {
      derrubar(c, ator);
      return false;
    }
  }
  let perde = false;
  if (ator.estados.atordoado) {
    registrar(c, ator.nome + ' segue sem reação e perde a vez.');
    perde = true;
  }
  for (const k of Object.keys(ator.estados)) {
    ator.estados[k]--;
    if (ator.estados[k] <= 0) delete ator.estados[k];
  }
  return !perde;
}

// IA simples: habilidade pronta (às vezes), senão ataque no alvo mais ferido ou ao acaso.
export function escolhaAutomatica(c, ator, dados, sorte) {
  const outroLado = ator.lado === 'grupo' ? 'inimigos' : 'grupo';
  const alvos = vivos(c, outroLado);
  if (!alvos.length) return { acao: 'defender' };
  // Com parceira para o ataque conjunto, usa no alvo com mais vida (vale mais lá).
  if (ator.lado === 'grupo' && parceiraDoConjunto(c, ator)) {
    return { acao: 'conjunto', alvo: alvos.slice().sort((a, b) => b.pv - a.pv)[0].id };
  }
  const prontas = ator.acoes.filter((id) => !(ator.recargas[id] > 0) && definicaoDaAcao(id, dados));
  if (prontas.length && passouNaChance(sorte, ator.lado === 'grupo' ? 0.6 : 0.5)) {
    const id = sortearDaLista(sorte, prontas);
    const d = definicaoDaAcao(id, dados);
    if (d.alvo === 'aliado') {
      const ferido = vivos(c, ator.lado).sort((a, b) => a.pv / a.pvMax - b.pv / b.pvMax)[0];
      return { acao: id, alvo: (ferido || ator).id };
    }
    if (d.alvo === 'aliados' || d.alvo === 'proprio') return { acao: id, alvo: ator.id };
    return { acao: id, alvo: sortearDaLista(sorte, alvos).id };
  }
  let alvo;
  if (ator.lado === 'grupo') alvo = alvos.slice().sort((a, b) => a.pv / a.pvMax - b.pv / b.pvMax)[0];
  else alvo = sortearDaLista(sorte, alvos);
  return { acao: 'atacar', alvo: alvo.id };
}

function confuso(c, ator, sorte) {
  const aliados = vivos(c, ator.lado).filter((x) => x.id !== ator.id);
  if (!aliados.length) return false;
  const alvo = sortearDaLista(sorte, aliados);
  registrar(c, ator.nome + ' perde o rumo e ataca ' + alvo.nome + '.');
  causarDano(c, ator, alvo, 1, sorte);
  return true;
}

// Passa a vez para o próximo e faz os turnos que não são da pessoa (inimigos e, no
// automático, o grupo). Para quando chega a vez de alguém do grupo ou a luta acaba.
export function avancar(c, dados, sorte, { limite = 500 } = {}) {
  let passos = 0;
  while (!conferirFim(c) && passos++ < limite) {
    if (c.vez >= c.fila.length) novaRodada(c);
    const ator = porId(c, c.fila[c.vez]);
    if (!ator || ator.fora || ator.capturado) {
      c.vez++;
      continue;
    }
    if (ator.pendente) {
      // Já começou a vez e espera a escolha da pessoa.
      return ator;
    }
    if (!comecarVez(c, ator, sorte)) {
      c.vez++;
      continue;
    }
    if (ator.estados.confuso && confuso(c, ator, sorte)) {
      c.vez++;
      continue;
    }
    if (ator.lado === 'grupo' && !c.automatico) {
      ator.pendente = true;
      return ator;
    }
    resolver(c, ator, escolhaAutomatica(c, ator, dados, sorte), dados, sorte);
    c.vez++;
  }
  if (passos >= limite && !c.fim) {
    // Luta que não acaba (dois lados que não se ferem): encerra como fuga.
    registrar(c, 'A luta se arrasta e os dois lados se afastam.');
    c.fim = 'fuga';
  }
  return null;
}

// A pessoa escolhe a ação do membro da vez.
export function agir(c, escolha, dados, sorte) {
  const ator = atorAtual(c);
  if (!ator || !ator.pendente) return avancar(c, dados, sorte);
  delete ator.pendente;
  resolver(c, ator, escolha, dados, sorte);
  c.vez++;
  return avancar(c, dados, sorte);
}

// Liga o automático e resolve até o fim.
export function lutarAutomatico(c, dados, sorte) {
  c.automatico = true;
  const ator = atorAtual(c);
  if (ator && ator.pendente) {
    delete ator.pendente;
    resolver(c, ator, escolhaAutomatica(c, ator, dados, sorte), dados, sorte);
    c.vez++;
  }
  return avancar(c, dados, sorte, { limite: 5000 });
}

// Experiência da vitória: soma dos tiers dos derrotados e capturados.
export function experienciaDoCombate(c) {
  let xp = 0;
  for (const d of c.derrotados) xp += 4 * d.tier;
  for (const d of c.capturados) xp += 6 * d.tier;
  return xp;
}

