// Situações: sorteio, escolhas, testes e efeitos. O formato dos dados está em
// docs/situacoes.md; aqui só o motor que lê esses dados.
//
// A cena de situação fica em jogo.cena:
//   { tipo: 'situacao', id, alvo, fase: 'escolha' | 'resultado', paragrafos, teste, mudancas, pendente }
// `pendente` é o que vem depois do resultado: { tipo: 'combate', combate } ou { tipo: 'seguir', id }.
import { avaliarCondicao, condicaoEspecifica, pessoaCombina, dentroDosLimites } from './condicoes.js';
import { lacoAtual, mudarLaco, mudarRelacao, anotarNaFicha } from './relacoes.js';
import { membrosDaPartida, efeitosDoGrupo, curarGrupo, ferirGrupo, darExperiencia, bonusDeTeste } from './grupo.js';
import { resultadoDaBuild, localAtual, acharNoBanco } from './leitura.js';
import { paragrafos, variaveisDoTexto, calcularExpressao, trocarMarcadores } from './textos.js';
import { sortearPorPeso, passouNaChance, sortearDaLista, sortearInteiro } from './sorte.js';
import { TIPOS_DE_TESTE, chanceDoTeste, PESO_ESPECIFICA, tierComoNumero, MAX_DIARIO, NOME_DA_DIMENSAO } from './regras.js';
import { candidatosDoAlvo, sortearAlvo, alvoDoRegistro } from './inimigos.js';
import { lancarCreditos, registrarCaptura, estaNaBuild } from './escrita.js';
import { receberMissao, registrarEvento } from './missoes.js';
import { abrirPortal } from './viagem.js';
import { castigoDeDialogo } from './contrato.js';
import { marcarCaptura } from './vinculos.js';
import { anotarCapturaNoSalario } from './servicos.js';
import { bonusDeReputacao, mudarReputacao, depoisDeVencerPessoas } from './reputacao.js';
import { comodosDoStronghold, bastioesProntos, temNoStronghold } from './stronghold.js';
import { bonusDeExploracaoDaRide } from './rides.js';
import { lembrarFato, agendarConsequencia, fazerPromessa, cumprirPromessa } from './memoria.js';
import { reputacaoCom } from './reputacao.js';

// Biblioteca e oficina da Citadel (stronghold.js).
function bonusDoStronghold(jogo, tipo) {
  const c = comodosDoStronghold(jogo);
  if ((tipo === 'mistico' || tipo === 'mental') && c.has('biblioteca')) return 1;
  if (tipo === 'tecnico' && c.has('oficina')) return 1;
  return 0;
}
import { mapaDoMundo, lugarAtual, periodoAtual, flagsDoMundo, lugarCombina, periodoCombina, escondidosPorDescobrir, descobrirLugar, chaveDoMundo } from './mundo.js';

export function contextoDoJogo(jogo, dados, alvo = null) {
  const r = resultadoDaBuild(jogo, dados);
  const local = localAtual(jogo.build);
  return {
    jogo,
    dados,
    r,
    posse: r.posse,
    membros: membrosDaPartida(jogo, dados),
    local,
    mapa: mapaDoMundo(dados, local),
    lugar: lugarAtual(jogo, dados),
    periodo: periodoAtual(jogo),
    flags: flagsDoMundo(jogo, local),
    alvo,
  };
}

export function anotar(jogo, texto) {
  jogo.diario.push({ dia: jogo.dia, texto });
  if (jogo.diario.length > MAX_DIARIO) jogo.diario.splice(0, jogo.diario.length - MAX_DIARIO);
}

function todasAsSituacoes(dados) {
  return (dados.jogo && dados.jogo.situacoes) || [];
}

export function acharSituacao(dados, id) {
  return todasAsSituacoes(dados).find((s) => s.id === id) || null;
}

export function variaveisDeExpressao(ctx) {
  const contractor = ctx.membros.find((m) => m.ehContractor);
  const tierAlvo = ctx.alvo ? tierComoNumero(ctx.alvo.tier) : ctx.local.dr;
  return {
    dr: ctx.local.dr,
    intensity: ctx.r.resumo.intensity,
    dia: ctx.jogo.dia,
    tier: tierAlvo,
    'alvo.tier': tierAlvo,
    nivel: contractor ? contractor.nivel : 1,
  };
}

// ---------------------------------------------------------------------------
// Sorteio

