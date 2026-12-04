// Junta o banco da planilha oficial (dados/banco/oficial.json) com o do Interactive
// (dados/banco/personagens.json). A planilha oficial tem prioridade: o tier dela vale, e a
// entrada do Interactive para a mesma pessoa sai da lista. As tags (Defense, Dragon) só
// existem no Interactive, então a entrada oficial herda as tags da entrada que casou.
//
// Formato de saída: personagens = [nome, obraIdx, sub, tier, tags, origem, tierDoInteractive?]
// origem é 'o' (planilha oficial) ou 'i' (só no Interactive).

export function normalizar(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

const VAZIAS = new Set(['the', 'of', 'a', 'no', 'and', 'de', 'series', 'dlc']);
function palavras(s) {
  return new Set(normalizar(s).split(' ').filter((w) => w && !VAZIAS.has(w)));
}

function parecenca(a, b) {
  const A = palavras(a), B = palavras(b);
  let comum = 0;
  for (const w of A) if (B.has(w)) comum++;
  return comum / Math.max(1, Math.min(A.size, B.size));
}

export function juntarBancos(oficial, interactive) {
  if (!oficial) return interactive ? { ...interactive, personagens: interactive.personagens.map((p) => [...p.slice(0, 5), 'i']) } : null;
  const obras = [];
  const idxObra = new Map();
  const obraIdx = (nome) => {
    if (!idxObra.has(nome)) { idxObra.set(nome, obras.length); obras.push(nome); }
    return idxObra.get(nome);
  };

  const porNome = new Map();
  const ip = interactive ? interactive.personagens : [];
  ip.forEach((p, k) => {
    const n = normalizar(p[0]);
    if (!porNome.has(n)) porNome.set(n, []);
    porNome.get(n).push(k);
  });

  const usados = new Set();
  const personagens = [];
  let casados = 0;
  for (const p of oficial.personagens) {
    const obra = oficial.obras[p[1]] || '';
    let melhor = -1, nota = 0;
    for (const k of porNome.get(normalizar(p[0])) || []) {
      if (usados.has(k)) continue;
      const q = parecenca(obra + ' ' + (p[2] || ''), interactive.obras[ip[k][1]] + ' ' + (ip[k][2] || ''));
      if (q > nota) { nota = q; melhor = k; }
    }
    // Sem nenhuma palavra da obra em comum, só aceita nomes com sobrenome e um único candidato.
    if (melhor < 0) {
      const cands = (porNome.get(normalizar(p[0])) || []).filter((k) => !usados.has(k));
      if (cands.length === 1 && normalizar(p[0]).includes(' ')) melhor = cands[0];
    }
    const linha = [p[0], obraIdx(obra), p[2] || '', p[3], '', 'o'];
    if (melhor >= 0) {
      usados.add(melhor);
      casados++;
      linha[4] = ip[melhor][4] || '';
      if (String(ip[melhor][3]) !== String(p[3])) linha[6] = ip[melhor][3];
    }
    personagens.push(linha);
  }
  ip.forEach((p, k) => {
    if (!usados.has(k)) personagens.push([p[0], obraIdx(interactive.obras[p[1]] || ''), p[2] || '', p[3], p[4] || '', 'i']);
  });
  return {
    fonte: oficial.fonte + (interactive ? ' + ' + interactive.fonte : ''),
    geradoEm: oficial.geradoEm,
    geradoEmInteractive: interactive ? interactive.geradoEm : null,
    oficiais: oficial.personagens.length,
    casados,
    obras,
    personagens,
  };
}
