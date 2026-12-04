// Meus personagens: personagens que você cria ou importa, guardados no navegador.
// Puro: sem DOM. A busca de companions procura aqui antes do banco.
// Registro: { id: 'm:…', nome, obra, sub, tier (1-10 ou 'X'/'Y'/'Z'), tags: ['cl', 'ps', 'dg'], nota }
// As tags são as siglas do Interactive, as mesmas do banco de personagens.

export const FORMATO_MEUS = 'wcb-personagens/1';

// Sigla → nome da tag no Interactive (e no backup do WaifuCatalogBuildFix).
export const TAGS_PERSONAGEM = {
  st: 'Body', hr: 'Wild', hz: 'Environmental', mt: 'Creature', cl: 'Stress', ml: 'Addiction', ps: 'Mind',
  bj: 'Possession', dr: 'Drain', id: 'Fatality', pl: 'Polymorph', ur: 'Wyldscape', cr: 'Corruption',
  sc: 'Information', di: 'Trace', fm: 'Destiny', tm: 'Paradox', dg: 'Dragon',
  // Arquétipos de heritage: só Dragon vem do banco do Interactive; os outros você marca à mão.
  lu: 'Lunarian', mc: 'Machina', th: 'Theos',
};
export const TAG_ARQUETIPO = { dg: 'Dragon', lu: 'Lunarian', mc: 'Machina', th: 'Theos' };
const SIGLA_POR_NOME = Object.fromEntries(
  Object.entries(TAGS_PERSONAGEM).flatMap(([s, n]) => [[n.toLowerCase(), s], [(n + ' defense').toLowerCase(), s]])
);

export function siglaDaTag(t) {
  const s = String(t || '').trim();
  if (TAGS_PERSONAGEM[s]) return s;
  return SIGLA_POR_NOME[s.toLowerCase()] || null;
}

export function tierDoPersonagem(v) {
  const s = String(v == null ? '' : v).trim().toUpperCase();
  if (['X', 'Y', 'Z'].includes(s)) return s;
  const n = parseInt(s, 10);
  if (n === 11) return 'X';
  if (n === 12) return 'Y';
  if (n === 13) return 'Z';
  return n >= 1 && n <= 10 ? n : 1;
}

let contadorIdMeu = 0;
export function novoIdMeu() {
  contadorIdMeu++;
  return 'm:' + Date.now().toString(36) + contadorIdMeu.toString(36) + Math.floor(Math.random() * 1296).toString(36);
}

const textoMeu = (v, max = 120) => String(v == null ? '' : v).trim().slice(0, max);

// Aceita um registro deste Builder, um personagem do Export do Interactive ({ name, world, sub, tier, tags, uid })
// ou um registro do backup do WaifuCatalogBuildFix ({ nome, mundo, sub, tier, defesas, arquetipos }).
export function registroMeu(o) {
  if (!o || typeof o !== 'object') return null;
  const nome = textoMeu(o.nome ?? o.name ?? o.n);
  if (!nome) return null;
  const tags = [];
  const por = (t) => { const s = siglaDaTag(t); if (s && !tags.includes(s)) tags.push(s); };
  let bruto = o.tags ?? o.b ?? [];
  if (typeof bruto === 'string') bruto = bruto.split(/[,;\s]+/);
  if (Array.isArray(bruto)) bruto.forEach(por);
  if (Array.isArray(o.defesas)) o.defesas.forEach(por);
  if (Array.isArray(o.arquetipos)) o.arquetipos.forEach(por);
  const uid = o.uidInteractive ?? o.uid ?? o.u ?? null;
  return {
    id: typeof o.id === 'string' && /^m:[\w-]+$/.test(o.id) ? o.id : novoIdMeu(),
    nome,
    obra: textoMeu(o.obra ?? o.mundo ?? o.world ?? o.w),
    sub: textoMeu(o.sub ?? o.d),
    tier: tierDoPersonagem(o.tier ?? o.t),
    tags,
    uid: uid == null ? null : String(uid),
    nota: textoMeu(o.nota, 500),
  };
}

// Lê o que foi colado ou carregado: Export do Interactive, backup deste Builder ou do WaifuCatalogBuildFix.
export function lerImportacaoMeus(conteudo) {
  let d;
  try {
    d = JSON.parse(String(conteudo || '').trim());
  } catch (e) {
    return { erro: 'json' };
  }
  let lista;
  if (Array.isArray(d)) lista = d;
  else if (d && Array.isArray(d.personagens)) lista = d.personagens;
  else if (d && Array.isArray(d.meus)) lista = d.meus;
  else if (d && typeof d === 'object' && (d.name || d.nome)) lista = [d];
  else return { erro: 'lista' };
  const registros = [];
  let ignorados = 0;
  for (const o of lista) {
    const r = registroMeu(o);
    if (r) registros.push(r);
    else ignorados++;
  }
  return { registros, ignorados };
}

const chaveMeu = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

// O mesmo personagem (mesmo id, mesmo uid do Interactive, ou mesmo nome e obra) é atualizado, não duplicado.
export function mesclarMeus(atuais, novos) {
  const lista = (atuais || []).map((r) => ({ ...r }));
  let adicionados = 0;
  let atualizados = 0;
  for (const n of novos || []) {
    const i = lista.findIndex((r) => r.id === n.id || (n.uid != null && r.uid === n.uid) || (chaveMeu(r.nome) === chaveMeu(n.nome) && chaveMeu(r.obra) === chaveMeu(n.obra)));
    if (i >= 0) {
      lista[i] = { ...lista[i], ...n, id: lista[i].id };
      atualizados++;
    } else {
      lista.push(n);
      adicionados++;
    }
  }
  return { lista, adicionados, atualizados };
}

export function backupMeus(lista) {
  return JSON.stringify({ formato: FORMATO_MEUS, personagens: lista || [] }, null, 2);
}

export function lerMeusGuardados(json) {
  try {
    const d = JSON.parse(json || '[]');
    return (Array.isArray(d) ? d : []).map(registroMeu).filter(Boolean);
  } catch (e) {
    return [];
  }
}

export function buscarNosMeus(lista, q) {
  const termos = chaveMeu(q).split(/\s+/).filter(Boolean);
  if (!termos.length) return [];
  return (lista || []).filter((p) => {
    const alvo = chaveMeu(p.nome + ' ' + p.obra + ' ' + p.sub);
    return termos.every((t) => alvo.includes(t));
  });
}

export function acharNosMeus(lista, nome, obra) {
  const n = chaveMeu(nome);
  const o = chaveMeu(obra);
  if (!n) return null;
  const mesmos = (lista || []).filter((p) => chaveMeu(p.nome) === n);
  return mesmos.find((p) => !o || chaveMeu(p.obra) === o) || null;
}