export function situacaoElegivel(sit, ctx) {
  const jogo = ctx.jogo;
  if (sit.unica && jogo.unicas[sit.id]) return false;
  if (sit.encadeada || sit.capitulo) return false; // só por `seguir` ou pela campanha
  if (!lugarCombina(sit.lugar, ctx.lugar)) return false;
  // Em casa, só a situação escrita para a casa (lugar com a tag `casa`): o resto é do mundo lá fora.
  if (ctx.lugar.casa && !JSON.stringify(sit.lugar || '').includes('casa')) return false;
  if (!periodoCombina(sit.periodo, ctx.periodo)) return false;
  const ultima = jogo.vistas[sit.id];
  const intervalo = sit.intervalo != null ? sit.intervalo : 2;
  if (ultima != null && jogo.dia - ultima < intervalo) return false;
  if (!avaliarCondicao(sit.quando, ctx)) return false;
  if (sit.alvo && !candidatosDoAlvo(sit.alvo, ctx, variaveisDeExpressao(ctx)).length) return false;
  if (sit.companion && !companionsDaCena(sit.companion, ctx).length) return false;
  if (sit.dupla && !duplasDaCena(sit, ctx).length) return false;
  return true;
}

// Duplas de companions ativas para o campo `dupla`: a primeira segue o filtro `companion` (se houver),
// a segunda o filtro `dupla.outra`, e o laço entre as duas fica nos limites de `dupla.laco`.
function duplasDaCena(sit, ctx) {
  const primeiras = companionsDaCena(sit.companion, ctx);
  const segundas = companionsDaCena(sit.dupla.outra, ctx);
  const duplas = [];
  for (const a of primeiras) for (const b of segundas) {
    if (a.chave === b.chave) continue;
    if (sit.dupla.laco && !dentroDosLimites(lacoAtual(ctx.jogo, a, b), sit.dupla.laco)) continue;
    duplas.push([a, b]);
  }
  return duplas;
}

// Companions ativas que servem para o campo `companion` da situação.
function companionsDaCena(filtro, ctx) {
  return ctx.membros.filter((m) => !m.ehContractor && m.ativo && pessoaCombina(m, filtro || {}, ctx));
}

export function pesoDaSituacao(sit, ctx, g) {
  let p = sit.peso != null ? sit.peso : 10;
  if (condicaoEspecifica(sit.quando)) p *= PESO_ESPECIFICA;
  if (sit.alvo && g && g.exploracao.alvos) p *= 1 + g.exploracao.alvos / 100;
  return p;
}

export function situacoesElegiveis(ctx) {
  return todasAsSituacoes(ctx.dados).filter((s) => situacaoElegivel(s, ctx));
}

// Começa a situação. alvoFixo: o alvo que vem da situação anterior (em `seguir`).
export function iniciarSituacao(ctx, sit, alvoFixo = null) {
  const jogo = ctx.jogo;
  let alvo = null;
  const herda = alvoFixo && (!sit.alvo || sit.alvo.relacao);
  if (herda) alvo = alvoFixo;
  else if (sit.alvo) {
    // O capítulo da campanha vai atrás da pessoa onde ela estiver (não olha a rotina).
    alvo = sortearAlvo(sit.alvo, sit.capitulo ? { ...ctx, ignorarRotina: true } : ctx, variaveisDeExpressao(ctx));
    if (!alvo) return null;
  }
  if (alvo) {
    const nova = !jogo.relacoes[alvo.chave];
    const rel = relacaoCom(jogo, alvo);
    // Love Spot: quem vê a pinta pela primeira vez já chega gostando.
    if (nova && !estaNaBuild(jogo, alvo.nome, alvo.obra)) rel.afinidade = Math.min(99, rel.afinidade + efeitosDoGrupo(jogo, ctx.dados).primeiroEncontro + tentacaoDoStronghold(ctx));
    rel.encontros++;
    rel.ultimoDia = jogo.dia;
  }
  let companion = null;
  let companion2 = null;
  if (sit.dupla) {
    const duplas = duplasDaCena(sit, ctx);
    if (!duplas.length) return null;
    const [a, b] = sortearDaLista(jogo.sorte, duplas);
    companion = { nome: a.nome, obra: a.obra, chave: a.chave };
    companion2 = { nome: b.nome, obra: b.obra, chave: b.chave };
  } else if (sit.companion) {
    const lista = companionsDaCena(sit.companion, ctx);
    if (!lista.length) return null;
    const m = sortearDaLista(jogo.sorte, lista);
    companion = { nome: m.nome, obra: m.obra, chave: m.chave };
  }
  jogo.vistas[sit.id] = jogo.dia;
  if (sit.unica) jogo.unicas[sit.id] = true;
  jogo.estatisticas.situacoes++;
  const c = { ...ctx, alvo, companion, companion2 };
  const vars = variaveisDoTexto(c);
  jogo.cena = {
    tipo: 'situacao',
    id: sit.id,
    titulo: trocarMarcadores(sit.titulo, vars),
    alvo,
    companion,
    companion2,
    fase: 'escolha',
    paragrafos: paragrafos(sit.texto, vars, c, { falas: true }),
  };
  const evs = registrarEvento(jogo, { tipo: 'situacao', id: sit.id, local: ctx.local.mundo });
  jogo.cena.avisos = mensagensDeEventos(ctx, evs);
  return jogo.cena;
}

