// Idade das companions: de onde vem, como avança e o que ela libera. Puro: sem DOM.
// Como funciona: docs/design.md#idade-e-romance; formato dos dados: docs/idades.md.
//
// O banco do Builder não traz idade nem época de ninguém. A idade vem de dados/idades/<obra>.json,
// fatos da obra com fonte: as épocas (eras) da obra, ligadas às condições da lista oficial de
// mundos, e a idade de cada pessoa em cada época. A regra é uma só para toda obra:
//   - maior: 18 anos ou mais em toda versão possível dela (quem a obra mostra no colegial, 19);
//   - menor: a versão dela é conhecida e é mais nova que isso (ou a obra a mostra com corpo de criança);
//   - desconhecida: a obra não tem dados, ou não dá a idade dela nesta época;
//   - depende-da-versao: não dá para saber de que época ela veio, e alguma versão é mais nova.
// Só "maior" libera romance. Na dúvida, não libera.
//
// Versão: cada companion guarda em jogo.membros[chave].versao o dia em que entrou e, se entrou no
// mundo da própria obra, o mundo e a condição de lá (é a versão daquela época). A idade avança com
// o calendário do jogo (um ano a cada 120 dias, no aniversário dela quando a obra dá a data).
import { normalizarNome } from '../vendor/builder/fonte/motor.js';
import { localAtual, mundoEhDaObra } from './leitura.js';
import { diaDoAniversario } from './reputacao.js';
import { IDADE_ADULTA, IDADE_FORA_DO_COLEGIO, NOME_DO_ESTADO_DE_IDADE, ESTACOES, DIAS_POR_ESTACAO } from './regras.js';

// Arquivo de idades de uma obra (ou null).
export function idadesDaObra(dados, obra) {
  const lista = (dados && dados.jogo && dados.jogo.idades) || [];
  return lista.find((a) => normalizarNome(a.obra) === normalizarNome(obra || '')) || null;
}

// { arquivo, pessoa }: arquivo null se a obra não tem dados; pessoa null se a obra tem, mas não dela.
export function fichaDeIdade(dados, nome, obra) {
  const arquivo = idadesDaObra(dados, obra);
  if (!arquivo) return { arquivo: null, pessoa: null };
  const alvo = chaveDoNome(nome);
  const pessoa = (arquivo.pessoas || []).find((p) => [p.nome].concat(p.outrosNomes || []).some((n) => chaveDoNome(n) === alvo)) || null;
  return { arquivo, pessoa };
}

// O banco traz a mesma pessoa com o nome em outra ordem ("Rumi Usagiyama/Mirko" e
// "Usagiyama Rumi/Mirko"): compara as palavras, sem ordem. Grafias diferentes vão em outrosNomes.
function chaveDoNome(nome) {
  return normalizarNome(nome).split(/[\s/]+/).filter(Boolean).sort().join(' ');
}

// A época da obra que corresponde a uma condição de mundo da lista oficial (ou null).
// A condição tem de ser igual, como na lista oficial; "" é a de obras com uma condição só.
export function eraDaCondicao(arquivo, condicao) {
  if (!arquivo) return null;
  const c = normalizarNome(condicao || '');
  return (arquivo.eras || []).find((e) => (e.condicoes || []).some((x) => normalizarNome(x) === c)) || null;
}

// Idade da pessoa numa época: a dada pela obra para aquela época; senão, a conta a partir do ano de
// nascimento ou da época mais próxima com idade dada. null quando não dá para saber (ou ainda não nasceu).
export function idadeNaEra(arquivo, pessoa, eraId) {
  if (!arquivo || !pessoa) return null;
  if (pessoa.idades && pessoa.idades[eraId] != null) return pessoa.idades[eraId];
  const eras = arquivo.eras || [];
  const era = eras.find((e) => e.id === eraId);
  if (!era || era.ano == null) return null;
  const ok = (v) => (v >= 0 ? v : null);
  if (pessoa.nascimento != null) return ok(era.ano - pessoa.nascimento);
  const refs = Object.entries(pessoa.idades || {}).map(([id, idade]) => ({ id, idade }));
  if (pessoa.idade != null && pessoa.era) refs.push({ id: pessoa.era, idade: pessoa.idade });
  const comAno = refs.map((r) => ({ ...r, ano: (eras.find((e) => e.id === r.id) || {}).ano })).filter((r) => r.ano != null);
  if (!comAno.length) return null;
  const antes = comAno.filter((r) => r.ano <= era.ano).sort((a, b) => b.ano - a.ano);
  const ref = antes[0] || comAno.sort((a, b) => a.ano - b.ano)[0];
  return ok(ref.idade + (era.ano - ref.ano));
}

