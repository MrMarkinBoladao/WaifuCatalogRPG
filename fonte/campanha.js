// Campanha: a linha da história de um mundo, em capítulos, seguindo os arcos da obra.
// Cada capítulo diz onde acontece, quais situações o contam e quando está concluído.
// Formato em docs/mundos.md#campanha.
//
// Entre um capítulo e outro, o grupo vive o mundo pelo mapa (as situações sorteadas).
// A campanha só avança quando a pessoa escolhe "Seguir a história" no lugar do capítulo.
import { avaliarCondicao } from './condicoes.js';
import { chaveDoMundo, lugarCombina, lugarDoMapa } from './mundo.js';
import { acharSituacao, iniciarSituacao, anotar, mensagensDeEventos, variaveisDeExpressao } from './situacoes.js';
import { candidatosDoAlvo, alvoDoRegistro } from './inimigos.js';
import { estaNaBuild, estaNoSequito } from './escrita.js';
import { acharNoBanco } from './leitura.js';
import { registrarEvento } from './missoes.js';
import { lembrarFato } from './memoria.js';
import { paragrafos, variaveisDoTexto } from './textos.js';

// A campanha do mundo atual. Um mundo pode ter vários arcos, em ordem: o que está em andamento
// continua; acabado um, vale o próximo da lista cuja condição vale, ainda não feito, e só depois
// de `depoisDeDias` dias (o tempo entre os arcos da obra). Sem próximo, o último acabado.
export function campanhaDoMundo(ctx) {
  const lista = (ctx.mapa && ctx.mapa.campanhas) || [];
  const est = (ctx.jogo.campanhas || {})[chaveDoMundo(ctx.local)];
  if (est && !est.concluida) {
    const atual = lista.find((c) => c.id === est.id);
    if (atual) return atual;
  }
  const feitas = new Set(((est && est.concluidas) || []).concat(est && est.concluida ? [est.id] : []));
  const desde = est && est.diaConcluida != null ? est.diaConcluida : -Infinity;
  const prox = lista.find((c) => !feitas.has(c.id) && avaliarCondicao(c.quando, ctx) && (!est || !est.concluida || ctx.jogo.dia >= desde + (c.depoisDeDias || 0)));
  if (prox) return prox;
  return est ? lista.find((c) => c.id === est.id) || null : null;
}

function estadoDaCampanha(ctx, campanha) {
  const jogo = ctx.jogo;
  jogo.campanhas = jogo.campanhas || {};
  const k = chaveDoMundo(ctx.local);
  const ant = jogo.campanhas[k];
  if (!ant || ant.id !== campanha.id) {
    const concluidas = ((ant && ant.concluidas) || []).concat(ant && ant.concluida ? [ant.id] : []);
    jogo.campanhas[k] = { id: campanha.id, capitulo: 0, concluida: false, concluidas };
  }
  return jogo.campanhas[k];
}

// Onde a história está: { campanha, estado, indice, capitulo, total, lugares, aqui } ou null.
export function capituloAtual(ctx) {
  const campanha = campanhaDoMundo(ctx);
  if (!campanha) return null;
  const estado = estadoDaCampanha(ctx, campanha);
  const total = campanha.capitulos.length;
  // Rotas: capítulo com `quando` falso na hora em que a história chega nele fica para trás.
  while (!estado.concluida && estado.capitulo < total && campanha.capitulos[estado.capitulo].quando && !avaliarCondicao(campanha.capitulos[estado.capitulo].quando, ctx)) {
    (estado.pulados = estado.pulados || []).push(estado.capitulo);
    estado.capitulo++;
  }
  if (estado.concluida || estado.capitulo >= total) return { campanha, estado, indice: total, capitulo: null, total, lugares: [], aqui: false };
  const capitulo = campanha.capitulos[estado.capitulo];
  const ids = Array.isArray(capitulo.lugar) ? capitulo.lugar : capitulo.lugar ? [capitulo.lugar] : [];
  const lugares = ids.map((id) => lugarDoMapa(ctx.mapa, id)).filter(Boolean);
  return { campanha, estado, indice: estado.capitulo, capitulo, total, lugares, aqui: lugarCombina(capitulo.lugar, ctx.lugar) };
}

// Cenas que contam o capítulo quando a pessoa dele já saiu da história (comprada ou capturada
// antes da hora): uma para quem está no séquito, outra para quem foi vendida ou morreu.
export const SITUACAO_DE_QUEM_ESTA_NO_SEQUITO = 'geral/campanha/do-lado-do-grupo';
export const SITUACAO_DE_QUEM_SAIU_DA_HISTORIA = 'geral/campanha/fora-da-historia';

function situacaoServeAgora(sit, ctx) {
  if (sit.periodo && !(Array.isArray(sit.periodo) ? sit.periodo : [sit.periodo]).includes(ctx.periodo)) return false;
  return avaliarCondicao(sit.quando, ctx);
}

// Situação que conta o capítulo aqui e agora (a primeira da lista que serve), ou null.
// Situação cujo alvo não tem ninguém para sortear (a pessoa já está na build) não serve.
export function situacaoDoCapitulo(ctx) {
  const c = capituloAtual(ctx);
  if (!c || !c.capitulo || !c.aqui) return null;
  for (const id of c.capitulo.situacoes || []) {
    const sit = acharSituacao(ctx.dados, id);
    if (!sit || !situacaoServeAgora(sit, ctx)) continue;
    if (sit.alvo && !candidatosDoAlvo(sit.alvo, { ...ctx, ignorarRotina: true }, variaveisDeExpressao(ctx)).length) continue;
    return sit;
  }
  return null;
}