// Sorteia e começa uma situação. Sem nenhuma elegível, devolve null.
export function sortearSituacao(ctx) {
  const g = efeitosDoGrupo(ctx.jogo, ctx.dados);
  const lista = situacoesElegiveis(ctx);
  for (let tentativa = 0; tentativa < 5 && lista.length; tentativa++) {
    const sit = sortearPorPeso(ctx.jogo.sorte, lista, (s) => pesoDaSituacao(s, ctx, g));
    const cena = iniciarSituacao(ctx, sit);
    if (cena) return cena;
    lista.splice(lista.indexOf(sit), 1);
  }
  return null;
}

// ---------------------------------------------------------------------------
// Relações (afinidade com personagens do banco)

export function relacaoCom(jogo, pessoa) {
  if (!jogo.relacoes[pessoa.chave]) {
    jogo.relacoes[pessoa.chave] = { nome: pessoa.nome, obra: pessoa.obra, tier: pessoa.tier, afinidade: 0, encontros: 0, ultimoDia: jogo.dia, capturada: false };
  }
  return jogo.relacoes[pessoa.chave];
}

// ---------------------------------------------------------------------------
// Testes

// Quem tenta e com que valor. Social e administrativo: o contractor. Os outros: o melhor ativo.
export function quemTenta(ctx, tipo) {
  const def = TIPOS_DE_TESTE[tipo];
  if (!def) throw new Error('Tipo de teste desconhecido: ' + tipo);
  const candidatos = def.quem === 'contractor' ? ctx.membros.filter((m) => m.ehContractor) : ctx.membros.filter((m) => m.ativo && m.pv > 0);
  const contrato = efeitosDoGrupo(ctx.jogo, ctx.dados).contrato;
  let melhor = null;
  for (const m of candidatos.length ? candidatos : ctx.membros.filter((x) => x.ehContractor)) {
    const base = def.base === 'tier' ? m.tierNum : def.base;
    const valor = base + bonusDeTeste(m, tipo) - castigoDeDialogo(ctx.jogo, ctx.dados, contrato, m, tipo) + bonusDeReputacao(ctx, tipo) + bonusDoStronghold(ctx.jogo, tipo) + (tipo === 'exploracao' ? bonusDeExploracaoDaRide(ctx.jogo, ctx.lugar) : 0);
    if (!melhor || valor > melhor.valor) melhor = { membro: m, valor };
  }
  return melhor;
}

export function infoDoTeste(ctx, teste) {
  const dif = calcularExpressao(teste.dificuldade, variaveisDeExpressao(ctx));
  const q = quemTenta(ctx, teste.tipo);
  // Persuasão: a abordagem (charme, lógica, pressão, troca) pesa conforme o jeito do alvo.
  const ab = teste.abordagem && ctx.alvo ? efeitoDaAbordagem(ctx.dados, ctx.alvo, teste.abordagem) : null;
  const valor = q.valor + (ab ? ab.bonus : 0);
  return { tipo: teste.tipo, nome: TIPOS_DE_TESTE[teste.tipo].nome + (ab ? ' · ' + ab.nome : ''), dificuldade: dif, membro: q.membro, valor, chance: chanceDoTeste(valor, dif), abordagem: ab };
}

