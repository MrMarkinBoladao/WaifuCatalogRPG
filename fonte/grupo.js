// O séquito: quem são os membros, com que atributos, poderes e bônus, a partir da build.
// Os efeitos de cada opção vêm de dados/efeitos/opcoes.json; os poderes das tags, de
// dados/efeitos/tags.json (docs/design.md#como-as-opções-viram-mecânica).
import { nomeDoContractor, nomeDaBuild } from './nome.js';
import { estadoDoPotencial, membrosBifurcados, BONUS_DO_POTENCIAL } from './perks.js';
import { normalizarNome, recompensasDeMissoes } from '../vendor/builder/fonte/motor.js';
import { acharNoBanco, chaveDaPessoa, resultadoDaBuild, localAtual } from './leitura.js';
import { hashDoTexto } from './sorte.js';
import { versaoDoMembro } from './idades.js';
import {
  atributosDoTier, tierComoNumero, TIER_CONTRACTOR_PADRAO, VARIACAO_PESSOAL, BONUS_POR_NIVEL, MAX_ATIVOS,
  NIVEL_MAXIMO, experienciaParaSubir, CONTRATO_PADRAO, TIER_DO_REBAIXADO, ATRIBUTOS, TIER_DO_NERF,
} from './regras.js';

// Nome e tier do personagem de uma origem como "Mika Exemplo, tier 6".
export function personagemDaOrigem(origem) {
  if (!origem) return null;
  const esc = Array.isArray(origem.escolha) ? origem.escolha.join(', ') : String(origem.escolha || '');
  const m = /^(.*?),\s*tier\s*([0-9]+|[XYZ])\s*$/i.exec(esc.trim());
  if (!m) return esc.trim() ? { nome: esc.trim(), tier: null } : null;
  return { nome: m[1].trim(), tier: m[2].toUpperCase() };
}

