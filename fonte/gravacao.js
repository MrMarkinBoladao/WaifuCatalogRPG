// Gravar e levar partidas. As partidas ficam no navegador (localStorage), uma chave por partida,
// e viajam entre aparelhos como um código "WCRPG1." (o JSON da partida comprimido).
// `armazem` é o localStorage ou qualquer objeto com getItem/setItem/removeItem (os testes usam um Map).
import { FORMATO_PARTIDA } from './regras.js';
import { nomeDaPartida, lerPartida, ErroDaPartida } from './jogo.js';
import { nomeLegivel, NOME_PADRAO_DO_CONTRACTOR } from './nome.js';

const CHAVE_LISTA = 'wcrpg/partidas';
const CHAVE_PARTIDA = 'wcrpg/partida/';
const CHAVE_ULTIMA = 'wcrpg/ultima';

function lerJsonGuardado(armazem, chave, padrao) {
  try {
    const t = armazem.getItem(chave);
    return t ? JSON.parse(t) : padrao;
  } catch (e) {
    return padrao;
  }
}

export function listarPartidas(armazem) {
  const l = lerJsonGuardado(armazem, CHAVE_LISTA, []);
  return Array.isArray(l) ? l.map(comNomeLegivel).sort((a, b) => String(b.atualizadaEm).localeCompare(String(a.atualizadaEm))) : [];
}

// Partidas gravadas antes da 0.53.0 podem ter na lista um nome que não se lê ("●●●●● — ...").
// Até a partida ser aberta de novo (e gravar o nome de tela), a lista mostra "Contractor".
function comNomeLegivel(p) {
  const nome = String((p && p.nome) || '');
  const i = nome.indexOf(' — ');
  if (i < 0 || nomeLegivel(nome.slice(0, i))) return p;
  return { ...p, nome: NOME_PADRAO_DO_CONTRACTOR + nome.slice(i) };
}

export function gravarPartida(armazem, jogo, agora = new Date()) {
  jogo.atualizadaEm = agora.toISOString();
  armazem.setItem(CHAVE_PARTIDA + jogo.id, JSON.stringify(jogo));
  const lista = listarPartidas(armazem).filter((p) => p.id !== jogo.id);
  lista.push({ id: jogo.id, nome: nomeDaPartida(jogo), atualizadaEm: jogo.atualizadaEm });
  armazem.setItem(CHAVE_LISTA, JSON.stringify(lista));
  armazem.setItem(CHAVE_ULTIMA, jogo.id);
}

export function abrirPartidaGuardada(armazem, id) {
  const t = armazem.getItem(CHAVE_PARTIDA + id);
  if (!t) throw new ErroDaPartida('Essa partida não está mais guardada neste navegador.');
  return lerPartida(t);
}

export function ultimaPartida(armazem) {
  return armazem.getItem(CHAVE_ULTIMA) || null;
}

export function apagarPartida(armazem, id) {
  armazem.removeItem(CHAVE_PARTIDA + id);
  armazem.setItem(CHAVE_LISTA, JSON.stringify(listarPartidas(armazem).filter((p) => p.id !== id)));
  if (armazem.getItem(CHAVE_ULTIMA) === id) armazem.removeItem(CHAVE_ULTIMA);
}

// ---------------------------------------------------------------------------
// Código da partida

const RX_CODIGO_PARTIDA = /^WCRPG([01])\.([A-Za-z0-9_-]+)$/;

function bytesParaBase64Url(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlParaBytes(txt) {
  const b = txt.replace(/-/g, '+').replace(/_/g, '/');
  const s = atob(b + '==='.slice((b.length + 3) % 4));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

async function porStream(bytes, stream) {
  const r = new Response(new Blob([bytes]).stream().pipeThrough(stream));
  return new Uint8Array(await r.arrayBuffer());
}

export function pareceCodigoDaPartida(txt) {
  return RX_CODIGO_PARTIDA.test(String(txt || '').replace(/\s+/g, ''));
}

export async function codigoDaPartida(jogo) {
  const bytes = new TextEncoder().encode(JSON.stringify(jogo));
  if (typeof CompressionStream === 'function') {
    try {
      return 'WCRPG1.' + bytesParaBase64Url(await porStream(bytes, new CompressionStream('deflate-raw')));
    } catch (e) {
      /* sem compressão */
    }
  }
  return 'WCRPG0.' + bytesParaBase64Url(bytes);
}

export async function lerCodigoDaPartida(txt) {
  const m = RX_CODIGO_PARTIDA.exec(String(txt || '').replace(/\s+/g, ''));
  if (!m) throw new ErroDaPartida('Isso não é um código de partida: ele começa com WCRPG1.');
  let bytes;
  try {
    bytes = base64UrlParaBytes(m[2]);
    if (m[1] === '1') bytes = await porStream(bytes, new DecompressionStream('deflate-raw'));
  } catch (e) {
    throw new ErroDaPartida('O código está incompleto ou foi alterado. Copie de novo o código inteiro.');
  }
  const j = lerPartida(new TextDecoder().decode(bytes));
  if (j.formato !== FORMATO_PARTIDA) throw new ErroDaPartida('Formato de partida desconhecido.');
  return j;
}