// Abordagens de persuasão (dados/personalidades.json, `abordagens`): o bônus é a soma do que cada
// traço do alvo acha daquela abordagem. Sem traço conhecido, nada muda.
export function efeitoDaAbordagem(dados, alvo, id) {
  const pers = (dados.jogo && dados.jogo.personalidades) || {};
  const ab = (pers.abordagens || {})[id];
  if (!ab) return null;
  const p = (pers.pessoas || []).find((x) => x.nome === alvo.nome && (!alvo.obra || x.obra === alvo.obra));
  const bonus = ((p && p.tracos) || []).reduce((s, t) => s + ((ab.tracos || {})[t] || 0), 0);
  return { id, nome: ab.nome, bonus };
}

// ---------------------------------------------------------------------------
// Escolhas

function contextoDaCena(ctx) {
  const cena = ctx.jogo.cena;
  if (!cena) return ctx;
  return { ...ctx, alvo: cena.alvo || ctx.alvo || null, companion: cena.companion || ctx.companion || null, companion2: cena.companion2 || ctx.companion2 || null };
}

export function escolhasDaCena(ctx) {
  const cena = ctx.jogo.cena;
  if (!cena || cena.tipo !== 'situacao' || cena.fase !== 'escolha') return [];
  const sit = acharSituacao(ctx.dados, cena.id);
  if (!sit) return [];
  const c = contextoDaCena(ctx);
  const vars = variaveisDoTexto(c);
  const out = [];
  sit.escolhas.forEach((e, indice) => {
    if (!avaliarCondicao(e.quando, c)) return;
    const item = { indice, texto: paragrafos(e.texto, vars, c).join(' ') };
    if (e.teste) item.teste = infoDoTeste(c, e.teste);
    if (e.dica) item.dica = paragrafos(e.dica, vars, c).join(' ');
    out.push(item);
  });
  return out;
}

export function escolher(ctx, indice) {
  const cena = ctx.jogo.cena;
  const sit = acharSituacao(ctx.dados, cena.id);
  const c = contextoDaCena(ctx);
  const e = sit.escolhas[indice];
  if (!e || !avaliarCondicao(e.quando, c)) throw new Error('Escolha indisponível.');
  let ramo = e.resultado || {};
  let teste = null;
  if (e.teste) {
    teste = infoDoTeste(c, e.teste);
    teste.sucesso = passouNaChance(ctx.jogo.sorte, teste.chance);
    ramo = (teste.sucesso ? e.sucesso : e.falha) || {};
    const nomes = { [teste.membro.chave]: teste.membro.nome };
    const niveis = darExperiencia(ctx.jogo, [teste.membro.chave], Math.max(1, Math.round(teste.dificuldade)) * (teste.sucesso ? 2 : 1), nomes);
    const evs = registrarEvento(ctx.jogo, { tipo: 'teste', teste: teste.tipo, sucesso: teste.sucesso, local: c.local.mundo });
    cena.extras = niveis.concat(mensagensDeEventos(ctx, evs));
  } else cena.extras = [];
  cena.escolha = paragrafos(e.texto, variaveisDoTexto(c), c).join(' ');
  if (teste) cena.teste = { nome: teste.nome, tipo: teste.tipo, chance: teste.chance, sucesso: teste.sucesso, membro: teste.membro.nome, chave: teste.membro.chave };
  aplicarRamo(c, ramo, { membro: teste ? teste.membro.nome : '' });
  anotarResultado(ctx.jogo, cena);
  return cena;
}

function anotarResultado(jogo, cena) {
  const partes = [cena.titulo + ': ' + (cena.escolha || '')];
  if (cena.teste) partes.push('(' + cena.teste.nome + ', ' + (cena.teste.sucesso ? 'sucesso' : 'falha') + ')');
  if (cena.mudancas && cena.mudancas.length) partes.push('— ' + cena.mudancas.join('; '));
  anotar(jogo, partes.join(' '));
}

// Aplica um ramo (sucesso, falha, resultado, vitória, derrota, fuga) na cena atual.
export function aplicarRamo(ctx, ramo, extraTexto = {}) {
  const cena = ctx.jogo.cena;
  const vars = variaveisDoTexto(ctx, extraTexto);
  cena.fase = 'resultado';
  cena.paragrafos = paragrafos(ramo.texto, vars, ctx, { falas: true });
  cena.mudancas = [];
  cena.pendente = null;
  for (const ef of ramo.efeitos || []) aplicarEfeito(ctx, ef, cena);
  if (!cena.pendente && ramo.seguir) cena.pendente = { tipo: 'seguir', id: ramo.seguir };
  if (cena.extras && cena.extras.length) {
    cena.mudancas = cena.mudancas.concat(cena.extras);
    cena.extras = [];
  }
  return cena;
}

