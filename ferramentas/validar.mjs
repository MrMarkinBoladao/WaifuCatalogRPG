// Validador do conteúdo: situações, missões, inimigos e efeitos. Falha (código 1) se houver erro.
// Rode antes de todo commit que mexe em dados/: npm run validar
import { carregarTudo } from './dados.mjs';
import { CHAVES_DE_CONDICAO, percorrerCondicao } from '../fonte/condicoes.js';
import { TIPOS_DE_EFEITO, QUEM_DA_RELACAO, QUEM_DA_MEMORIA } from '../fonte/situacoes.js';
import { TIPOS_DE_FATO } from '../fonte/memoria.js';
import { CATEGORIAS_DE_SITUACAO } from '../fonte/diretor.js';
import { DIMENSOES } from '../fonte/regras.js';
import { CHAVES_DO_PLACAR } from '../fonte/registro.js';
import { TIPOS_DE_OBJETIVO } from '../fonte/missoes.js';
import { MARCADORES, calcularExpressao } from '../fonte/textos.js';
import { TIPOS_DE_TESTE, ATRIBUTOS, ESCOPOS, PERIODOS, CHAVES_DE_CLAUSULA, METODOS_DE_CAPTURA, CONDICOES_DE_MISSAO } from '../fonte/regras.js';
import { ESTADOS_DE_COMBATE } from '../fonte/combate.js';
import { SIGLAS_DE_PODER, indicesDaObra, acharNoBanco, mundoEhDaObra } from '../fonte/leitura.js';
import { lugarCombina } from '../fonte/mundo.js';
import { SITUACAO_DE_QUEM_ESTA_NO_SEQUITO, SITUACAO_DE_QUEM_SAIU_DA_HISTORIA } from '../fonte/campanha.js';

const SITUACOES_DE_ATALHO = [SITUACAO_DE_QUEM_ESTA_NO_SEQUITO, SITUACAO_DE_QUEM_SAIU_DA_HISTORIA];
import { normalizarNome, CATEGORIAS_MISSAO } from '../vendor/builder/fonte/motor.js';

// O atalho da campanha (fonte/campanha.js) sabe cumprir `flag` e `todas` de flags.
const TEXTOS_DE_CAPTURA = new Map();

function concluidoCumprivel(c) {
  if (!c) return false;
  if (Array.isArray(c)) return c.every(concluidoCumprivel);
  return Object.keys(c).every((k) => (k === 'flag' ? true : k === 'todas' ? concluidoCumprivel(c.todas) : false));
}

const VARS_TESTE = { dr: 5, intensity: 5, dia: 3, tier: 5, 'alvo.tier': 5, nivel: 2 };
const TIPOS_DE_EFEITO_DE_OPCAO = ['atributo', 'teste', 'tierMinimo', 'captura', 'afinidade', 'acao', 'exploracao', 'viagem', 'descanso', 'missao', 'defesa', 'regeneracao', 'recarga', 'fuga', 'derrota', 'clausula', 'tatuagem', 'joias', 'ressonancia', 'chantagem', 'convivio', 'primeiroEncontro', 'casa', 'lei'];
const ALCANCES = ['contractor', 'sequito', 'companions', 'talento'];
const ALVOS_DE_ACAO = ['inimigo', 'inimigos', 'aliado', 'aliados', 'proprio'];
const MODOS_DE_VIAGEM = ['portal', 'voltar', 'escolher7', 'calibracao', 'calibracao2'];
const CHAVES_DE_PESSOA = ['nome', 'obra', 'tierMin', 'tierMax', 'tag', 'papel', 'ativo', 'min', 'max', 'emCasa', 'foraDeCasa', 'traco', 'relacao', 'interesse', 'aniversario', 'ferida'];
const CHAVES_DE_DUPLA = ['outra', 'laco'];
// Vocabulário das tags de lugar (docs/mundos.md#tags-de-lugar).
export const TAGS_DE_LUGAR = ['cidade', 'povoado', 'mercado', 'taverna', 'lei', 'tecnologia', 'seguro', 'estrada', 'ermo', 'floresta', 'montanha', 'agua', 'ruinas', 'ceu-aberto', 'academia', 'treino', 'guilda', 'templo', 'sobrenatural', 'subterraneo', 'grimm', 'casa'];
const CHAVES_DE_PERSONAGENS = ['criaturas', 'subsDeCriaturas', 'padroesDeCriaturas', 'foraDosEncontros', 'subsForaDosEncontros', 'grupos', 'rotinas', 'elencoDaEpoca'];
const CHAVES_DE_BANCO = ['tierMin', 'tierMax', 'tag', 'obra', 'nome', 'tipo', 'grupo', 'sub', 'rotina'];

