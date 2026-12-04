// Validador do conteúdo: situações, missões, inimigos e efeitos. Falha (código 1) se houver erro.
// Rode antes de todo commit que mexe em dados/: npm run validar
import { carregarTudo } from './dados.mjs';
import { CHAVES_DE_CONDICAO, percorrerCondicao } from '../fonte/condicoes.js';
import { TIPOS_DE_EFEITO } from '../fonte/situacoes.js';
import { TIPOS_DE_OBJETIVO } from '../fonte/missoes.js';
import { MARCADORES, calcularExpressao } from '../fonte/textos.js';
import { TIPOS_DE_TESTE, ATRIBUTOS, ESCOPOS } from '../fonte/regras.js';
import { ESTADOS_DE_COMBATE } from '../fonte/combate.js';
import { SIGLAS_DE_PODER, indicesDaObra, acharNoBanco } from '../fonte/leitura.js';
import { normalizarNome, CATEGORIAS_MISSAO } from '../vendor/builder/fonte/motor.js';

const VARS_TESTE = { dr: 5, intensity: 5, dia: 3, tier: 5, 'alvo.tier': 5, nivel: 2 };
const TIPOS_DE_EFEITO_DE_OPCAO = ['atributo', 'teste', 'tierMinimo', 'captura', 'afinidade', 'acao', 'exploracao', 'viagem', 'descanso', 'missao', 'defesa', 'regeneracao', 'recarga', 'fuga', 'derrota'];
const ALCANCES = ['contractor', 'sequito', 'companions', 'talento'];
const ALVOS_DE_ACAO = ['inimigo', 'inimigos', 'aliado', 'aliados', 'proprio'];
const MODOS_DE_VIAGEM = ['portal', 'voltar', 'escolher7'];
const CHAVES_DE_PESSOA = ['nome', 'obra', 'tierMin', 'tierMax', 'tag', 'papel', 'ativo', 'min', 'max'];
const CHAVES_DE_BANCO = ['tierMin', 'tierMax', 'tag', 'obra', 'nome'];

export function validar(dados) {
  const erros = [];
  const avisos = [];
  const info = [];
  const opcoes = new Map();
  for (const c of Object.values(dados.categorias)) for (const o of c.opcoes) opcoes.set(o.id, o);
  const acoes = dados.jogo.acoes.acoes;
  const genericos = dados.jogo.inimigos.inimigos;
  const situacoes = dados.jogo.situacoes;
  const idsSit = new Set();
  const missoes = dados.jogo.missoes;
  const idsMissao = new Set(missoes.map((m) => m.id));
  const obrasConhecidas = new Set((dados.mundos.mundos || []).map((m) => normalizarNome(m[0])));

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
    for (const p of Array.isArray(t) ? t : t == null ? [] : [t]) {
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
      if (k === 'companion' && typeof v === 'object') {
        for (const kk of Object.keys(v)) if (!CHAVES_DE_PESSOA.includes(kk)) erros.push(onde + ': filtro de companion desconhecido "' + kk + '".');
        if (v.tag) sigla(onde, v.tag);
      }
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
      if (k === 'capturar' && v === 'alvo' && !temAlvo) erros.push(onde + ': capturar "alvo" numa situação sem alvo.');
      if (k === 'missao' && !idsMissao.has(v)) erros.push(onde + ': missão desconhecida "' + v + '".');
      if (k === 'flag' && typeof v !== 'string' && !(v && v.nome)) erros.push(onde + ': flag precisa de nome.');
      if (k === 'combate') {
        inimigos(onde + ' (combate)', v.inimigos, temAlvo);
        for (const f of ['vitoria', 'derrota', 'fuga', 'captura']) ramo(onde + ' → ' + f, v[f], temAlvo, sit);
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

  // Situações
  let fundo = 0;
  for (const s of situacoes) {
    const onde = s.arquivo + ' › ' + (s.idLocal || '?');
    if (!s.idLocal || !/^[a-z0-9-]+$/.test(s.idLocal)) erros.push(onde + ': id local tem de ser minúsculo, com letras, números e hífen.');
    if (idsSit.has(s.id)) erros.push(onde + ': id repetido.');
    idsSit.add(s.id);
    if (!s.titulo) erros.push(onde + ': sem título.');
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
      } else if (a.nome) {
        if (!acharNoBanco(dados, a.nome, a.obra)) erros.push(onde + ': alvo "' + a.nome + '" não está no banco.');
      } else if (!a.relacao) erros.push(onde + ': alvo precisa de `banco`, `nome` ou `relacao`.');
    }
    if (s.companion) {
      for (const k of Object.keys(s.companion)) if (!CHAVES_DE_PESSOA.includes(k)) erros.push(onde + ': filtro de companion desconhecido "' + k + '".');
      if (s.companion.tag) sigla(onde, s.companion.tag);
    }
    if (!s.quando && !s.alvo && !s.companion && !s.encadeada && !s.unica) fundo++;
    if (!s.escolhas.some((e) => !e.quando)) erros.push(onde + ': toda escolha tem condição; deixe pelo menos uma sem `quando`, para nunca travar.');
    s.escolhas.forEach((e, i) => {
      const oe = onde + ' › escolha ' + (i + 1);
      if (!e.texto) erros.push(oe + ': sem texto.');
      textos(oe, e.texto, temAlvo);
      condicao(oe, e.quando);
      if (e.teste) {
        if (!TIPOS_DE_TESTE[e.teste.tipo]) erros.push(oe + ': tipo de teste desconhecido "' + e.teste.tipo + '".');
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
  if (!fundo) erros.push('Nenhuma situação de fundo (sem quando, alvo, companion nem unica): o jogo pode ficar sem nada para sortear.');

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
  for (const i of info) console.log(i);
  for (const a of avisos) console.log('[AVISO] ' + a);
  for (const e of erros) console.log('[ERRO] ' + e);
  console.log(erros.length ? erros.length + ' erro(s).' : 'Conteúdo válido.');
  process.exit(erros.length ? 1 : 0);
}