export function mensagensDeEventos(ctx, evs) {
  const msgs = [];
  for (const ev of evs) {
    if (ev.tipo === 'falha') {
      msgs.push('Missão falhou: ' + ev.missao.titulo + '. ' + ev.motivo);
      anotar(ctx.jogo, 'Missão falhou: ' + ev.missao.titulo + '. ' + ev.motivo);
      lembrarFato(ctx.jogo, { local: ctx.local, lugar: ctx.lugar, tipo: 'abandono', texto: 'A missão "' + ev.missao.titulo + '" falhou.', chave: 'missao-falhou:' + ev.missao.modelo, peso: 2 });
    }
    if (ev.tipo === 'missao') {
      const m = ev.missao;
      msgs.push('Missão concluída: ' + m.titulo + ' (+' + m.recompensa + ' créditos).');
      anotar(ctx.jogo, 'Missão concluída: ' + m.titulo + '.');
      lembrarFato(ctx.jogo, { local: ctx.local, lugar: ctx.lugar, tipo: 'missao', texto: 'O grupo concluiu a missão "' + m.titulo + '".', chave: 'missao:' + m.modelo, peso: m.escopo === 'quick' ? 1 : 2 });
      if (m.item) msgs.push(m.item.tipo === 'companion' ? 'Recompensa: ' + m.item.nome + ' entra no séquito, entregue pela Company. Em Missões, dá para trocar por 80% do preço em créditos.' : 'Recompensa: ' + m.item.nome + ', de graça. Em Missões, dá para trocar por 80% do preço em créditos.');
      if (m.escopo !== 'quick') {
        const g = efeitosDoGrupo(ctx.jogo, ctx.dados);
        if (abrirPortal(ctx.jogo, ctx, g, 'missao')) msgs.push('A Company abre o caminho para um mundo novo.');
      }
    }
  }
  return msgs;
}

function pessoaDoEfeito(ctx, v) {
  if (v && typeof v === 'object' && v.nome) {
    const b = acharNoBanco(ctx.dados, v.nome, v.obra);
    if (b) return alvoDoRegistro(b);
    return { nome: v.nome, obra: v.obra || '', tier: v.tier || 1, tags: [], capturavel: true, chave: (v.nome + '|' + (v.obra || '')).toLowerCase() };
  }
  return ctx.alvo || null;
}

// My Precious Temptation: num mundo com Bastion, quem o grupo conhece já chega tentado pelo
// Stronghold (um piso de 5 de afinidade).
export const AFINIDADE_DA_TENTACAO = 5;
function tentacaoDoStronghold(ctx) {
  if (!temNoStronghold(ctx.jogo, ctx.dados, 'my-precious-temptation')) return 0;
  const k = chaveDoMundo(ctx.local);
  return bastioesProntos(ctx.jogo).some((b) => b.chave === k) ? AFINIDADE_DA_TENTACAO : 0;
}

// Captura vinda de situação, de combate ou de afinidade. Devolve as mensagens.
export function capturar(ctx, pessoa, como, metodo) {
  if (!pessoa || estaNaBuild(ctx.jogo, pessoa.nome, pessoa.obra)) return [];
  const r = registrarCaptura(ctx.jogo, ctx.dados, { nome: pessoa.nome, obra: pessoa.obra, tier: pessoa.tier, papel: pessoa.figurante ? 'figurante' : 'companion' });
  if (!r.ok) return [r.motivo];
  marcarCaptura(ctx.jogo, ctx.dados, pessoa, metodo);
  anotarCapturaNoSalario(ctx.jogo, ctx.dados, pessoa.tier);
  // Captura à força (luta, selo, chantagem...) pesa na reputação da facção; confissão, não.
  const repMsgs = metodo && !pessoa.figurante ? depoisDeVencerPessoas(ctx, [pessoa], { captura: true }) : [];
  if (pessoa.figurante) ctx.jogo.estatisticas.figurantes = (ctx.jogo.estatisticas.figurantes || 0) + 1;
  ctx.jogo.estatisticas.capturas++;
  const msgs = [pessoa.nome + ' ' + como + ' e entra no séquito' + (r.ganho > 0 ? ' (+' + r.ganho + ' créditos de captura).' : '.')];
  anotar(ctx.jogo, pessoa.nome + ' entrou no séquito (' + como + ').');
  lembrarFato(ctx.jogo, { local: ctx.local, lugar: ctx.lugar, tipo: 'captura', texto: pessoa.nome + ' entrou no séquito (' + como + ').', pessoas: [pessoa], chave: 'captura:' + (pessoa.chave || pessoa.nome) });
  const evs = registrarEvento(ctx.jogo, { tipo: 'captura', tier: pessoa.tier, obra: pessoa.obra, local: ctx.local.mundo });
  return msgs.concat(repMsgs, mensagensDeEventos(ctx, evs));
}

