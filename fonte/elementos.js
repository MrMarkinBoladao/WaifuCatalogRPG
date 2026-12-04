// Os doze Catalog Elements (dados/elementos.json). Puro: sem DOM.
// Como o RPG aplica, em docs/design.md#elementos:
//   Na luta, ação marcada `elemental` (Fúria elemental, sopro de dragão) usa o elemento de quem
//   ataca: contra o oposto, +50%; contra o mesmo, metade. O contractor tem o elemento do Elemental
//   Shroud (e os do Prismatic Shroud); inimigos genéricos podem ter `elemento` em dados/inimigos.json.
//   No Stronghold, Stronghold Themes e Additional Themes dão tema aos Dominions (casa.js).
import { resultadoDaBuild } from './leitura.js';

function dadosDosElementos(dados) {
  return (dados.jogo && dados.jogo.elementos && dados.jogo.elementos.elementos) || {};
}

// "Volcanic (Fire)" ou "Volcanic" -> "volcanic"; null se não for elemento.
export function elementoDoTexto(dados, texto) {
  const id = String(texto || '').trim().split(/[\s(]/)[0].toLowerCase();
  return dadosDosElementos(dados)[id] ? id : null;
}

export function definicaoDoElemento(dados, id) {
  return dadosDosElementos(dados)[id] || null;
}

// As escolhas de elemento das compras de uma opção na build (cada compra, uma escolha).
function elementosDaOpcao(jogo, dados, id) {
  const out = [];
  for (const c of jogo.build.compras || []) {
    if (c.id !== id) continue;
    const esc = Array.isArray(c.escolha) ? c.escolha : c.escolha ? [c.escolha] : [];
    for (const e of esc) {
      const el = elementoDoTexto(dados, e);
      if (el && !out.includes(el)) out.push(el);
    }
  }
  return out;
}

function temOpcao(jogo, dados, id) {
  return ((resultadoDaBuild(jogo, dados).posse || {})[id] || 0) > 0;
}

// Elementos do Shroud do contractor (Elemental Shroud e Prismatic Shroud).
export function elementosDoContractor(jogo, dados) {
  if (!temOpcao(jogo, dados, 'bindings/elemental-shroud')) return [];
  const els = elementosDaOpcao(jogo, dados, 'bindings/elemental-shroud');
  for (const e of elementosDaOpcao(jogo, dados, 'bindings/prismatic-shroud')) if (!els.includes(e)) els.push(e);
  return els;
}

// Temas do Stronghold (Stronghold Themes e Additional Themes).
export function temasDoStronghold(jogo, dados) {
  if (!temOpcao(jogo, dados, 'sanctuaries-e-strongholds/stronghold-themes')) return [];
  const els = elementosDaOpcao(jogo, dados, 'sanctuaries-e-strongholds/stronghold-themes');
  if (temOpcao(jogo, dados, 'sanctuaries-e-strongholds/additional-themes')) {
    for (const e of elementosDaOpcao(jogo, dados, 'sanctuaries-e-strongholds/additional-themes')) if (!els.includes(e)) els.push(e);
  }
  return els;
}

// Multiplicador de um golpe elemental: o melhor elemento de quem ataca contra o do alvo.
export function multiplicadorElemental(dados, deQuem, contra) {
  if (!deQuem || !deQuem.length || !contra || !contra.length) return 1;
  let melhor = 0;
  for (const a of deQuem) {
    let m = 1;
    const d = definicaoDoElemento(dados, a);
    for (const b of contra) {
      if (d && d.oposto === b) m = Math.max(m, 1.5);
      else if (a === b) m = Math.min(m, 0.5);
    }
    melhor = Math.max(melhor, m);
  }
  return melhor || 1;
}
