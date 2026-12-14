// Como o jogo chama o contractor. Puro: sem DOM e sem imports.
//
// A build guarda o nome escrito no Builder (build.contractor) e não muda aqui: o nome de tela é
// uma preferência da partida (jogo.nomeDeTela = { nome, corpo, modo }), que só muda o que se lê.
// Quem troca de corpo (Possess, Substitute) já tem o corpo na build; nas outras origens
// (Walk-in, Extra, Dropout...) o jogador pode escrever o nome do corpo.
//
// Um nome sem nenhuma letra nem número (●●●●●, ???, ...) não se lê em voz alta: nunca aparece.
// No lugar dele vem o nome escolhido nos Ajustes, o do corpo ou, por fim, "Contractor".

export const NOME_PADRAO_DO_CONTRACTOR = 'Contractor';

export const MODOS_DO_NOME = [
  { id: 'nome', nome: 'Só o nome' },
  { id: 'corpo', nome: 'Só o nome do corpo' },
  { id: 'nome-corpo', nome: 'O nome, com o corpo entre parênteses' },
];

const TAMANHO_MAXIMO_DO_NOME = 60;

// O texto limpo, se der para ler (tem ao menos uma letra ou um número); senão ''.
export function nomeLegivel(texto) {
  const t = String(texto == null ? '' : texto).replace(/\s+/g, ' ').trim().slice(0, TAMANHO_MAXIMO_DO_NOME);
  return /[\p{L}\p{N}]/u.test(t) ? t : '';
}

// O corpo que a origem dá (Possess e Substitute: "Nome, tier N"), ou ''.
export function corpoDaBuild(build) {
  const origem = build && build.origem;
  if (!origem || !['origens/possess', 'origens/substitute'].includes(origem.id)) return '';
  const escolha = Array.isArray(origem.escolha) ? origem.escolha.join(', ') : String(origem.escolha || '');
  return nomeLegivel(escolha.replace(/,\s*tier\s*([0-9]+|[XYZ])\s*$/i, ''));
}

export function preferenciaDoNome(jogo) {
  const p = (jogo && jogo.nomeDeTela) || {};
  const modo = MODOS_DO_NOME.some((m) => m.id === p.modo) ? p.modo : 'nome';
  return { nome: String(p.nome || ''), corpo: String(p.corpo || ''), modo };
}

// Monta o nome a partir da build e da preferência. Sem nada legível, devolve o padrão.
export function nomeDaBuild(build, preferencia, padrao = NOME_PADRAO_DO_CONTRACTOR) {
  const p = preferencia || { nome: '', corpo: '', modo: 'nome' };
  const nome = nomeLegivel(p.nome) || nomeLegivel(build && build.contractor);
  const corpo = nomeLegivel(p.corpo) || corpoDaBuild(build);
  if (p.modo === 'corpo' && corpo) return corpo;
  if (p.modo === 'nome-corpo' && corpo && nome && corpo !== nome) return nome + ' (' + corpo + ')';
  return nome || corpo || padrao;
}

// O nome do contractor nesta partida. `padrao` entra só quando nada se lê ("o contractor", "Você").
export function nomeDoContractor(jogo, padrao = NOME_PADRAO_DO_CONTRACTOR) {
  return nomeDaBuild(jogo && jogo.build, preferenciaDoNome(jogo), padrao);
}

// Ajustes → Nome do contractor. Campos vazios voltam ao que a build diz.
export function definirNomeDeTela(jogo, { nome = '', corpo = '', modo = 'nome' } = {}) {
  const n = String(nome || '').replace(/\s+/g, ' ').trim();
  const c = String(corpo || '').replace(/\s+/g, ' ').trim();
  if (n && !nomeLegivel(n)) return { ok: false, motivo: 'Escreva um nome com pelo menos uma letra ou um número.' };
  if (c && !nomeLegivel(c)) return { ok: false, motivo: 'Escreva o nome do corpo com pelo menos uma letra ou um número.' };
  if (!MODOS_DO_NOME.some((m) => m.id === modo)) return { ok: false, motivo: 'Escolha como mostrar o nome.' };
  jogo.nomeDeTela = { nome: nomeLegivel(n), corpo: nomeLegivel(c), modo };
  return { ok: true, nome: nomeDoContractor(jogo) };
}

// O que a tela de Ajustes precisa mostrar.
export function painelDoNome(jogo) {
  const p = preferenciaDoNome(jogo);
  const build = (jogo && jogo.build) || {};
  return {
    ...p,
    daBuild: String(build.contractor || ''),
    daBuildLegivel: !!nomeLegivel(build.contractor),
    corpoDaOrigem: corpoDaBuild(build),
    exibido: nomeDoContractor(jogo),
    modos: MODOS_DO_NOME,
  };
}