// Põe as flags no ponto em que a condição passa a valer. Só entende `flag` e `todas`; o
// validador recusa `concluido` de outro tipo em capítulo que pode precisar de atalho.
export function cumprirCondicaoDeFlag(cond, fl) {
  if (!cond) return;
  if (Array.isArray(cond)) {
    for (const c of cond) cumprirCondicaoDeFlag(c, fl);
    return;
  }
  if (cond.todas) cumprirCondicaoDeFlag(cond.todas, fl);
  const f = cond.flag;
  if (typeof f === 'string') fl[f] = Math.max(1, fl[f] || 0);
  else if (f && f.nome) fl[f.nome] = Math.max(fl[f.nome] || 0, f.min != null ? f.min : 1);
}

export const TIPOS_DE_EFEITO = ['creditos', 'curar', 'dano', 'xp', 'flag', 'tirarFlag', 'afinidade', 'capturar', 'combate', 'missao', 'tempo', 'portal', 'diario', 'reputacao', 'concluirCapitulo', 'relacao', 'laco', 'descobrir', 'lembrar', 'consequencia', 'promessa', 'cumprirPromessa'];
// Quem o efeito `lembrar` e `promessa` ligam ao fato (`pessoa`).
export const QUEM_DA_MEMORIA = ['alvo', 'companion', 'companion2'];

function pessoaDaMemoriaNoEfeito(ctx, quem) {
  if (!quem) return null;
  if (typeof quem === 'object') return pessoaDoEfeito(ctx, quem);
  return ctx[quem] || null;
}
// Quem o efeito `relacao` alcança.
export const QUEM_DA_RELACAO = ['companion', 'companion2', 'sequito'];