// O capítulo era de uma pessoa que já está na build (comprada no começo, capturada antes da
// hora): sem ela, a campanha travaria. Devolve { sit, alvo } com a cena que resolve o capítulo
// de outro jeito, ou null.
export function atalhoDoCapitulo(ctx) {
  const c = capituloAtual(ctx);
  if (!c || !c.capitulo || !c.aqui || situacaoDoCapitulo(ctx)) return null;
  for (const id of c.capitulo.situacoes || []) {
    const sit = acharSituacao(ctx.dados, id);
    if (!sit || !sit.alvo || !sit.alvo.nome || sit.alvo.banco || !situacaoServeAgora(sit, ctx)) continue;
    if (!estaNaBuild(ctx.jogo, sit.alvo.nome, sit.alvo.obra)) continue;
    const reg = acharNoBanco(ctx.dados, sit.alvo.nome, sit.alvo.obra);
    const modelo = acharSituacao(ctx.dados, reg && estaNoSequito(ctx.jogo, reg.nome, reg.obra) ? SITUACAO_DE_QUEM_ESTA_NO_SEQUITO : SITUACAO_DE_QUEM_SAIU_DA_HISTORIA);
    if (reg && modelo) return { sit: modelo, alvo: alvoDoRegistro(reg) };
  }
  return null;
}

// Começa o capítulo atual. Devolve a cena ou null (não é aqui, ou não é a hora).
export function comecarCapitulo(ctx) {
  const sit = situacaoDoCapitulo(ctx);
  const atalho = sit ? null : atalhoDoCapitulo(ctx);
  if (!sit && !atalho) return null;
  const cap = capituloAtual(ctx);
  const cena = atalho ? iniciarSituacao(ctx, atalho.sit, atalho.alvo) : iniciarSituacao(ctx, sit);
  if (cena) {
    cena.capitulo = cap.indice + 1;
    // O efeito `concluirCapitulo` da cena de atalho cumpre o `concluido` deste capítulo.
    if (atalho) {
      cena.titulo = cap.capitulo.titulo;
      cena.cumprir = cap.capitulo.concluido;
    }
  }
  return cena;
}

// Depois de cada cena: o capítulo atual terminou? Avança quantos estiverem concluídos e
// devolve as mensagens ("Capítulo concluído…", o texto do capítulo seguinte, o fim).
export function conferirCampanha(ctx) {
  const msgs = [];
  for (let guarda = 0; guarda < 20; guarda++) {
    const c = capituloAtual(ctx);
    if (!c || !c.capitulo) break;
    if (!c.capitulo.concluido || !avaliarCondicao(c.capitulo.concluido, ctx)) break;
    c.estado.capitulo++;
    msgs.push('Capítulo concluído: ' + c.capitulo.titulo + '.');
    // Diversions: missões que pedem que a história do mundo ande.
    msgs.push(...mensagensDeEventos(ctx, registrarEvento(ctx.jogo, { tipo: 'capitulo', local: ctx.local.mundo })));
    anotar(ctx.jogo, c.campanha.titulo + ' — capítulo concluído: ' + c.capitulo.titulo + '.');
    lembrarFato(ctx.jogo, { local: ctx.local, lugar: ctx.lugar, tipo: 'capitulo', texto: c.campanha.titulo + ': ' + c.capitulo.titulo + ' (capítulo ' + (c.indice + 1) + ' de ' + c.total + ').', chave: 'capitulo:' + c.campanha.id + ':' + (c.indice + 1), unico: true });
    const prox = capituloAtual(ctx);
    const vars = variaveisDoTexto(ctx);
    if (prox && prox.capitulo) {
      msgs.push('Próximo capítulo: ' + prox.capitulo.titulo + '. ' + paragrafos(prox.capitulo.objetivo, vars, ctx).join(' '));
    } else {
      c.estado.concluida = true;
      c.estado.diaConcluida = ctx.jogo.dia;
      const fim = escolherFim(ctx, c.campanha, c.estado);
      if (fim && fim.titulo) msgs.push('Final: ' + fim.titulo + '.');
      msgs.push(...paragrafos(textoDoFim(c.campanha, c.estado), vars, ctx));
      anotar(ctx.jogo, c.campanha.titulo + ': fim' + (fim && fim.titulo ? ' (' + fim.titulo + ')' : '') + '.');
      lembrarFato(ctx.jogo, { local: ctx.local, lugar: ctx.lugar, tipo: 'final', texto: 'A história de ' + c.campanha.titulo + ' chegou ao fim' + (fim && fim.titulo ? ': ' + fim.titulo : '') + '.', chave: 'final:' + c.campanha.id, unico: true });
    }
  }
  return msgs;
}

// Finais: `fins` é uma lista em ordem; vale o primeiro cujo `quando` vale (as flags e a reputação
// que o jeito do contractor deixou). Sem nenhum, vale `fim`. A escolha fica gravada no estado.
function escolherFim(ctx, campanha, estado) {
  const fim = (campanha.fins || []).find((f) => avaliarCondicao(f.quando, ctx)) || null;
  estado.fim = fim ? fim.id : null;
  return fim;
}

export function fimEscolhido(campanha, estado) {
  return (estado && estado.fim && (campanha.fins || []).find((f) => f.id === estado.fim)) || null;
}

export function textoDoFim(campanha, estado) {
  const f = fimEscolhido(campanha, estado);
  return (f && f.texto) || campanha.fim || 'A história deste mundo chegou ao fim. O mundo continua.';
}