// Pessoas do séquito na build, antes dos atributos: [{ chave, nome, obra, tier, papel, ehContractor, tags }].
export function pessoasDaBuild(build, dados) {
  const out = [];
  const tagsManuais = build.tagsPessoas || {};
  const aplicarManuais = (nome, tags) => {
    const t = tagsManuais[normalizarNome(nome)];
    if (!t) return tags;
    const s = new Set(tags);
    for (const x of t.mais || []) s.add(x);
    for (const x of t.menos || []) s.delete(x);
    return [...s];
  };

  // Contractor
  const origemId = build.origem && build.origem.id;
  const daOrigem = ['origens/possess', 'origens/substitute'].includes(origemId) ? personagemDaOrigem(build.origem) : null;
  let tier = TIER_CONTRACTOR_PADRAO;
  let tags = [];
  if (daOrigem && daOrigem.tier) tier = tierComoNumero(daOrigem.tier);
  else if (build.tierContractor) tier = tierComoNumero(build.tierContractor);
  let obraDoCorpo = '';
  if (daOrigem) {
    const b = acharNoBanco(dados, daOrigem.nome, build.mundo);
    if (b) {
      tags = b.tags;
      obraDoCorpo = b.obra;
    }
    // Substitute é sempre alguém do mundo de partida.
    if (origemId === 'origens/substitute' && !obraDoCorpo) obraDoCorpo = build.mundo;
  }
  const nomeContractor = nomeDaBuild(build, null);
  out.push({
    chave: 'contractor',
    nome: nomeContractor,
    obra: '',
    corpo: daOrigem ? daOrigem.nome : '',
    obraDoCorpo,
    tier,
    papel: 'contractor',
    ehContractor: true,
    tags: aplicarManuais(nomeContractor, aplicarManuais('contractor', tags)),
  });

  const companions = (build.companions || []).concat(recompensasDeMissoes(build).companions);
  const vistos = new Set();
  for (const c of companions) {
    if ((c.estado || 'no séquito') !== 'no séquito') continue;
    const chave = chaveDaPessoa(c.nome, c.obra);
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    const b = acharNoBanco(dados, c.nome, c.obra);
    out.push({
      chave,
      nome: c.nome,
      obra: c.obra || (b ? b.obra : ''),
      tier: c.tier == null || c.tier === '' ? (b ? b.tier : 1) : c.tier,
      papel: c.papel || 'companion',
      entrada: c.entrada || '',
      ehContractor: false,
      tags: aplicarManuais(c.nome, b ? b.tags : []),
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Efeitos das opções

function talentosCompartilhados(build, dados) {
  const nomes = new Set();
  for (const c of build.compras || []) {
    if (c.id !== 'outros-perks/talent-sharing') continue;
    const esc = Array.isArray(c.escolha) ? c.escolha : c.escolha ? [c.escolha] : [];
    for (const e of esc) nomes.add(normalizarNome(e));
  }
  const ids = new Set();
  const talents = (dados.categorias.talents && dados.categorias.talents.opcoes) || [];
  for (const t of talents) if (nomes.has(normalizarNome(t.nome)) || nomes.has(normalizarNome(t.id))) ids.add(t.id);
  return ids;
}

// Todos os efeitos de jogo das opções que a build tem: [{ opcao, nome, quantidade, efeito }].
//   Compra que ainda não chegou (Delivery Speed) não conta; cláusula recomprada (Intensity Buybacks)
//   deixa de valer; com dívida, a Company desliga Bindings, Lures e Other Controls
//   (servicos-e-missoes.md#dívida).
export const CATEGORIAS_DESLIGADAS_NA_DIVIDA = ['bindings', 'lures', 'outros-controles'];
export function efeitosDaBuild(jogo, dados) {
  const r = resultadoDaBuild(jogo, dados);
  const mapa = (dados.jogo && dados.jogo.efeitos && dados.jogo.efeitos.opcoes) || {};
  const compartilhados = talentosCompartilhados(jogo.build, dados);
  const porCategoria = (dados.jogo && dados.jogo.efeitos && dados.jogo.efeitos.categorias) || {};
  const recompradas = new Set((jogo.contrato && jogo.contrato.recompras) || []);
  const pendentes = {};
  for (const e of jogo.entregas || []) if (e.tipo === 'opcao') pendentes[e.id] = (pendentes[e.id] || 0) + 1;
  const divida = !!r.conferencia.divida;
  const out = [];
  for (const [id, total] of Object.entries(r.posse || {})) {
    const def = mapa[id] || porCategoria[id.split('/')[0]];
    const q = total - (pendentes[id] || 0);
    if (!(q > 0) || !def || recompradas.has(id)) continue;
    if (divida && CATEGORIAS_DESLIGADAS_NA_DIVIDA.includes(id.split('/')[0])) continue;
    const op = lerOpcao(dados, id);
    for (const ef of def.efeitos || []) {
      let alcance = ef.alcance || 'sequito';
      if (alcance === 'talento') alcance = compartilhados.has(id) ? 'sequito' : 'contractor';
      out.push({ opcao: id, nome: op ? op.nome : id, quantidade: q, efeito: { ...ef, alcance } });
    }
  }
  return out;
}

function lerOpcao(dados, id) {
  const cat = id.split('/')[0];
  const lista = (dados.categorias[cat] && dados.categorias[cat].opcoes) || [];
  return lista.find((o) => o.id === id) || null;
}

function alcancaMembro(ef, p) {
  if (ef.alcance === 'contractor') return p.ehContractor;
  if (ef.alcance === 'companions') return !p.ehContractor;
  return true;
}

// Efeitos que valem para o grupo como um todo.
export function efeitosDoGrupo(jogo, dados) {
  const lista = efeitosDaBuild(jogo, dados);
  const g = {
    defesas: {}, // sigla da tag -> 1 (resistência) ou 2 (imunidade)
    captura: [], // meios de captura em combate: { opcao, nome, bonus }
    afinidade: 0,
    exploracao: { portal: 0, alvos: 0 },
    viagem: new Set(),
    descanso: 0,
    missao: 0,
    fuga: 0,
    afinidadeDerrota: 0,
    contrato: { ...CONTRATO_PADRAO },
    convivio: {}, // Lures de convívio: ação -> afinidade (lures.js)
    primeiroEncontro: 0, // Love Spot: afinidade no primeiro encontro
    lista,
  };
  for (const { opcao, nome, quantidade, efeito: ef } of lista) {
    switch (ef.tipo) {
      case 'defesa':
        g.defesas[ef.tag] = Math.max(g.defesas[ef.tag] || 0, Math.min(2, quantidade));
        break;
      case 'captura':
        g.captura.push({ opcao, nome: ef.nome || nome, bonus: ef.bonus || 0, metodo: ef.metodo || 'imediato' });
        break;
      case 'afinidade':
        g.afinidade += ef.bonus || 0;
        break;
      case 'exploracao':
        g.exploracao.portal += ef.portal || 0;
        g.exploracao.alvos += ef.alvos || 0;
        break;
      case 'viagem':
        g.viagem.add(ef.modo);
        break;
      case 'descanso':
        g.descanso += ef.percentual || 0;
        break;
      case 'missao':
        g.missao += ef.percentual || 0;
        break;
      case 'fuga':
        g.fuga += ef.bonus || 0;
        break;
      case 'derrota':
        g.afinidadeDerrota += ef.afinidade || 0;
        break;
      case 'convivio':
        g.convivio[ef.acao] = (g.convivio[ef.acao] || 0) + (ef.afinidade || 0);
        break;
      case 'primeiroEncontro':
        g.primeiroEncontro += ef.afinidade || 0;
        break;
      case 'clausula':
        g.contrato[ef.chave] = ef.valor;
        break;
      default:
        break;
    }
  }
  // Dimensional Resonance: com os mundos ligados, todo portal também volta aos mundos visitados.
  if (g.contrato.dimensoes && g.contrato.dimensoes !== 'distante') g.viagem.add('voltar');
  g.viagem = [...g.viagem];
  // Defenses (negociacoes-intensity.md#defenses): Resistance Only deixa só a resistência;
  // No Defenses desliga todas.
  if (g.contrato.defesas === 'nenhuma') g.defesas = {};
  else if (g.contrato.defesas === 'resistencia') for (const k of Object.keys(g.defesas)) g.defesas[k] = 1;
  // No Bindings: só sobram os meios que não são binding (Other Controls, Heritage).
  if (g.contrato.vinculo === 'sem-binding') g.captura = g.captura.filter((c) => !c.opcao.startsWith('bindings/'));
  return g;
}

// ---------------------------------------------------------------------------
// Membros com atributos

function variacaoPessoal(nome) {
  const h = hashDoTexto(normalizarNome(nome));
  const v = (k) => ((((h >>> (k * 8)) & 0xff) / 255) * 2 - 1) * VARIACAO_PESSOAL;
  return { ataque: v(0), defesa: v(1), velocidade: v(2) };
}

// Estado de jogo de um membro (vida, nível, experiência, se luta).
export function estadoDoMembro(jogo, chave) {
  if (!jogo.membros[chave]) jogo.membros[chave] = { nivel: 1, xp: 0, pv: null, ativo: null };
  return jogo.membros[chave];
}

// Membros completos, prontos para condição, teste e combate.
// Tier em jogo: quem o Shroud of Power prendeu sobe (azul vai a 4, cobre sobe 1); quem o Demoted
// rebaixou fica em tier 4 e volta um tier a cada 2 níveis (3 com No Skill Framework).
export function tierNoSequito(est, tierNum, nivel, { demoted = false, semBase = false } = {}) {
  let t = tierNum;
  if (est.rebaixada && demoted && t > TIER_DO_REBAIXADO) {
    const passo = semBase ? 3 : 2;
    t = Math.min(t, TIER_DO_REBAIXADO + Math.floor(((nivel || 1) - 1) / passo));
  }
  if (est.vinculo === 'manto') {
    if (t <= 3) t = 4;
    else if (t <= 6) t += 1;
  }
  return t;
}

export function membrosDaPartida(jogo, dados) {
  const aCaminho = new Set((jogo.entregas || []).filter((e) => e.tipo === 'pessoa').map((e) => e.chave));
  for (const chave of Object.keys(jogo.ausentes || {})) aCaminho.add(chave); // espíritos (Fatality Defense)
  const pessoas = pessoasDaBuild(jogo.build, dados).filter((p) => !aCaminho.has(p.chave));
  // O nome de tela (Ajustes) vale para o contractor; as tags manuais seguem a build.
  for (const p of pessoas) if (p.ehContractor) p.nome = nomeDoContractor(jogo);
  const efeitos = efeitosDaBuild(jogo, dados);
  const tagsDados = (dados.jogo && dados.jogo.tags && dados.jogo.tags.tags) || {};
  const posse = resultadoDaBuild(jogo, dados).posse || {};
  const regraDeTier = { demoted: posse['intensity/demoted'] > 0, semBase: posse['intensity/no-skill-framework'] > 0 };
  // Nerf (condição de missão): no mundo da missão, todo o séquito fica limitado a tier 4.
  const mundoAtual = localAtual(jogo.build).mundo;
  const nerf = (jogo.missoes || []).some((m) => m.situacao === 'andamento' && m.local === mundoAtual && (m.condicoes || []).includes('nerf')) ? TIER_DO_NERF : null;
  const pctTatuagem = Math.max(0, ...efeitos.filter((e) => e.efeito.tipo === 'tatuagem').map((e) => e.efeito.percentual || 0));
  const potencial = estadoDoPotencial(jogo, dados).despertas;
  const bifurcados = membrosBifurcados(jogo, dados, pessoas);
  const membros = pessoas.map((p) => {
    const est = estadoDoMembro(jogo, p.chave);
    // Versão (idades.js): a época de que ela veio, marcada na primeira vez que entra no séquito.
    if (!p.ehContractor) versaoDoMembro(jogo, dados, p);
    // Power Swap (perks.js): o tier do poder novo substitui o do catálogo.
    const tierBase = est.tierSwap || tierComoNumero(p.tier);
    let tierNum = p.ehContractor ? tierBase : tierNoSequito(est, tierBase, est.nivel, regraDeTier);
    if (nerf && tierNum > nerf) tierNum = nerf;
    const pct = { pvMax: 0, ataque: 0, defesa: 0, velocidade: 0, vontade: 0 };
    const bonusTeste = {};
    const acoes = [];
    const fontes = []; // texto: o que muda neste membro
    if (est.tierSwap) fontes.push('Power Swap: poder de tier ' + est.tierSwap);
    if (!p.ehContractor && tierNum !== tierBase) fontes.push(est.vinculo === 'manto' && tierNum > tierComoNumero(p.tier) ? 'Shroud of Power: tier ' + tierNum : 'Demoted: tier ' + tierNum + ' até voltar pelo treino');
    if ((est.equipamento || []).length) {
      for (const e of est.equipamento) pct[e.atributo] = (pct[e.atributo] || 0) + e.percentual;
      fontes.push('Equipamento: ' + est.equipamento.map((e) => '+' + e.percentual + '% ' + (ATRIBUTOS[e.atributo] || e.atributo).toLowerCase()).join(', '));
    }
    if (pctTatuagem && (est.tatuagens || []).length) {
      for (const a of est.tatuagens) pct[a] = (pct[a] || 0) + pctTatuagem;
      fontes.push('Tatuagens: ' + est.tatuagens.map((a) => '+' + pctTatuagem + '% ' + (ATRIBUTOS[a] || a).toLowerCase()).join(', '));
    }
    if (p.ehContractor && potencial > 0) {
      pct.ataque += potencial * BONUS_DO_POTENCIAL;
      fontes.push('Added Potential: ' + potencial + ' habilidade(s) desperta(s), +' + potencial * BONUS_DO_POTENCIAL + '% de ataque');
    }
    if (bifurcados.has(p.chave)) acoes.push('duas-formas');
    let regeneracao = 0;
    let recarga = 0;
    for (const { nome, efeito: ef } of efeitos) {
      if (!alcancaMembro(ef, p)) continue;
      if (ef.tipo === 'tierMinimo' && ef.tier > tierNum) {
        tierNum = ef.tier;
        fontes.push(nome + ': tier ' + ef.tier);
      } else if (ef.tipo === 'atributo') {
        pct[ef.atributo] = (pct[ef.atributo] || 0) + ef.percentual;
      } else if (ef.tipo === 'teste') {
        bonusTeste[ef.teste] = (bonusTeste[ef.teste] || 0) + ef.bonus;
      } else if (ef.tipo === 'acao') {
        if (!acoes.includes(ef.acao)) acoes.push(ef.acao);
      } else if (ef.tipo === 'regeneracao') {
        regeneracao += ef.percentual || 0;
      } else if (ef.tipo === 'recarga') {
        recarga += ef.turnos || 0;
      }
    }
    for (const t of p.tags) {
      const d = tagsDados[t];
      if (!d) continue;
      if (d.acao && !acoes.includes(d.acao)) acoes.push(d.acao);
      for (const [tipo, b] of Object.entries(d.testes || {})) bonusTeste[tipo] = (bonusTeste[tipo] || 0) + b;
    }
    const base = atributosDoTier(tierNum);
    const vari = variacaoPessoal(p.ehContractor ? (p.corpo || p.nome) : p.nome);
    const nivelMult = 1 + BONUS_POR_NIVEL * ((est.nivel || 1) - 1);
    const atr = {};
    for (const k of Object.keys(base)) {
      const v = base[k] * (1 + (vari[k] || 0)) * (1 + (pct[k] || 0) / 100) * nivelMult;
      atr[k] = Math.max(1, Math.round(v));
    }
    const pv = est.pv == null ? atr.pvMax : Math.min(atr.pvMax, Math.max(0, est.pv));
    return {
      ...p,
      tierNum,
      nivel: est.nivel || 1,
      xp: est.xp || 0,
      pv,
      ativo: false,
      atributos: atr,
      bonusTeste,
      acoes,
      fontes,
      regeneracao,
      recarga,
    };
  });
  // Ativos: o contractor sempre; os outros pela marcação, até MAX_ATIVOS, senão os de tier maior.
  const dedicados = (jogo.stronghold && jogo.stronghold.dedicados) || {};
  const marcados = membros.filter((m) => !m.ehContractor && !dedicados[m.chave] && jogo.membros[m.chave].ativo === true);
  const livres = membros
    .filter((m) => !m.ehContractor && !dedicados[m.chave] && jogo.membros[m.chave].ativo == null)
    .sort((a, b) => b.tierNum - a.tierNum);
  const ativos = new Set(['contractor']);
  for (const m of marcados.concat(livres)) {
    if (ativos.size >= MAX_ATIVOS) break;
    ativos.add(m.chave);
  }
  // Quem está dedicada ao Stronghold fica na Citadel: não luta (stronghold.js).
  for (const m of membros) {
    m.dedicado = !!dedicados[m.chave];
    m.ativo = ativos.has(m.chave) && !m.dedicado;
  }
  return membros;
}

export function membrosAtivos(membros) {
  return membros.filter((m) => m.ativo);
}

// Marca quem luta. Devolve false se passaria do limite.
export function marcarAtivo(jogo, dados, chave, ativo) {
  if (chave === 'contractor') return false;
  if (ativo && jogo.stronghold && (jogo.stronghold.dedicados || {})[chave]) return false;
  const membros = membrosDaPartida(jogo, dados);
  if (ativo) {
    const n = membros.filter((m) => m.ativo && m.chave !== chave).length;
    if (n >= MAX_ATIVOS) return false;
  }
  // Ao mexer à mão, quem estava "automático" fica com o estado que tinha.
  for (const m of membros) {
    const e = estadoDoMembro(jogo, m.chave);
    if (e.ativo == null && !m.ehContractor) e.ativo = m.ativo;
  }
  estadoDoMembro(jogo, chave).ativo = !!ativo;
  return true;
}

// Bônus de teste de um membro (Talents, opções e tags).
export function bonusDeTeste(membro, tipo) {
  return (membro.bonusTeste && membro.bonusTeste[tipo]) || 0;
}


// ---------------------------------------------------------------------------
// Vida e experiência (fora do combate)

// Cura uma porcentagem da vida máxima. quem: 'todos' ou 'ativos'.
export function curarGrupo(jogo, dados, percentual, quem = 'todos') {
  const membros = membrosDaPartida(jogo, dados);
  for (const m of membros) {
    if (quem === 'ativos' && !m.ativo) continue;
    const est = estadoDoMembro(jogo, m.chave);
    const novo = Math.min(m.atributos.pvMax, m.pv + Math.round((m.atributos.pvMax * percentual) / 100));
    est.pv = novo >= m.atributos.pvMax ? null : novo;
  }
}

// Fere os ativos numa porcentagem da vida máxima. Fora do combate ninguém cai: fica com 1 PV.
export function ferirGrupo(jogo, dados, percentual) {
  const membros = membrosDaPartida(jogo, dados);
  for (const m of membros) {
    if (!m.ativo) continue;
    const est = estadoDoMembro(jogo, m.chave);
    est.pv = Math.max(1, m.pv - Math.round((m.atributos.pvMax * percentual) / 100));
  }
}

// Dá experiência aos membros (chaves) e sobe de nível. Devolve as mensagens de nível novo.
export function darExperiencia(jogo, chaves, xp, nomes = {}) {
  const msgs = [];
  if (!(xp > 0)) return msgs;
  for (const chave of chaves) {
    const est = estadoDoMembro(jogo, chave);
    est.nivel = est.nivel || 1;
    est.xp = (est.xp || 0) + Math.round(xp);
    while (est.nivel < NIVEL_MAXIMO && est.xp >= experienciaParaSubir(est.nivel)) {
      est.xp -= experienciaParaSubir(est.nivel);
      est.nivel++;
      msgs.push((nomes[chave] || chave) + ' chega ao nível ' + est.nivel + '.');
    }
    if (est.nivel >= NIVEL_MAXIMO) est.xp = 0;
  }
  return msgs;
}