export function validar(dados) {
  const erros = [];
  const avisos = [];
  const info = [];
  const opcoes = new Map();
  for (const c of Object.values(dados.categorias)) for (const o of c.opcoes) opcoes.set(o.id, o);
  const acoes = dados.jogo.acoes.acoes;
  const genericos = dados.jogo.inimigos.inimigos;
  // Catalog Elements: pares de opostos e elemento dos inimigos genéricos.
  const elementos = (dados.jogo.elementos && dados.jogo.elementos.elementos) || {};
  for (const [id, e] of Object.entries(elementos)) {
    if (!elementos[e.oposto] || elementos[e.oposto].oposto !== id) erros.push('elementos.json: ' + id + ' tem oposto que não volta para ele.');
  }
  for (const [id, g] of Object.entries(genericos)) if (g.elemento && !elementos[g.elemento]) erros.push('inimigos.json: ' + id + ' tem elemento desconhecido "' + g.elemento + '".');
  const situacoes = dados.jogo.situacoes;
  const idsSit = new Set();
  const missoes = dados.jogo.missoes;
  const idsMissao = new Set(missoes.map((m) => m.id));
  const obrasConhecidas = new Set((dados.mundos.mundos || []).map((m) => normalizarNome(m[0])));
  const mapas = dados.jogo.mundos || [];
  const mapaPorId = new Map(mapas.map((m) => [m.id, m]));
  // dados/situacoes/obras/<id>.json usa o mapa dados/mundos/<id>.json.
  const mapaDoArquivo = (arquivo) => {
    const m = /\/obras\/([^/]+)\.json$/.exec(arquivo || '');
    return m ? mapaPorId.get(m[1]) || null : null;
  };
  const verLugar = (onde, spec, mapa) => {
    if (spec == null || spec === 'qualquer') return;
    const ids = typeof spec === 'string' ? [spec] : Array.isArray(spec) ? spec : spec.ids || [];
    if (ids.length) {
      if (!mapa) erros.push(onde + ': lugar por id ("' + ids.join('", "') + '") só serve em situação de obra com mapa.');
      else for (const id of ids) if (!mapa.lugares.some((l) => l.id === id)) erros.push(onde + ': o lugar "' + id + '" não existe no mapa ' + mapa.id + '.');
    }
    if (spec && typeof spec === 'object' && !Array.isArray(spec)) {
      for (const k of Object.keys(spec)) if (!['ids', 'tags', 'semTags'].includes(k)) erros.push(onde + ': campo de lugar desconhecido "' + k + '".');
      for (const t of (spec.tags || []).concat(spec.semTags || [])) if (!TAGS_DE_LUGAR.includes(t)) erros.push(onde + ': tag de lugar desconhecida "' + t + '".');
    }
  };
  const verPeriodo = (onde, v) => {
    if (v == null) return;
    for (const x of Array.isArray(v) ? v : [v]) if (!PERIODOS.includes(x)) erros.push(onde + ': período desconhecido "' + x + '" (use ' + PERIODOS.join(', ') + ').');
  };

  const expr = (onde, v) => {
    try {
      const n = calcularExpressao(v, VARS_TESTE);
      if (!Number.isFinite(n)) erros.push(onde + ': expressão não dá número (' + v + ').');
    } catch (e) {
      erros.push(onde + ': ' + e.message);
    }
  };
  const tierExpr = (onde, v) => {
    if (typeof v === 'string' && /^[XYZ]$/.test(v)) return;
    expr(onde, v);
  };
  const sigla = (onde, t) => {
    for (const x of Array.isArray(t) ? t : [t]) if (!SIGLAS_DE_PODER.includes(x)) erros.push(onde + ': tag desconhecida "' + x + '" (use as siglas: ' + SIGLAS_DE_PODER.join(', ') + ').');
  };
  const opcao = (onde, id) => {
    for (const x of Array.isArray(id) ? id : [id]) if (!opcoes.has(x)) erros.push(onde + ': opção desconhecida "' + x + '".');
  };
  const textos = (onde, t, temAlvo) => {
    for (const item of Array.isArray(t) ? t : t == null ? [] : [t]) {
      let p = item;
      if (item && typeof item === 'object') {
        if (typeof item.texto !== 'string') erros.push(onde + ': parágrafo condicional sem `texto`.');
        condicao(onde + ' (parágrafo condicional)', item.quando);
        if (item.fala != null) {
          if (typeof item.fala !== 'string' || !item.fala.trim()) erros.push(onde + ': fala sem quem fala.');
          else if (item.fala === 'alvo' && !temAlvo) erros.push(onde + ': fala do alvo numa situação sem alvo.');
          if (/^["“—-]/.test(item.texto || '')) avisos.push(onde + ': a fala já vem entre aspas na tela; tire as aspas ou o travessão do texto.');
        }
        p = item.texto;
      }
      for (const m of String(p).matchAll(/\{([^}]*)\}/g)) {
        if (!MARCADORES.includes(m[1])) erros.push(onde + ': marcador desconhecido {' + m[1] + '}.');
        else if (m[1].startsWith('alvo') && !temAlvo) avisos.push(onde + ': usa {' + m[1] + '} sem alvo na situação.');
      }
    }
  };

  function condicao(onde, c, { naSituacao = false } = {}) {
    percorrerCondicao(c, (k, v) => {
      if (!CHAVES_DE_CONDICAO.includes(k)) return erros.push(onde + ': condição desconhecida "' + k + '".');
      if (naSituacao && (k === 'alvo' || k === 'afinidade')) erros.push(onde + ': "' + k + '" não serve no `quando` da situação (o alvo ainda não foi sorteado). Use o campo `alvo` ou ponha a condição na escolha.');
      if (k === 'tem' || k === 'temAlguma') opcao(onde, v);
      if (k === 'quantidade') opcao(onde, v.id);
      if (k === 'categoria' && !dados.categorias[v.id]) erros.push(onde + ': categoria desconhecida "' + v.id + '".');
      if (k === 'origem') for (const o of Array.isArray(v) ? v : [v]) if (!opcoes.has(o.includes('/') ? o : 'origens/' + o)) erros.push(onde + ': origem desconhecida "' + o + '".');
      if (k === 'obra') for (const o of Array.isArray(v) ? v : [v]) if (!obrasConhecidas.has(normalizarNome(o)) && !indicesDaObra(dados, o).length) avisos.push(onde + ': obra "' + o + '" não está na lista de mundos nem no banco.');
      if (k === 'tag') sigla(onde, v);
      if (k === 'periodo') verPeriodo(onde, v);
      if (k === 'lugar') verLugar(onde, v, null);
      if (k === 'companion' && typeof v === 'object') {
        for (const kk of Object.keys(v)) if (!CHAVES_DE_PESSOA.includes(kk)) erros.push(onde + ': filtro de companion desconhecido "' + kk + '".');
        if (v.tag) sigla(onde, v.tag);
        for (const n of v.nome ? (Array.isArray(v.nome) ? v.nome : [v.nome]) : []) if (!acharNoBanco(dados, n, v.obra)) avisos.push(onde + ': companion "' + n + '" não está no banco.');
      }
      if (k === 'naBuild') for (const n of Array.isArray(v) ? v : [v]) if (typeof n !== 'string' || !acharNoBanco(dados, n)) erros.push(onde + ': naBuild pede o nome de alguém do banco ("' + n + '").');
      if (k === 'evento') for (const id of Array.isArray(v) ? v : [v]) if (!todosOsEventos.has(id)) erros.push(onde + ': evento desconhecido "' + id + '".');
      if (k === 'reputacao' && !todasAsFaccoes.has(v.faccao)) erros.push(onde + ': facção desconhecida "' + v.faccao + '".');
      if (k === 'fato' && (!v || !TIPOS_DE_FATO[v.tipo])) erros.push(onde + ': condição fato precisa de um `tipo` conhecido (' + Object.keys(TIPOS_DE_FATO).join(', ') + ').');
      if (k === 'memoriaDoAlvo') for (const kk of Object.keys(v || {})) if (!['conhecido', 'ajudas', 'ofensas', 'promessasQuebradas'].includes(kk)) erros.push(onde + ': memoriaDoAlvo não conhece "' + kk + '".');
      if (k === 'promessa' && typeof v === 'object' && v.estado && !['aberta', 'cumprida', 'quebrada'].includes(v.estado)) erros.push(onde + ': promessa.estado é aberta, cumprida ou quebrada.');
      if (k === 'missaoAtiva' || k === 'missaoConcluida') for (const id of Array.isArray(v) ? v : [v]) if (!idsMissao.has(id)) erros.push(onde + ': missão desconhecida "' + id + '".');
    });
  }

  function inimigos(onde, lista, temAlvo) {
    if (!Array.isArray(lista) || !lista.length) return erros.push(onde + ': combate sem inimigos.');
    for (const s of lista) {
      if (s === 'alvo' || s.alvo) {
        if (!temAlvo) erros.push(onde + ': inimigo "alvo" numa situação sem alvo.');
        for (const a of s.acoes || []) if (!acoes[a]) erros.push(onde + ': ação desconhecida "' + a + '".');
        continue;
      }
      if (s.banco) {
        for (const k of Object.keys(s.banco)) if (!CHAVES_DE_BANCO.includes(k)) erros.push(onde + ': filtro de banco desconhecido "' + k + '".');
        if (s.banco.tierMin != null) tierExpr(onde, s.banco.tierMin);
        if (s.banco.tierMax != null) tierExpr(onde, s.banco.tierMax);
        continue;
      }
      if (s.inimigo && !genericos[s.inimigo]) erros.push(onde + ': inimigo genérico desconhecido "' + s.inimigo + '".');
      if (!s.inimigo && !s.nome) erros.push(onde + ': inimigo sem `inimigo`, `nome`, `banco` ou "alvo".');
      if (s.tier != null) tierExpr(onde, s.tier);
      if (s.tags) sigla(onde, s.tags);
      for (const a of s.acoes || []) if (!acoes[a]) erros.push(onde + ': ação desconhecida "' + a + '".');
      if (s.quantidade != null && !/^\d+(\s*-\s*\d+)?$/.test(String(s.quantidade))) erros.push(onde + ': quantidade inválida "' + s.quantidade + '" (use 2 ou "1-3").');
    }
  }

  const seguires = [];
  const consequencias = [];
  function ramo(onde, r, temAlvo, sit) {
    if (!r) return;
    if (typeof r !== 'object' || Array.isArray(r)) return erros.push(onde + ': o ramo tem de ser um objeto { texto, efeitos, seguir }.');
    textos(onde, r.texto, temAlvo);
    if (r.seguir) seguires.push([onde, r.seguir]);
    for (const ef of r.efeitos || []) {
      const ks = Object.keys(ef);
      if (ks.length !== 1) {
        erros.push(onde + ': cada efeito tem uma chave só (' + ks.join(', ') + ').');
        continue;
      }
      const [k] = ks;
      const v = ef[k];
      if (!TIPOS_DE_EFEITO.includes(k)) {
        erros.push(onde + ': efeito desconhecido "' + k + '".');
        continue;
      }
      if (['creditos', 'curar', 'dano', 'xp', 'tempo'].includes(k)) expr(onde + ' (' + k + ')', v);
      if (k === 'afinidade') {
        const spec = typeof v === 'object' ? v : { valor: v };
        expr(onde + ' (afinidade)', spec.valor);
        if (!spec.nome && !temAlvo) erros.push(onde + ': afinidade sem alvo e sem nome.');
        if (spec.nome && !acharNoBanco(dados, spec.nome, spec.obra)) avisos.push(onde + ': "' + spec.nome + '" não está no banco.');
      }
      if (k === 'relacao') {
        const { quem = 'companion', ...mud } = v || {};
        if (!QUEM_DA_RELACAO.includes(quem)) erros.push(onde + ': relacao.quem tem de ser ' + QUEM_DA_RELACAO.join(', ') + '.');
        if (quem !== 'sequito' && !(sit && (quem === 'companion2' ? sit.dupla : sit.companion || sit.dupla))) erros.push(onde + ': relacao com ' + quem + ' numa situação sem esse campo.');
        // Romance só em cena que já pede romance (e, portanto, gente adulta pela regra de idade, com o romance ligado).
        const pedeRomance = !!(sit && sit.companion && sit.companion.relacao && sit.companion.relacao.romance && sit.companion.relacao.romance.min > 0);
        if ('romance' in mud && !(pedeRomance && quem === 'companion')) erros.push(onde + ': relacao romance só em cena cuja companion pede romance mínimo (companion.relacao.romance.min).');
        for (const [d, n] of Object.entries(mud)) if (!DIMENSOES.includes(d) || typeof n !== 'number') erros.push(onde + ': relacao "' + d + '" inválida (dimensões: amizade, confianca, respeito, lealdade, rivalidade, romance; valor numérico).');
      }
      if (k === 'lembrar') {
        const spec = typeof v === 'string' ? { texto: v } : v || {};
        if (!spec.texto) erros.push(onde + ': lembrar precisa de texto.');
        else textos(onde + ' (lembrar)', spec.texto, temAlvo);
        if (spec.tipo && !TIPOS_DE_FATO[spec.tipo]) erros.push(onde + ': tipo de fato desconhecido "' + spec.tipo + '" (' + Object.keys(TIPOS_DE_FATO).join(', ') + ').');
        if (spec.pessoa && typeof spec.pessoa === 'string' && !QUEM_DA_MEMORIA.includes(spec.pessoa)) erros.push(onde + ': lembrar.pessoa é ' + QUEM_DA_MEMORIA.join(', ') + ' ou { nome, obra }.');
        if (spec.pessoa === 'alvo' && !temAlvo) erros.push(onde + ': lembrar.pessoa "alvo" numa situação sem alvo.');
        if (spec.pessoa === 'companion' && !(sit && (sit.companion || sit.dupla))) erros.push(onde + ': lembrar.pessoa "companion" numa situação sem companion.');
        if (spec.chave != null && !/^[a-z0-9:-]+$/.test(spec.chave)) erros.push(onde + ': chave do fato só com minúsculas, números, hífen e dois-pontos.');
        if (spec.peso != null && ![1, 2, 3].includes(spec.peso)) erros.push(onde + ': peso do fato é 1, 2 ou 3.');
      }
      if (k === 'consequencia') {
        if (!v || !v.situacao) erros.push(onde + ': consequencia precisa de `situacao`.');
        else consequencias.push([onde, v.situacao]);
        if (v && v.motivo) textos(onde + ' (motivo)', v.motivo, temAlvo);
        if (v && v.dias != null && typeof v.dias === 'object' && (v.dias.min == null || v.dias.max == null)) erros.push(onde + ': consequencia.dias é número ou { min, max }.');
        if (v && v.validade != null && !(v.validade >= 1)) erros.push(onde + ': consequencia.validade é um número de dias (1 ou mais).');
      }
      if (k === 'promessa') {
        if (!v || !v.chave || !v.texto) erros.push(onde + ': promessa precisa de `chave` e `texto`.');
        if (v && v.pessoa === 'alvo' && !temAlvo) erros.push(onde + ': promessa.pessoa "alvo" numa situação sem alvo.');
        if (v && v.prazo != null && !(v.prazo >= 1)) erros.push(onde + ': promessa.prazo é um número de dias.');
      }
      if (k === 'cumprirPromessa' && typeof v !== 'string') erros.push(onde + ': cumprirPromessa é a chave da promessa.');
      if (k === 'descobrir' && typeof v !== 'string') erros.push(onde + ': descobrir é "qualquer" ou o id de um lugar escondido.');
      if (k === 'laco') {
        if (!(sit && sit.dupla)) erros.push(onde + ': laco só serve em situação com `dupla`.');
        for (const [d, n] of Object.entries(v || {})) if (!['amizade', 'rivalidade'].includes(d) || typeof n !== 'number') erros.push(onde + ': laco "' + d + '" inválido (amizade ou rivalidade, valor numérico).');
      }
      if (k === 'capturar' && v === 'alvo' && !temAlvo) erros.push(onde + ': capturar "alvo" numa situação sem alvo.');
      if (k === 'missao' && !idsMissao.has(v)) erros.push(onde + ': missão desconhecida "' + v + '".');
      if (k === 'reputacao') {
        if (!v || !todasAsFaccoes.has(v.faccao)) erros.push(onde + ': reputação com facção desconhecida "' + (v && v.faccao) + '".');
        else expr(onde + ' (reputacao)', v.valor);
      }
      if (k === 'flag' && typeof v !== 'string' && !(v && v.nome)) erros.push(onde + ': flag precisa de nome.');
      if (k === 'concluirCapitulo' && !(sit && SITUACOES_DE_ATALHO.includes(sit.id))) erros.push(onde + ': concluirCapitulo só serve nas cenas de atalho da campanha (' + SITUACOES_DE_ATALHO.join(', ') + ').');
      if (k === 'combate') {
        inimigos(onde + ' (combate)', v.inimigos, temAlvo);
        // Morte nunca sem saída: luta letal tem de deixar fugir (docs/design.md#morte-e-garantia).
        if (v.letal && v.podeFugir === false) erros.push(onde + ': luta letal sem fuga.');
        if (v.letal != null && typeof v.letal !== 'boolean') erros.push(onde + ': letal é true ou false.');
        if (v.letal && v.amistoso) erros.push(onde + ': luta amistosa não pode ser letal.');
        for (const f of ['vitoria', 'derrota', 'fuga', 'captura']) ramo(onde + ' → ' + f, v[f], temAlvo, sit);
        // Texto de captura copiado de outra cena quase sempre fala da pessoa errada.
        if (v.captura && v.captura.texto && sit && sit.alvo) {
          const t = JSON.stringify(v.captura.texto);
          const outro = TEXTOS_DE_CAPTURA.get(t);
          if (outro && outro !== sit.id) erros.push(onde + ': texto de captura igual ao de "' + outro + '"; escreva um próprio para ' + (sit.alvo.nome || 'o alvo') + '.');
          else TEXTOS_DE_CAPTURA.set(t, sit.id);
        }
      }
      if (k === 'xp' || k === 'creditos') {
        try {
          const n = calcularExpressao(v, VARS_TESTE);
          if (k === 'creditos' && Math.abs(n) > 60) avisos.push(onde + ': ' + n + ' créditos num DR 5 é muito para uma situação. As missões são a fonte principal de créditos.');
        } catch (e) {
          /* já registrado */
        }
      }
    }
  }

  // Mapas e campanhas (antes das situações, para saber quais capítulos existem)
  const capitulosCitados = new Set(SITUACOES_DE_ATALHO);
  const idsDeMapa = new Set();
  const todasAsFaccoes = new Set();
  const todosOsEventos = new Set();
  for (const m of mapas) {
    const onde = m.arquivo;
    if (!m.id) erros.push(onde + ': mapa sem id.');
    if (idsDeMapa.has(m.id)) erros.push(onde + ': id de mapa repetido.');
    idsDeMapa.add(m.id);
    if (!m.generico && !m.obra) erros.push(onde + ': mapa sem `obra` (ou marque `generico`).');
    if (m.foraDaLista) {
      const f = m.foraDaLista;
      if (!Number.isInteger(f.dr) || f.dr < 1 || f.dr > 10) erros.push(onde + ': foraDaLista.dr tem de ser um inteiro de 1 a 10.');
      if (!f.fonte) erros.push(onde + ': foraDaLista sem fonte do DR (a tabela não oficial).');
      if (obrasConhecidas.has(normalizarNome(m.obra))) erros.push(onde + ': "' + m.obra + '" está na lista oficial; foraDaLista é só para mundo fora dela.');
    }
    if (m.obra && !obrasConhecidas.has(normalizarNome(m.obra)) && !indicesDaObra(dados, m.obra).length) avisos.push(onde + ': obra "' + m.obra + '" não está na lista de mundos nem no banco.');
    if (!Array.isArray(m.lugares) || !m.lugares.length) {
      erros.push(onde + ': mapa sem lugares.');
      continue;
    }
    const idsL = new Set();
    for (const l of m.lugares) {
      if (!l.id || !/^[a-z0-9-]+$/.test(l.id)) erros.push(onde + ': lugar com id inválido "' + l.id + '".');
      if (idsL.has(l.id)) erros.push(onde + ': lugar repetido "' + l.id + '".');
      idsL.add(l.id);
      if (!l.nome || !l.descricao) erros.push(onde + ' › ' + l.id + ': lugar sem nome ou descrição.');
      for (const t of l.tags || []) if (!TAGS_DE_LUGAR.includes(t)) erros.push(onde + ' › ' + l.id + ': tag de lugar desconhecida "' + t + '".');
      if (l.calmo) textos(onde + ' › ' + l.id + ' (calmo)', l.calmo, false);
    }
    if (m.lugares.filter((l) => l.inicio).length > 1) erros.push(onde + ': mais de um lugar com `inicio`.');
    if (m.moeda && (typeof m.moeda.formato !== 'string' || !m.moeda.formato.includes('{v}') || !(m.moeda.porDolar > 0))) erros.push(onde + ': `moeda` precisa de `formato` com {v} e `porDolar` maior que zero.');
    if (!m.generico && !m.moeda) avisos.push(onde + ': mapa sem `moeda` (o salário aparece em dólares).');
    // Identidade visual do mundo na tela (docs/mundos.md#tema).
    if (m.tema) {
      for (const k of Object.keys(m.tema)) if (!['destaque', 'segunda', 'clima'].includes(k)) erros.push(onde + ': tema só tem destaque, segunda e clima.');
      for (const k of ['destaque', 'segunda']) if (m.tema[k] != null && !/^#[0-9a-fA-F]{6}$/.test(m.tema[k])) erros.push(onde + ': tema.' + k + ' é uma cor #rrggbb.');
      if (m.tema.clima != null && typeof m.tema.clima !== 'string') erros.push(onde + ': tema.clima é uma frase curta.');
    }
    for (const [id, def] of Object.entries(m.inimigos || {})) {
      if (!genericos[id]) erros.push(onde + ': inimigo local "' + id + '" não existe em inimigos.json.');
      if (def.tags) sigla(onde + ' › inimigos › ' + id, def.tags);
      if (def.tier != null) tierExpr(onde + ' › inimigos › ' + id, def.tier);
    }
    const pers = m.personagens || {};
    for (const k of Object.keys(pers)) if (!CHAVES_DE_PERSONAGENS.includes(k)) erros.push(onde + ': campo de personagens desconhecido "' + k + '".');
    const nomes = (pers.criaturas || []).concat(pers.foraDosEncontros || [], ...Object.values(pers.grupos || {}));
    for (const n of nomes) if (m.obra && !acharNoBanco(dados, n, m.obra)) avisos.push(onde + ': "' + n + '" não está no banco.');
    // Rotinas: pessoa do banco, período válido e lugar do mapa.
    for (const e of pers.elencoDaEpoca || []) {
      if (!Array.isArray(e.nomes) || !e.nomes.length) erros.push(onde + ' › elencoDaEpoca: sem nomes.');
      for (const n of e.nomes || []) if (!acharNoBanco(dados, n, m.obra)) erros.push(onde + ' › elencoDaEpoca: "' + n + '" não está no banco.');
    }
    for (const [n, r] of Object.entries(pers.rotinas || {})) {
      if (!acharNoBanco(dados, n, m.obra)) erros.push(onde + ' › rotina: "' + n + '" não está no banco.');
      for (const [per, l] of Object.entries(r)) {
        if (!PERIODOS.includes(per)) erros.push(onde + ' › rotina de ' + n + ': período desconhecido "' + per + '".');
        if (!idsL.has(l)) erros.push(onde + ' › rotina de ' + n + ': lugar "' + l + '" não existe no mapa.');
      }
    }
    // Facções e eventos do calendário (docs/mundos.md).
    const fac = m.faccoes || {};
    for (const [id, f] of Object.entries(fac)) {
      todasAsFaccoes.add(id);
      const of = onde + ' › facção ' + id;
      if (!f.nome) erros.push(of + ': sem nome.');
      if (f.grupo && !(pers.grupos || {})[f.grupo]) erros.push(of + ': grupo "' + f.grupo + '" não existe em personagens.grupos.');
      for (const r of f.rivais || []) if (!fac[r]) erros.push(of + ': rival "' + r + '" não é facção deste mundo.');
      for (const n of f.nomes || []) if (!acharNoBanco(dados, n, m.obra)) erros.push(of + ': "' + n + '" não está no banco.');
    }
    for (const ev of m.eventos || []) {
      const oe = onde + ' › evento ' + ev.id;
      todosOsEventos.add(ev.id);
      if (!ev.id || !ev.nome) erros.push(oe + ': evento sem id ou nome.');
      const d = ev.dias || {};
      if (!(d.semana >= 1 && d.semana <= 7) && !(d.cada > 0)) erros.push(oe + ': `dias` precisa de `semana` (1 a 7) ou `cada`.');
      if (typeof ev.lugar === 'string' && !idsL.has(ev.lugar)) erros.push(oe + ': lugar "' + ev.lugar + '" não existe no mapa.');
      if (ev.lugar && typeof ev.lugar === 'object') for (const t of ev.lugar.tags || []) if (!TAGS_DE_LUGAR.includes(t)) erros.push(oe + ': tag desconhecida "' + t + '".');
    }
    for (const c of m.campanhas || []) {
      const oc = onde + ' › ' + c.id;
      if (!c.id || !c.titulo) erros.push(oc + ': campanha sem id ou título.');
      condicao(oc, c.quando, { naSituacao: true });
      if (!Array.isArray(c.capitulos) || !c.capitulos.length) erros.push(oc + ': campanha sem capítulos.');
      if ((c.capitulos || []).length && c.capitulos[c.capitulos.length - 1].quando) erros.push(oc + ': o último capítulo não pode ter `quando` (a campanha acabaria sem clímax); use rotas antes dele.');
      const idsDosFins = new Set();
      for (const f of c.fins || []) {
        const of = oc + ' › final ' + (f.id || '?');
        if (!f.id || !/^[a-z0-9-]+$/.test(f.id) || idsDosFins.has(f.id)) erros.push(of + ': final sem id, com id inválido ou repetido.');
        idsDosFins.add(f.id);
        if (!f.titulo || !f.texto) erros.push(of + ': final sem título ou texto.');
        textos(of, f.texto, false);
        if (f.quando) condicao(of, f.quando, { naSituacao: true });
      }
      if ((c.fins || []).length && !c.fim && c.fins.every((f) => f.quando)) erros.push(oc + ': com `fins`, ponha `fim` ou um final sem `quando` (senão pode não haver final nenhum).');
      (c.capitulos || []).forEach((cap, i) => {
        const ocap = oc + ' › capítulo ' + (i + 1);
        if (!cap.titulo || !cap.objetivo) erros.push(ocap + ': sem título ou objetivo.');
        textos(ocap, cap.objetivo, false);
        verLugar(ocap, cap.lugar, m);
        verPeriodo(ocap, cap.periodo);
        if (cap.quando) condicao(ocap + ' › quando', cap.quando, { naSituacao: true });
        if (!cap.concluido) erros.push(ocap + ': sem `concluido` (a campanha nunca sairia daqui).');
        condicao(ocap, cap.concluido);
        if (!Array.isArray(cap.situacoes) || !cap.situacoes.length) erros.push(ocap + ': sem situações.');
        for (const id of cap.situacoes || []) {
          capitulosCitados.add(id);
          const sit = situacoes.find((x) => x.id === id);
          if (!sit) erros.push(ocap + ': situação desconhecida "' + id + '".');
          // Pessoa com nome pode já estar na build: o atalho cumpre o `concluido`, que tem de ser de flag.
          else if (sit.alvo && sit.alvo.nome && !sit.alvo.banco && !concluidoCumprivel(cap.concluido)) erros.push(ocap + ': a situação ' + id + ' pede ' + sit.alvo.nome + ', e o atalho (para quem já está na build) só cumpre `concluido` de flag.');
          else if (sit.periodo && cap.periodo && JSON.stringify([].concat(sit.periodo)) !== JSON.stringify([].concat(cap.periodo))) avisos.push(ocap + ': o período do capítulo e o da situação ' + id + ' não batem.');
        }
      });
    }
  }
  if (!mapas.some((m) => m.generico)) erros.push('Falta o mapa genérico (dados/mundos/generico.json).');

  // Situações
  for (const s of situacoes) {
    const onde = s.arquivo + ' › ' + (s.idLocal || '?');
    if (!s.idLocal || !/^[a-z0-9-]+$/.test(s.idLocal)) erros.push(onde + ': id local tem de ser minúsculo, com letras, números e hífen.');
    if (idsSit.has(s.id)) erros.push(onde + ': id repetido.');
    idsSit.add(s.id);
    if (!s.titulo) erros.push(onde + ': sem título.');
    if (s.categoria != null && !CATEGORIAS_DE_SITUACAO[s.categoria]) erros.push(onde + ': categoria desconhecida "' + s.categoria + '" (' + Object.keys(CATEGORIAS_DE_SITUACAO).join(', ') + ').');
    if (s.raro != null && typeof s.raro !== 'boolean') erros.push(onde + ': raro é true ou false.');
    if (!s.texto) erros.push(onde + ': sem texto.');
    if (!Array.isArray(s.escolhas) || !s.escolhas.length) {
      erros.push(onde + ': sem escolhas.');
      continue;
    }
    const temAlvo = !!s.alvo;
    textos(onde + ' (título)', s.titulo, temAlvo);
    textos(onde, s.texto, temAlvo);
    condicao(onde, s.quando, { naSituacao: true });
    if (s.alvo) {
      const a = s.alvo;
      if (a.banco) {
        for (const k of Object.keys(a.banco)) if (!CHAVES_DE_BANCO.includes(k)) erros.push(onde + ': filtro de banco desconhecido "' + k + '".');
        if (a.banco.tierMin != null) tierExpr(onde, a.banco.tierMin);
        if (a.banco.tierMax != null) tierExpr(onde, a.banco.tierMax);
        if (a.banco.tag) sigla(onde, a.banco.tag);
        if (a.banco.tipo && !['pessoa', 'criatura', 'qualquer'].includes(a.banco.tipo)) erros.push(onde + ': tipo de alvo desconhecido "' + a.banco.tipo + '" (pessoa, criatura ou qualquer).');
        if (a.banco.grupo) {
          // Situação de obra: o mapa do arquivo; geral com `quando.obra`: o mapa dessa obra.
          const obraDoQuando = s.quando && typeof s.quando.obra === 'string' ? normalizarNome(s.quando.obra) : '';
          const mapa = mapaDoArquivo(s.arquivo) || mapas.find((m) => m.obra && normalizarNome(m.obra) === obraDoQuando) || null;
          const grupos = (mapa && mapa.personagens && mapa.personagens.grupos) || {};
          for (const g of Array.isArray(a.banco.grupo) ? a.banco.grupo : [a.banco.grupo]) if (!grupos[g]) erros.push(onde + ': grupo "' + g + '" não existe no mapa do mundo (personagens.grupos).');
        }
      } else if (a.nome) {
        if (!acharNoBanco(dados, a.nome, a.obra)) erros.push(onde + ': alvo "' + a.nome + '" não está no banco.');
      } else if (!a.relacao) erros.push(onde + ': alvo precisa de `banco`, `nome` ou `relacao`.');
    }
    if (s.dupla) {
      for (const k of Object.keys(s.dupla)) if (!CHAVES_DE_DUPLA.includes(k)) erros.push(onde + ': campo de dupla desconhecido "' + k + '".');
      for (const k of Object.keys(s.dupla.outra || {})) if (!CHAVES_DE_PESSOA.includes(k)) erros.push(onde + ': filtro de dupla.outra desconhecido "' + k + '".');
      for (const k of Object.keys(s.dupla.laco || {})) if (!['amizade', 'rivalidade'].includes(k)) erros.push(onde + ': dupla.laco só olha amizade e rivalidade.');
    }
    if (JSON.stringify([s.titulo, s.texto, s.escolhas]).includes('{companion2') && !s.dupla) erros.push(onde + ': usa {companion2} sem `dupla`.');
    for (const filtro of [s.companion, s.dupla && s.dupla.outra]) {
      for (const t of [].concat((filtro && filtro.interesse) || [])) if (!((dados.jogo.personalidades || {}).interesses || {})[t]) erros.push(onde + ': interesse desconhecido "' + t + '".');
      for (const t of [].concat((filtro && filtro.traco) || [])) if (!((dados.jogo.personalidades || {}).tracos || {})[t]) erros.push(onde + ': traço desconhecido "' + t + '".');
    }
    if (s.companion) {
      for (const k of Object.keys(s.companion)) if (!CHAVES_DE_PESSOA.includes(k)) erros.push(onde + ': filtro de companion desconhecido "' + k + '".');
      if (s.companion.tag) sigla(onde, s.companion.tag);
    }
    // Coerência: onde e quando.
    const mapaDaSit = mapaDoArquivo(s.arquivo);
    const ehDeObra = /\/obras\//.test(s.arquivo || '');
    if (s.lugar === undefined && !ehDeObra) erros.push(onde + ': falta `lugar`. Diga onde a cena faz sentido (tags do lugar) ou escreva "qualquer".');
    if (s.lugar === undefined && ehDeObra && mapaDaSit) erros.push(onde + ': falta `lugar`. Use um lugar do mapa ' + mapaDaSit.id + ' (ou "qualquer").');
    verLugar(onde, s.lugar, mapaDaSit);
    verPeriodo(onde, s.periodo);
    // {companion.obra} fala da casa da companion: a cena tem de dizer se ela está em casa ou não.
    const tudo = JSON.stringify([s.titulo, s.texto, s.escolhas]);
    if (tudo.includes('{companion.obra}') && !(s.companion && (s.companion.emCasa != null || s.companion.foraDeCasa != null))) {
      erros.push(onde + ': usa {companion.obra} sem dizer se a companion está em casa (companion.emCasa ou companion.foraDeCasa).');
    }
    // Origem com corpo (Possess, Substitute): a cena tem de dizer se o corpo é deste mundo.
    percorrerCondicao(s.quando, (k, v) => {
      if (k !== 'origem') return;
      const vs = Array.isArray(v) ? v : [v];
      if (vs.some((x) => /possess|substitute/.test(x)) && !tudo.includes('corpoDaObra') && !JSON.stringify(s.quando).includes('corpoDaObra')) {
        erros.push(onde + ': cena para Possess ou Substitute sem `corpoDaObra` (o corpo é deste mundo ou não?).');
      }
    });
    if (s.capitulo && !capitulosCitados.has(s.id)) erros.push(onde + ': marcada como `capitulo`, mas nenhuma campanha a usa (nunca vai aparecer).');
    if (!s.escolhas.some((e) => !e.quando)) erros.push(onde + ': toda escolha tem condição; deixe pelo menos uma sem `quando`, para nunca travar.');
    s.escolhas.forEach((e, i) => {
      const oe = onde + ' › escolha ' + (i + 1);
      if (!e.texto) erros.push(oe + ': sem texto.');
      textos(oe, e.texto, temAlvo);
      condicao(oe, e.quando);
      if (e.teste) {
        if (!TIPOS_DE_TESTE[e.teste.tipo]) erros.push(oe + ': tipo de teste desconhecido "' + e.teste.tipo + '".');
        if (e.teste.abordagem != null) {
          if (!((dados.jogo.personalidades || {}).abordagens || {})[e.teste.abordagem]) erros.push(oe + ': abordagem desconhecida "' + e.teste.abordagem + '".');
          if (!s.alvo) erros.push(oe + ': abordagem de persuasão pede uma situação com alvo.');
        }
        // Teste de base tier com número fixo fica fácil demais num DR alto e impossível num baixo.
        if (TIPOS_DE_TESTE[e.teste.tipo] && TIPOS_DE_TESTE[e.teste.tipo].base === 'tier' && typeof e.teste.dificuldade === 'number') {
          erros.push(oe + ': teste de ' + e.teste.tipo + ' usa a escala de tier; escreva a dificuldade com dr ou alvo.tier ("dr - 1", "dr", "alvo.tier"), não um número fixo.');
        }
        expr(oe + ' (dificuldade)', e.teste.dificuldade);
        if (!e.sucesso && !e.falha) erros.push(oe + ': teste sem `sucesso` nem `falha`.');
        if (e.resultado) erros.push(oe + ': com teste, use `sucesso` e `falha`, não `resultado`.');
        ramo(oe + ' › sucesso', e.sucesso, temAlvo, s);
        ramo(oe + ' › falha', e.falha, temAlvo, s);
      } else {
        if (!e.resultado) erros.push(oe + ': sem `resultado` (ou `teste` com `sucesso` e `falha`).');
        if (e.sucesso || e.falha) erros.push(oe + ': `sucesso` e `falha` só servem com `teste`.');
        ramo(oe + ' › resultado', e.resultado, temAlvo, s);
      }
    });
  }
  for (const [onde, id] of seguires) if (!idsSit.has(id)) erros.push(onde + ': `seguir` aponta para uma situação que não existe: ' + id + '.');
  for (const [onde, id] of consequencias) {
    const alvoSit = situacoes.find((x) => x.id === id);
    if (!alvoSit) erros.push(onde + ': `consequencia` aponta para uma situação que não existe: ' + id + '.');
    else if (!alvoSit.encadeada) erros.push(onde + ': a situação da consequência (' + id + ') tem de ser `encadeada`, para só aparecer quando a consequência chegar.');
  }

  // Cobertura: quanta coisa pode acontecer em cada lugar de cada mapa (sem contar condições).
  for (const m of mapas) {
    for (const l of m.lugares || []) {
      const n = situacoes.filter((x) => {
        if (x.capitulo || x.encadeada) return false;
        const obraDaSit = mapaDoArquivo(x.arquivo);
        if (/\/obras\//.test(x.arquivo || '') && obraDaSit !== m) return false;
        return lugarCombina(x.lugar, l);
      }).length;
      if (n < 3) avisos.push(m.arquivo + ' › ' + l.id + ': só ' + n + ' situação(ões) podem acontecer aqui.');
      else info.push(m.id + ' › ' + l.id + ': ' + n + ' situações.');
    }
  }

  // Missões
  const vistosM = new Set();
  for (const m of missoes) {
    const onde = m.arquivo + ' › ' + m.id;
    if (vistosM.has(m.id)) erros.push(onde + ': id repetido.');
    vistosM.add(m.id);
    if (!ESCOPOS.includes(m.escopo)) erros.push(onde + ': escopo tem de ser ' + ESCOPOS.join(', ') + '.');
    if (m.categoria && !CATEGORIAS_MISSAO.includes(m.categoria)) erros.push(onde + ': categoria tem de ser uma de ' + CATEGORIAS_MISSAO.join(', ') + '.');
    expr(onde + ' (recompensa)', m.recompensa);
    textos(onde, m.descricao, false);
    condicao(onde, m.quando, { naSituacao: true });
    if (!m.objetivos || !m.objetivos.length) erros.push(onde + ': sem objetivos.');
    for (const o of m.objetivos || []) {
      if (!TIPOS_DE_OBJETIVO.includes(o.tipo)) erros.push(onde + ': objetivo desconhecido "' + o.tipo + '".');
      if (o.tipo === 'teste' && o.filtro && o.filtro.tipo && !TIPOS_DE_TESTE[o.filtro.tipo]) erros.push(onde + ': tipo de teste desconhecido "' + o.filtro.tipo + '".');
      if (o.tipo === 'flag' && !o.flag) erros.push(onde + ': objetivo de flag sem `flag`.');
      if (o.tipo === 'situacao' && o.filtro && o.filtro.id && !idsSit.has(o.filtro.id)) erros.push(onde + ': situação desconhecida "' + o.filtro.id + '".');
    }
    // Condições e item (docs/situacoes.md#missões).
    for (const c of m.condicoes || []) if (!CONDICOES_DE_MISSAO[c]) erros.push(onde + ': condição desconhecida "' + c + '".');
    if ((m.condicoes || []).includes('semRastro') && (m.objetivos || []).some((o) => o.tipo === 'capturar')) erros.push(onde + ': Leave no trace com objetivo de capturar não tem como cumprir.');
    if ((m.condicoes || []).includes('sozinho') && (m.condicoes || []).includes('semEnvolvimento')) erros.push(onde + ': sozinho e semEnvolvimento se anulam.');
    if (m.item) {
      if (m.item.tipo === 'perk') {
        const cat = String(m.item.id || '').split('/')[0];
        if (!((dados.categorias[cat] && dados.categorias[cat].opcoes) || []).some((o) => o.id === m.item.id)) erros.push(onde + ': item desconhecido "' + m.item.id + '".');
      } else if (m.item.tipo !== 'companion') erros.push(onde + ': item tem de ser perk ou companion.');
    }
    if (!m.prazoDias && !(m.condicoes || []).length) avisos.push(onde + ': toda missão tem pelo menos uma condição; sem prazo nem condição, vale o prazo padrão de 7 dias.');
  }
  const categoriasUsadas = new Set(missoes.map((m) => m.categoria || 'Other'));
  const faltam = CATEGORIAS_MISSAO.filter((c) => !categoriasUsadas.has(c));
  if (faltam.length) info.push('Categorias de missão sem modelo: ' + faltam.join(', ') + '.');

  // Serviços dos lugares (dados/servicos.json)
  const EFEITOS_DE_SERVICO = ['curar', 'treino', 'presente', 'mover', 'portal', 'equipamento'];
  const vistosS = new Set();
  for (const sv of dados.jogo.servicos || []) {
    const onde = 'servicos.json › ' + sv.id;
    if (vistosS.has(sv.id)) erros.push(onde + ': id repetido.');
    vistosS.add(sv.id);
    if (!['salario', 'creditos'].includes(sv.moeda)) erros.push(onde + ': moeda tem de ser salario ou creditos.');
    expr(onde + ' (preco)', sv.preco);
    for (const k of Object.keys(sv.efeito || {})) if (!EFEITOS_DE_SERVICO.includes(k)) erros.push(onde + ': efeito desconhecido "' + k + '".');
    if (!Object.keys(sv.efeito || {}).length) erros.push(onde + ': sem efeito.');
    for (const t of (sv.lugar && sv.lugar.tags) || []) if (!TAGS_DE_LUGAR.includes(t)) erros.push(onde + ': tag de lugar desconhecida "' + t + '".');
  }

  // Personalidades: traço conhecido e pessoa que existe no banco.
  const pers = dados.jogo.personalidades || { tracos: {}, pessoas: [] };
  for (const p of pers.pessoas || []) {
    const onde = 'personalidades.json › ' + p.nome;
    for (const t of p.tracos || []) if (!pers.tracos[t]) erros.push(onde + ': traço desconhecido "' + t + '".');
    for (const t of p.interesses || []) if (!(pers.interesses || {})[t]) erros.push(onde + ': interesse desconhecido "' + t + '".');
    if (p.aniversario != null && !/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(p.aniversario)) erros.push(onde + ': aniversário no formato MM-DD.');
    if (!acharNoBanco(dados, p.nome, p.obra)) erros.push(onde + ': não está no banco de personagens (' + p.obra + ').');
  }
  for (const [id, ab] of Object.entries(pers.abordagens || {})) for (const t of Object.keys(ab.tracos || {})) if (!pers.tracos[t]) erros.push('personalidades.json › abordagens.' + id + ': traço desconhecido "' + t + '".');
  // Conquistas: id único e faixas sobre chaves do placar.
  const idsDeConquista = new Set();
  for (const c of (dados.jogo.conquistas && dados.jogo.conquistas.conquistas) || []) {
    const onde = 'conquistas.json › ' + c.id;
    if (idsDeConquista.has(c.id)) erros.push(onde + ': id repetido.');
    idsDeConquista.add(c.id);
    if (!c.nome || !c.descricao) erros.push(onde + ': falta nome ou descrição.');
    for (const [k, f] of Object.entries(c.placar || {})) {
      if (!CHAVES_DO_PLACAR.includes(k)) erros.push(onde + ': placar desconhecido "' + k + '".');
      if (!f || (f.min == null && f.max == null)) erros.push(onde + ': a faixa de "' + k + '" precisa de min ou max.');
    }
    if (!Object.keys(c.placar || {}).length) erros.push(onde + ': falta o placar.');
  }
  for (const [res, porTraco] of Object.entries(pers.reacoes || {})) {
    if (res === '_sobre') continue;
    if (!['vitoria', 'derrota'].includes(res)) erros.push('personalidades.json › reacoes: resultado desconhecido "' + res + '".');
    for (const t of Object.keys(porTraco)) if (t !== 'padrao' && !pers.tracos[t]) erros.push('personalidades.json › reacoes.' + res + ': traço desconhecido "' + t + '".');
    if (!porTraco.padrao) erros.push('personalidades.json › reacoes.' + res + ': falta a fala padrao.');
  }
  // Idades (docs/idades.md): fatos da obra, com fonte. Cada época casa com condições da lista
  // oficial do mundo dessa obra, cada pessoa está no banco, e cada número diz de onde veio.
  const obrasComIdade = new Set();
  for (const a of dados.jogo.idades || []) {
    const onde = a.arquivo;
    if (!a.obra || !indicesDaObra(dados, a.obra).length) erros.push(onde + ': obra "' + a.obra + '" não está no banco do Builder.');
    if (obrasComIdade.has(normalizarNome(a.obra))) erros.push(onde + ': a obra "' + a.obra + '" já tem arquivo de idades.');
    obrasComIdade.add(normalizarNome(a.obra));
    const condicoesDaObra = (dados.mundos.mundos || []).filter(([m]) => mundoEhDaObra(dados, m, a.obra)).map(([, c]) => normalizarNome(c || ''));
    for (const mp of dados.jogo.mundos || []) if (mp.foraDaLista && normalizarNome(mp.obra) === normalizarNome(a.obra)) condicoesDaObra.push(normalizarNome(mp.foraDaLista.condicao || ''));
    const eras = a.eras || [];
    const ids = new Set();
    const condicoesUsadas = new Set();
    for (const e of eras) {
      if (!e.id || ids.has(e.id)) erros.push(onde + ': época sem id ou repetida (' + e.id + ').');
      ids.add(e.id);
      if (!e.nome) erros.push(onde + ' › ' + e.id + ': falta o nome da época.');
      if (e.ano != null && typeof e.ano !== 'number') erros.push(onde + ' › ' + e.id + ': ano tem de ser número.');
      for (const c of e.condicoes || []) {
        if (!condicoesDaObra.includes(normalizarNome(c))) erros.push(onde + ' › ' + e.id + ': a condição "' + c + '" não está na lista oficial de mundos de ' + a.obra + '.');
        if (condicoesUsadas.has(normalizarNome(c))) erros.push(onde + ' › ' + e.id + ': a condição "' + c + '" já está em outra época.');
        condicoesUsadas.add(normalizarNome(c));
      }
    }
    const nomes = new Set();
    for (const p of a.pessoas || []) {
      const op = onde + ' › ' + p.nome;
      if (nomes.has(normalizarNome(p.nome))) erros.push(op + ': repetida.');
      nomes.add(normalizarNome(p.nome));
      if (!p.fonte) erros.push(op + ': diga a fonte da idade.');
      if (!acharNoBanco(dados, p.nome, a.obra)) erros.push(op + ': não está no banco de personagens (' + a.obra + ').');
      for (const n of p.outrosNomes || []) if (!acharNoBanco(dados, n, a.obra)) erros.push(op + ': o outro nome "' + n + '" não está no banco (' + a.obra + ').');
      const formas = ['adulta', 'formaInfantil', 'nascimento', 'idade', 'idades'].filter((k) => p[k] != null);
      if (formas.length !== 1) erros.push(op + ': use um só de adulta, formaInfantil, nascimento, idade (com era) ou idades.');
      if (p.idade != null && (typeof p.idade !== 'number' || !ids.has(p.era))) erros.push(op + ': idade precisa de número e de uma era da obra.');
      for (const [eraId, v] of Object.entries(p.idades || {})) if (!ids.has(eraId) || typeof v !== 'number') erros.push(op + ': idade em época desconhecida ou não numérica (' + eraId + ').');
      if (p.nascimento != null && eras.every((e) => e.ano == null)) erros.push(op + ': nascimento pede épocas com ano.');
      for (const eraId of p.escolar || []) if (!ids.has(eraId)) erros.push(op + ': escolar numa época desconhecida (' + eraId + ').');
    }
  }

  // Ações, tags e inimigos
  for (const [id, a] of Object.entries(acoes)) {
    const onde = 'acoes.json › ' + id;
    if (!ALVOS_DE_ACAO.includes(a.alvo)) erros.push(onde + ': alvo tem de ser ' + ALVOS_DE_ACAO.join(', ') + '.');
    if (a.estado && !ESTADOS_DE_COMBATE[a.estado.id]) erros.push(onde + ': estado desconhecido "' + a.estado.id + '".');
    if (a.tag) sigla(onde, a.tag);
    if (!a.dano && !a.estado && !a.cura && !a.limpar) erros.push(onde + ': a ação não faz nada (sem dano, estado, cura nem limpar).');
  }
  for (const [s, t] of Object.entries(dados.jogo.tags.tags)) {
    if (!SIGLAS_DE_PODER.includes(s)) erros.push('tags.json › ' + s + ': sigla desconhecida.');
    if (t.acao && !acoes[t.acao]) erros.push('tags.json › ' + s + ': ação desconhecida "' + t.acao + '".');
    for (const tipo of Object.keys(t.testes || {})) if (!TIPOS_DE_TESTE[tipo]) erros.push('tags.json › ' + s + ': teste desconhecido "' + tipo + '".');
  }
  for (const s of SIGLAS_DE_PODER) if (!dados.jogo.tags.tags[s]) avisos.push('tags.json: a tag ' + s + ' não tem poder definido.');
  for (const [id, g] of Object.entries(genericos)) {
    const onde = 'inimigos.json › ' + id;
    if (!g.nome) erros.push(onde + ': sem nome.');
    tierExpr(onde, g.tier);
    if (g.tags) sigla(onde, g.tags);
    for (const a of g.acoes || []) if (!acoes[a]) erros.push(onde + ': ação desconhecida "' + a + '".');
  }

  // Efeitos das opções
  const efeitos = dados.jogo.efeitos;
  const verEfeitos = (onde, lista) => {
    for (const ef of lista || []) {
      if (!TIPOS_DE_EFEITO_DE_OPCAO.includes(ef.tipo)) erros.push(onde + ': tipo de efeito desconhecido "' + ef.tipo + '".');
      if (ef.alcance && !ALCANCES.includes(ef.alcance)) erros.push(onde + ': alcance desconhecido "' + ef.alcance + '".');
      if (ef.tipo === 'atributo' && !ATRIBUTOS[ef.atributo]) erros.push(onde + ': atributo desconhecido "' + ef.atributo + '".');
      if (ef.tipo === 'teste' && !TIPOS_DE_TESTE[ef.teste]) erros.push(onde + ': teste desconhecido "' + ef.teste + '".');
      if (ef.tipo === 'acao' && !acoes[ef.acao]) erros.push(onde + ': ação desconhecida "' + ef.acao + '".');
      if (ef.tipo === 'defesa') sigla(onde, ef.tag);
      if (ef.tipo === 'viagem' && !MODOS_DE_VIAGEM.includes(ef.modo)) erros.push(onde + ': modo de viagem desconhecido "' + ef.modo + '".');
      if (ef.alcance === 'talento' && !onde.includes('talents/')) avisos.push(onde + ': alcance "talento" fora de um Talent.');
      if (ef.tipo === 'captura' && ef.metodo && !METODOS_DE_CAPTURA.includes(ef.metodo)) erros.push(onde + ': método de captura desconhecido "' + ef.metodo + '".');
      if (ef.tipo === 'casa' && !['apartamento', 'dojo', 'mansao', 'praia', 'portais', 'santuario'].includes(ef.comodo)) erros.push(onde + ': cômodo desconhecido "' + ef.comodo + '".');
      if (ef.tipo === 'lei' && !['man', 'jungle', 'science', 'magic', 'cognition', 'tax', 'reality'].includes(ef.lei)) erros.push(onde + ': Law desconhecida "' + ef.lei + '".');
      if (ef.tipo === 'convivio' && !['comer', 'cuidar', 'ensinar'].includes(ef.acao)) erros.push(onde + ': convívio desconhecido "' + ef.acao + '".');
      if (ef.tipo === 'clausula') {
        const vals = CHAVES_DE_CLAUSULA[ef.chave];
        if (!vals) erros.push(onde + ': cláusula desconhecida "' + ef.chave + '".');
        else if (!vals.includes(ef.valor)) erros.push(onde + ': valor "' + ef.valor + '" fora da cláusula ' + ef.chave + '.');
        if (!onde.includes('intensity/')) erros.push(onde + ': cláusula fora de uma opção de Intensity.');
      }
    }
  };
  for (const [id, def] of Object.entries(efeitos.opcoes)) {
    if (!opcoes.has(id)) erros.push('opcoes.json › ' + id + ': opção desconhecida no Builder.');
    if (!def.descricao) erros.push('opcoes.json › ' + id + ': sem descrição.');
    verEfeitos('opcoes.json › ' + id, def.efeitos);
  }
  for (const [cat, def] of Object.entries(efeitos.categorias || {})) {
    if (!dados.categorias[cat]) erros.push('opcoes.json › categorias › ' + cat + ': categoria desconhecida.');
    verEfeitos('opcoes.json › categorias › ' + cat, def.efeitos);
  }

  // Cobertura
  const comprables = [...opcoes.values()].filter((o) => !o.id.startsWith('intensity/'));
  const comEfeito = comprables.filter((o) => efeitos.opcoes[o.id] || (efeitos.categorias || {})[o.id.split('/')[0]]).length;
  const citadas = new Set();
  for (const s of situacoes) {
    const pegar = (c) => percorrerCondicao(c, (k, v) => {
      if (k === 'tem' || k === 'temAlguma') for (const x of Array.isArray(v) ? v : [v]) citadas.add(x);
      if (k === 'quantidade') citadas.add(v.id);
    });
    pegar(s.quando);
    for (const e of s.escolhas || []) pegar(e.quando);
  }
  info.push(situacoes.length + ' situações, ' + missoes.length + ' missões, ' + Object.keys(genericos).length + ' inimigos genéricos, ' + Object.keys(acoes).length + ' ações.');
  info.push('Opções com efeito de jogo: ' + comEfeito + ' de ' + comprables.length + '. Opções citadas por situações: ' + citadas.size + '.');
  return { erros, avisos, info };
}

if (process.argv[1] && process.argv[1].endsWith('validar.mjs')) {
  const { erros, avisos, info } = validar(carregarTudo());
  for (const i of info) if (process.argv.includes('--detalhes') || !/ situações\.$/.test(i)) console.log(i);
  for (const a of avisos) console.log('[AVISO] ' + a);
  for (const e of erros) console.log('[ERRO] ' + e);
  console.log(erros.length ? erros.length + ' erro(s).' : 'Conteúdo válido.');
  process.exit(erros.length ? 1 : 0);
}