// A versão de uma companion: criada na primeira vez que o jogo a vê no séquito.
export function versaoDoMembro(jogo, dados, membro) {
  const est = jogo.membros[membro.chave] || (jogo.membros[membro.chave] = {});
  if (!est.versao) {
    const local = localAtual(jogo.build);
    const daObra = mundoEhDaObra(dados, local.mundo, membro.obra);
    est.versao = { dia: jogo.dia || 1, mundo: daObra ? local.mundo : null, condicao: daObra ? local.condicao || '' : null };
  }
  return est.versao;
}

// Anos completos entre dois dias do jogo. Com aniversário ("MM-DD"), conta quantas vezes ele caiu
// depois do dia inicial; sem, um ano a cada 120 dias.
export function anosDesde(diaInicial, diaAtual, aniversario) {
  const ano = DIAS_POR_ESTACAO * ESTACOES.length;
  if (diaAtual <= diaInicial) return 0;
  const a = diaDoAniversario(aniversario);
  if (!a) return Math.floor((diaAtual - diaInicial) / ano);
  const pos = ((diaInicial - 1) % ano) + 1;
  const falta = (a.indice - pos + ano) % ano || ano;
  const primeiro = diaInicial + falta;
  return primeiro > diaAtual ? 0 : 1 + Math.floor((diaAtual - primeiro) / ano);
}

function aniversarioDe(dados, membro) {
  const lista = (dados.jogo && dados.jogo.personalidades && dados.jogo.personalidades.pessoas) || [];
  const p = lista.find((x) => normalizarNome(x.nome) === normalizarNome(membro.nome) && normalizarNome(x.obra) === normalizarNome(membro.obra || ''));
  return p ? p.aniversario : null;
}

function aptaPelaIdade(idade, colegial) {
  return idade >= (colegial ? IDADE_FORA_DO_COLEGIO : IDADE_ADULTA);
}

