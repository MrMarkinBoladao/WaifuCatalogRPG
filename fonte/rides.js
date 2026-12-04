// Shipwright e Rides (sanctuaries-e-strongholds.md#shipwright). Puro: sem DOM.
// Como o RPG aplica, em docs/design.md#shipwright-e-rides.
//
// Com Shipwright Access, o séquito pede uma Ride pelo app (uma por vez; a nova substitui a antiga
// quando chega) e espera 12 horas entre pedidos. Grade 3 para baixo chega em 12 horas; High-Level
// Access libera Grade 4 (1 mês) e 5 (6 meses). Personal Shipwright constrói na hora as Rides do
// tipo das suas instalações (até Grade 3); Orbital Forge acelera as grandes; Ring Forge faz tudo na
// hora. Roger Roger põe uma tripulação de drones.
//
// O que a Ride faz no jogo: ir de um lugar a outro do mapa não gasta período (barco, só entre
// lugares com água), fugir fica mais fácil (+4% por grade, o dobro com tripulação) e, de Grade 2
// para cima, os testes de exploração ganham +1.
import { resultadoDaBuild } from './leitura.js';
import { periodoAbsoluto } from './morte.js';
import { PERIODOS } from './regras.js';

const SW = 'sanctuaries-e-strongholds/';
// 12 horas, em períodos (manhã, tarde, noite ≈ 8 horas cada).
export const PERIODOS_ENTRE_PEDIDOS = 2;
export const BONUS_DE_FUGA_POR_GRADE = 4;
// Prazo de entrega em dias, por grade (Grade 3 para baixo: 12 horas, contadas em períodos).
const DIAS_DA_GRADE = { 4: 30, 5: 180 };
const DIAS_NA_FORJA_ORBITAL = { 4: 2, 5: 9 };
const INSTALACAO_DO_TIPO = { terra: 'Garage', ar: 'Hangar', agua: 'Drydock', espaco: 'Spaceport' };

export function estadoDasRides(jogo) {
  if (!jogo.rides) jogo.rides = { atual: null, pedido: null, ultimoPedido: null, inicial: false };
  return jogo.rides;
}

function modelosDeRide(dados) {
  return (dados.jogo && dados.jogo.rides) || [];
}

// O que a build libera no Shipwright.
export function acessoAoShipwright(jogo, dados) {
  const posse = resultadoDaBuild(jogo, dados).posse || {};
  const tem = (id) => (posse[SW + id] || 0) > 0;
  const instalacoes = new Set();
  for (const c of jogo.build.compras || []) {
    if (c.id !== SW + 'personal-shipwright') continue;
    for (const e of [].concat(c.escolha || [])) instalacoes.add(e);
  }
  return {
    acesso: tem('shipwright-access'),
    gradeMaxima: tem('high-level-access') || tem('ring-forge') ? 5 : 3,
    instalacoes,
    orbital: tem('orbital-forge'),
    anel: tem('ring-forge'),
    tripulacao: tem('roger-roger'),
  };
}

// Prazo da entrega, em períodos.
function prazoEmPeriodos(modelo, ac) {
  if (ac.anel) return 0;
  const propria = ac.instalacoes.has(INSTALACAO_DO_TIPO[modelo.tipo]);
  if (modelo.grade <= 3) return propria ? 0 : PERIODOS_ENTRE_PEDIDOS;
  const dias = ac.orbital && propria ? DIAS_NA_FORJA_ORBITAL[modelo.grade] : DIAS_DA_GRADE[modelo.grade];
  return dias * PERIODOS.length;
}

// Para a tela: a Ride atual, o pedido em andamento e os modelos que dá para pedir agora.
export function resumoDasRides(jogo, dados) {
  const ac = acessoAoShipwright(jogo, dados);
  const r = estadoDasRides(jogo);
  const agora = periodoAbsoluto(jogo);
  const espera = r.ultimoPedido != null ? Math.max(0, r.ultimoPedido + PERIODOS_ENTRE_PEDIDOS - agora) : 0;
  const modelos = ac.acesso
    ? modelosDeRide(dados).filter((m) => m.grade <= ac.gradeMaxima).map((m) => ({ ...m, prazo: prazoEmPeriodos(m, ac) }))
    : [];
  return { ...ac, atual: r.atual, pedido: r.pedido, espera, modelos };
}

