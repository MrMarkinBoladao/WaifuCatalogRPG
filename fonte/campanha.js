// Campanha: a linha da história de um mundo, em capítulos, seguindo os arcos da obra.
// Cada capítulo diz onde acontece, quais situações o contam e quando está concluído.
// Formato em docs/mundos.md#campanha.
//
// Entre um capítulo e outro, o grupo vive o mundo pelo mapa (as situações sorteadas).
// A campanha só avança quando a pessoa escolhe "Seguir a história" no lugar do capítulo.
import { avaliarCondicao } from './condicoes.js';
import { chaveDoMundo, lugarCombina, lugarDoMapa } from './mundo.js';
import { acharSituacao, iniciarSituacao, anotar, mensagensDeEventos } from './situacoes.js';
import { registrarEvento } from './missoes.js';
import { paragrafos, variaveisDoTexto } from './textos.js';

// A campanha do mundo atual: a primeira do mapa cuja condição vale.
export function campanhaDoMundo(ctx) {
  const lista = (ctx.mapa && ctx.mapa.campanhas) || [];
  return lista.find((c) => avaliarCondicao(c.quando, ctx)) || null;
}

function estadoDaCampanha(ctx, campanha) {
  const jogo = ctx.jogo;
  jogo.campanhas = jogo.campanhas || {};
  const k = chaveDoMundo(ctx.local);
  if (!jogo.campanhas[k] || jogo.campanhas[k].id !== campanha.id) jogo.campanhas[k] = { id: campanha.id, capitulo: 0, concluida: false };
  return jogo.campanhas[k];
}

// Onde a história está: { campanha, estado, indice, capitulo, total, lugares, aqui } ou null.
export function capituloAtual(ctx) {
  const campanha = campanhaDoMundo(ctx);
  if (!campanha) return null;
  const estado = estadoDaCampanha(ctx, campanha);
  const total = campanha.capitulos.length;
  if (estado.concluida || estado.capitulo >= total) return { campanha, estado, indice: total, capitulo: null, total, lugares: [], aqui: false };
  const capitulo = campanha.capitulos[estado.capitulo];
  const ids = Array.isArray(capitulo.lugar) ? capitulo.lugar : capitulo.lugar ? [capitulo.lugar] : [];
  const lugares = ids.map((id) => lugarDoMapa(ctx.mapa, id)).filter(Boolean);
  return { campanha, estado, indice: estado.capitulo, capitulo, total, lugares, aqui: lugarCombina(capitulo.lugar, ctx.lugar) };
}

// Situação que conta o capítulo aqui e agora (a primeira da lista que serve), ou null.
export function situacaoDoCapitulo(ctx) {
  const c = capituloAtual(ctx);
  if (!c || !c.capitulo || !c.aqui) return null;
  for (const id of c.capitulo.situacoes || []) {
    const sit = acharSituacao(ctx.dados, id);
    if (!sit) continue;
    if (sit.periodo && !(Array.isArray(sit.periodo) ? sit.periodo : [sit.periodo]).includes(ctx.periodo)) continue;
    if (!avaliarCondicao(sit.quando, ctx)) continue;
    return sit;
  }
  return null;
}

// Começa o capítulo atual. Devolve a cena ou null (não é aqui, ou não é a hora).
export function comecarCapitulo(ctx) {
  const sit = situacaoDoCapitulo(ctx);
  if (!sit) return null;
  const cena = iniciarSituacao(ctx, sit);
  if (cena) cena.capitulo = capituloAtual(ctx).indice + 1;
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
    const prox = capituloAtual(ctx);
    const vars = variaveisDoTexto(ctx);
    if (prox && prox.capitulo) {
      msgs.push('Próximo capítulo: ' + prox.capitulo.titulo + '. ' + paragrafos(prox.capitulo.objetivo, vars, ctx).join(' '));
    } else {
      c.estado.concluida = true;
      msgs.push(...paragrafos(c.campanha.fim || 'A história deste mundo chegou ao fim. O mundo continua.', vars, ctx));
      anotar(ctx.jogo, c.campanha.titulo + ': fim.');
    }
  }
  return msgs;
}