// O estado de idade de uma companion agora:
// { estado, idade, idadeMin, idadeMax, colegial, versao, motivo, fonte }.
// Modo administrador (administrador.js, jogo.homebrew.idades, nome antigo do campo): a versão escolhida pelo jogador
// vale só para quem depende da versão; a idade dada por ele, só para quem a obra não registra.
// semManual ignora as duas coisas (para conferir o que o dado com fonte diz sozinho).
export function estadoDaIdade(jogo, dados, membro, { semManual = false } = {}) {
  const base = { idade: null, idadeMin: null, idadeMax: null, colegial: false, versao: null, fonte: null, manual: false };
  if (!membro || membro.ehContractor) return { ...base, estado: 'desconhecida', motivo: 'O contractor não entra nesta conta.' };
  const { arquivo, pessoa } = fichaDeIdade(dados, membro.nome, membro.obra);
  const manual = semManual ? null : ((jogo.homebrew && jogo.homebrew.idades) || {})[membro.chave] || null;
  if (!pessoa && manual && manual.idade != null) {
    const idade = manual.idade + anosDesde(manual.dia || 1, jogo.dia || 1, aniversarioDe(dados, membro));
    const colegial = !!manual.colegial && idade < IDADE_FORA_DO_COLEGIO;
    return { ...base, manual: true, fonte: manual.fonte || null, idade, idadeMin: idade, idadeMax: idade, colegial, estado: aptaPelaIdade(idade, !!manual.colegial) ? 'maior' : 'menor', motivo: 'Idade dada por você.' };
  }
  if (!arquivo) return { ...base, estado: 'desconhecida', motivo: 'Ainda não há dados de idade de ' + (membro.obra || 'desta obra') + '.' };
  if (!pessoa) return { ...base, estado: 'desconhecida', motivo: 'A obra não tem idade registrada para ela.' };
  const fonte = pessoa.fonte || null;
  if (pessoa.formaInfantil) return { ...base, fonte, estado: 'menor', motivo: 'A obra a mostra com corpo de criança.' };
  if (pessoa.adulta) return { ...base, fonte, estado: 'maior', motivo: 'Adulta em toda versão; a obra não dá o número.' };
  const v = versaoDoMembro(jogo, dados, membro);
  const anos = anosDesde(v.dia, jogo.dia || 1, aniversarioDe(dados, membro));
  const colegialEm = (eraId) => (pessoa.escolar || []).includes(eraId);
  const eraDoMundo = v.condicao != null ? eraDaCondicao(arquivo, v.condicao) : null;
  const eraEscolhida = !eraDoMundo && manual && manual.era ? (arquivo.eras || []).find((x) => x.id === manual.era) || null : null;
  const era = eraDoMundo || eraEscolhida;
  if (era) {
    const i = idadeNaEra(arquivo, pessoa, era.id);
    if (i == null) return { ...base, fonte, versao: era.nome, estado: 'desconhecida', motivo: 'A obra não dá a idade dela nesta época (' + era.nome + ').' };
    const idade = i + anos;
    const colegial = colegialEm(era.id) && idade < IDADE_FORA_DO_COLEGIO;
    return { ...base, fonte, versao: era.nome, idade, idadeMin: idade, idadeMax: idade, colegial, estado: aptaPelaIdade(idade, colegialEm(era.id)) ? 'maior' : 'menor', manual: !!eraEscolhida, motivo: 'Versão: ' + era.nome + (eraEscolhida ? ' (escolhida por você).' : '.') };
  }
  const candidatas = (arquivo.eras || []).map((e) => ({ e, i: idadeNaEra(arquivo, pessoa, e.id) })).filter((c) => c.i != null);
  if (!candidatas.length) return { ...base, fonte, estado: 'desconhecida', motivo: 'A obra não dá a idade dela em época nenhuma.' };
  const idades = candidatas.map((c) => c.i + anos);
  const todas = candidatas.every((c) => aptaPelaIdade(c.i + anos, colegialEm(c.e.id)));
  const motivo = v.mundo
    ? 'A época deste mundo (' + (v.condicao || 'sem condição') + ') não diz qual versão dela é.'
    : 'Veio de fora do mundo dela: não dá para saber de que época.';
  return { ...base, fonte, idadeMin: Math.min(...idades), idadeMax: Math.max(...idades), estado: todas ? 'maior' : 'depende-da-versao', motivo };
}

// Texto curto para a tela: "17 anos · menor de idade", "15 a 32 anos · depende da versão"...
export function textoDaIdade(e) {
  const nome = e.colegial ? 'no colegial' : NOME_DO_ESTADO_DE_IDADE[e.estado];
  if (e.idade != null) return e.idade + ' anos · ' + nome;
  if (e.idadeMin != null) return (e.idadeMin === e.idadeMax ? e.idadeMin : e.idadeMin + ' a ' + e.idadeMax) + ' anos · ' + nome;
  return nome;
}

// Uma vez por dia: reavalia a idade de cada companion e avisa quem virou adulta.
// A relação (amizade, confiança, respeito, lealdade, histórico) não muda: só o estado.
export function conferirIdades(jogo, dados, membros) {
  const msgs = [];
  for (const m of membros || []) {
    if (m.ehContractor) continue;
    const e = estadoDaIdade(jogo, dados, m);
    const v = versaoDoMembro(jogo, dados, m);
    const antes = v.estado;
    v.estado = e.estado;
    if ((antes === 'menor' || antes === 'depende-da-versao') && e.estado === 'maior') {
      msgs.push(e.idade != null ? m.nome + ' completou ' + e.idade + ' anos.' : m.nome + ' já é adulta em qualquer versão.');
    }
  }
  return msgs;
}