export function pedirRide(jogo, dados, id) {
  const s = resumoDasRides(jogo, dados);
  if (!s.acesso) return { ok: false, motivo: 'Sem Shipwright Access.' };
  if (s.pedido) return { ok: false, motivo: 'Já há uma Ride a caminho.' };
  if (s.espera > 0) return { ok: false, motivo: 'O Shipwright pede 12 horas entre um pedido e outro.' };
  const m = s.modelos.find((x) => x.id === id);
  if (!m) return { ok: false, motivo: 'Esse modelo não está liberado.' };
  const r = estadoDasRides(jogo);
  const agora = periodoAbsoluto(jogo);
  r.ultimoPedido = agora;
  const ride = { id: m.id, nome: m.nome, tipo: m.tipo, grade: m.grade };
  // A Ride inicial (Shipwright Access na criação: até Grade 3, ou 4 com High-Level Access) chega na hora.
  const inicial = r.inicial && m.grade <= (s.gradeMaxima > 3 ? 4 : 3);
  r.inicial = false;
  if (m.prazo <= 0 || inicial) {
    r.atual = ride;
    return { ok: true, mensagens: [m.nome + ' sai pronta do Shipwright e já está à disposição do séquito.'] };
  }
  r.pedido = { ...ride, chega: agora + m.prazo };
  const dias = Math.ceil(m.prazo / PERIODOS.length);
  return { ok: true, mensagens: ['Pedido feito: ' + m.nome + '. ' + (m.prazo <= PERIODOS_ENTRE_PEDIDOS ? 'Chega em 12 horas.' : 'Chega em ' + dias + ' dias.')] };
}

// Partida nova: One-Time Access traz um veículo simples; Shipwright Access deixa a primeira Ride
// chegar na hora.
export function ridesDoComeco(jogo, dados) {
  const r = estadoDasRides(jogo);
  r.inicial = true;
  const posse = resultadoDaBuild(jogo, dados).posse || {};
  if ((posse[SW + 'one-time-access'] || 0) > 0) {
    const m = modelosDeRide(dados).find((x) => x.id === 'moto');
    if (m) r.atual = { id: m.id, nome: m.nome, tipo: m.tipo, grade: m.grade };
  }
}

// A cada período: a Ride pedida chegou? A anterior volta para a Company.
export function conferirRides(jogo) {
  const r = estadoDasRides(jogo);
  if (!r.pedido || periodoAbsoluto(jogo) < r.pedido.chega) return [];
  const antiga = r.atual;
  const { chega, ...ride } = r.pedido;
  r.atual = ride;
  r.pedido = null;
  return [ride.nome + ' chegou do Shipwright.' + (antiga ? ' ' + antiga.nome + ' volta para a Company.' : '')];
}

// A Ride atual serve aqui? Barco só onde há água.
function rideServe(ride, lugar) {
  if (!ride || !lugar) return false;
  if (ride.tipo === 'agua') return (lugar.tags || []).includes('agua');
  return !(lugar.tags || []).includes('subterraneo');
}

// Ir de um lugar a outro sem gastar período.
export function viagemDeRide(jogo, de, para) {
  const ride = estadoDasRides(jogo).atual;
  if (!ride || ride.grade < 1) return null;
  if (ride.tipo === 'agua' ? !(rideServe(ride, de) && rideServe(ride, para)) : !rideServe(ride, para)) return null;
  return ride;
}

export function bonusDeFugaDaRide(jogo, dados, lugar) {
  const ride = estadoDasRides(jogo).atual;
  if (!rideServe(ride, lugar)) return 0;
  const tripulacao = acessoAoShipwright(jogo, dados).tripulacao;
  return ride.grade * BONUS_DE_FUGA_POR_GRADE * (tripulacao ? 2 : 1);
}

export function bonusDeExploracaoDaRide(jogo, lugar) {
  const ride = estadoDasRides(jogo).atual;
  return rideServe(ride, lugar) && ride.grade >= 2 ? 1 : 0;
}