export function aplicarEfeito(ctx, ef, cena) {
  const jogo = ctx.jogo;
  const [tipo] = Object.keys(ef);
  const v = ef[tipo];
  const vars = variaveisDeExpressao(ctx);
  const m = cena.mudancas;
  switch (tipo) {
    case 'creditos': {
      const n = Math.round(calcularExpressao(v, vars));
      lancarCreditos(jogo, cena.titulo || 'evento', n);
      if (n) m.push((n > 0 ? '+' : '') + n + ' créditos.');
      break;
    }
    case 'curar':
      curarGrupo(jogo, ctx.dados, calcularExpressao(v, vars));
      m.push('O grupo recupera vida.');
      break;
    case 'dano':
      ferirGrupo(jogo, ctx.dados, calcularExpressao(v, vars));
      m.push('O grupo sai ferido.');
      break;
    case 'xp': {
      const ativos = ctx.membros.filter((x) => x.ativo);
      const nomes = Object.fromEntries(ativos.map((x) => [x.chave, x.nome]));
      const n = Math.round(calcularExpressao(v, vars));
      m.push('+' + n + ' de experiência para quem estava lá.');
      m.push(...darExperiencia(jogo, ativos.map((x) => x.chave), n, nomes));
      break;
    }
    case 'flag': {
      const fl = flagsDoMundo(jogo, ctx.local);
      if (typeof v === 'string') fl[v] = Math.max(1, fl[v] || 0);
      else if (v.somar != null) fl[v.nome] = (fl[v.nome] || 0) + v.somar;
      else fl[v.nome] = v.valor != null ? v.valor : 1;
      break;
    }
    case 'concluirCapitulo':
      // Só nas cenas de atalho da campanha (campanha.js), que guardam em `cumprir` o `concluido`.
      if (cena.cumprir) cumprirCondicaoDeFlag(cena.cumprir, flagsDoMundo(jogo, ctx.local));
      break;
    case 'tirarFlag': {
      const fl = flagsDoMundo(jogo, ctx.local);
      for (const f of Array.isArray(v) ? v : [v]) delete fl[f];
      break;
    }
    case 'afinidade': {
      const spec = typeof v === 'object' ? v : { valor: v };
      const pessoa = pessoaDoEfeito(ctx, spec);
      if (!pessoa || estaNaBuild(jogo, pessoa.nome, pessoa.obra)) break; // já é do séquito
      const rel = relacaoCom(jogo, pessoa);
      let delta = Math.round(calcularExpressao(spec.valor, vars));
      if (delta > 0) delta += efeitosDoGrupo(jogo, ctx.dados).afinidade;
      rel.afinidade = Math.max(0, Math.min(100, rel.afinidade + delta));
      m.push('Afinidade com ' + pessoa.nome + ': ' + (delta >= 0 ? '+' : '') + delta + ' (' + rel.afinidade + '/100).');
      if (delta > 0 && rel.afinidade >= 60 && rel.afinidade - delta < 60) lembrarFato(jogo, { local: ctx.local, lugar: ctx.lugar, tipo: 'alianca', texto: pessoa.nome + ' passou a confiar no grupo.', pessoas: [pessoa], chave: 'confia:' + pessoa.chave, unico: true });
      if (delta < 0 && rel.afinidade <= 10 && rel.afinidade - delta > 10) lembrarFato(jogo, { local: ctx.local, lugar: ctx.lugar, tipo: 'inimizade', texto: pessoa.nome + ' passou a desconfiar do grupo.', pessoas: [pessoa], chave: 'desconfia:' + pessoa.chave });
      if (rel.afinidade >= 100 && pessoa.capturavel && !rel.capturada) m.push(...capturar(ctx, pessoa, 'faz uma confissão sincera'));
      break;
    }
    case 'reputacao': {
      const antes = reputacaoCom(jogo, ctx.local, v.faccao);
      m.push(...mudarReputacao(jogo, ctx.local, ctx.mapa, v.faccao, Math.round(calcularExpressao(v.valor, vars))));
      const depois = reputacaoCom(jogo, ctx.local, v.faccao);
      const f = ((ctx.mapa && ctx.mapa.faccoes) || {})[v.faccao];
      const nomeF = f ? f.nome : v.faccao;
      // Marcos da reputação ficam na memória: aliança (50) e inimizade (-50).
      if (antes < 50 && depois >= 50) lembrarFato(jogo, { local: ctx.local, lugar: ctx.lugar, tipo: 'alianca', texto: nomeF + ' passou a tratar o grupo como aliado.', chave: 'faccao-aliada:' + v.faccao });
      if (antes > -50 && depois <= -50) lembrarFato(jogo, { local: ctx.local, lugar: ctx.lugar, tipo: 'inimizade', texto: nomeF + ' passou a ver o grupo como inimigo.', chave: 'faccao-inimiga:' + v.faccao });
      break;
    }
    case 'capturar': {
      const pessoa = pessoaDoEfeito(ctx, v === 'alvo' ? null : v);
      if (pessoa && pessoa.capturavel !== false) m.push(...capturar(ctx, pessoa, 'aceita o vínculo'));
      break;
    }
    case 'combate':
      cena.pendente = { tipo: 'combate', combate: v };
      break;
    case 'missao': {
      const g = efeitosDoGrupo(jogo, ctx.dados);
      const mi = receberMissao(ctx, v, g.missao);
      if (mi) m.push('Nova missão: ' + mi.titulo + ' (' + mi.recompensa + ' créditos).');
      break;
    }
    case 'tempo':
      jogo.diasPendentes = (jogo.diasPendentes || 0) + Math.max(0, Math.round(calcularExpressao(v, vars)));
      m.push('O tempo passa.');
      break;
    case 'portal': {
      const g = efeitosDoGrupo(jogo, ctx.dados);
      if (abrirPortal(jogo, ctx, g, 'situacao')) m.push('Um caminho para outro mundo se abre.');
      break;
    }
    case 'relacao': {
      // O que companions do séquito sentem pelo contractor: { quem, amizade, confianca, ... }.
      const { quem = 'companion', ...mud } = v;
      const alvos = quem === 'sequito' ? ctx.membros.filter((x) => !x.ehContractor && x.ativo) : [ctx[quem]].filter(Boolean).map((p) => ctx.membros.find((x) => x.chave === p.chave)).filter(Boolean);
      for (const p of alvos) {
        mudarRelacao(jogo, ctx.dados, p, mud);
        anotarNaFicha(jogo, p.chave, (cena.titulo || 'Uma cena') + ': ' + Object.entries(mud).map(([k, n]) => NOME_DA_DIMENSAO[k].toLowerCase() + ' ' + (n >= 0 ? '+' : '') + n).join(', ') + '.');
        m.push(p.nome + ': ' + Object.entries(mud).map(([k, n]) => NOME_DA_DIMENSAO[k] + ' ' + (n >= 0 ? '+' : '') + n).join(', ') + '.');
      }
      break;
    }
    case 'laco': {
      // O laço entre as duas companions da `dupla`.
      const a = ctx.companion && ctx.membros.find((x) => x.chave === ctx.companion.chave);
      const b = ctx.companion2 && ctx.membros.find((x) => x.chave === ctx.companion2.chave);
      if (!a || !b) break;
      mudarLaco(jogo, a, b, v);
      anotarNaFicha(jogo, a.chave, (cena.titulo || 'Uma cena') + ', com ' + b.nome + '.');
      anotarNaFicha(jogo, b.chave, (cena.titulo || 'Uma cena') + ', com ' + a.nome + '.');
      m.push(a.nome + ' e ' + b.nome + ': ' + Object.entries(v).map(([k, n]) => NOME_DA_DIMENSAO[k] + ' ' + (n >= 0 ? '+' : '') + n).join(', ') + '.');
      break;
    }
    case 'descobrir': {
      // "qualquer": um lugar escondido do mapa ainda por descobrir (o primeiro da lista); ou o id.
      const faltam = escondidosPorDescobrir(jogo, ctx.local, ctx.mapa);
      const l = v === 'qualquer' ? faltam[0] : faltam.find((x) => x.id === v);
      if (!l) break;
      descobrirLugar(jogo, ctx.local, l.id);
      m.push('Lugar descoberto: ' + l.nome + '. Já dá para ir até lá.');
      anotar(jogo, 'O grupo descobriu ' + l.nome + '.');
      lembrarFato(jogo, { local: ctx.local, lugar: l, tipo: 'descoberta', texto: 'O grupo descobriu ' + l.nome + '.', chave: 'descoberta:' + l.id, peso: 2 });
      break;
    }
    case 'diario':
      anotar(jogo, paragrafos(v, variaveisDoTexto(ctx), ctx).join(' '));
      break;
    case 'lembrar': {
      // Fato para a memória de longo prazo (memoria.js): { tipo, texto, chave, pessoa, peso, eco }.
      const spec = typeof v === 'string' ? { texto: v } : v;
      const t = paragrafos(spec.texto, variaveisDoTexto(ctx), ctx).join(' ');
      const pessoa = pessoaDaMemoriaNoEfeito(ctx, spec.pessoa);
      lembrarFato(jogo, { local: ctx.local, lugar: ctx.lugar, tipo: spec.tipo || 'encontro', texto: t, pessoas: pessoa ? [pessoa] : [], chave: spec.chave || null, peso: spec.peso, eco: spec.eco || null, unico: !!spec.unico });
      break;
    }
    case 'consequencia': {
      // Marca uma situação para voltar depois: { situacao, dias, validade, motivo, alvo, lugar }.
      const motivo = v.motivo ? paragrafos(v.motivo, variaveisDoTexto(ctx), ctx).join(' ') : '';
      const dias = typeof v.dias === 'object' && v.dias ? sortearInteiro(jogo.sorte, v.dias.min, v.dias.max != null ? v.dias.max : v.dias.min) : v.dias;
      agendarConsequencia(jogo, { local: ctx.local, situacao: v.situacao, dias: dias != null ? Math.round(calcularExpressao(dias, vars)) : 2, validade: v.validade != null ? v.validade : 6, motivo, alvo: v.alvo === false ? null : ctx.alvo, lugar: v.lugar || null });
      break;
    }
    case 'promessa': {
      const t = paragrafos(v.texto, variaveisDoTexto(ctx), ctx).join(' ');
      const pessoa = pessoaDaMemoriaNoEfeito(ctx, v.pessoa);
      fazerPromessa(jogo, { local: ctx.local, chave: v.chave, texto: t, prazo: v.prazo != null ? v.prazo : 7, pessoa });
      m.push('Promessa: ' + t + ' (até o dia ' + (jogo.dia + (v.prazo != null ? v.prazo : 7)) + ').');
      break;
    }
    case 'cumprirPromessa': {
      const p = cumprirPromessa(jogo, ctx.local, v);
      if (p) m.push('Promessa cumprida: ' + p.texto + '.');
      break;
    }
    default:
      throw new Error('Efeito desconhecido: ' + tipo);
  }
}
