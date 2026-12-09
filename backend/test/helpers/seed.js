/**
 * Datos de prueba coherentes con las invariantes: los puntos iniciales de un jugador siempre
 * vienen acompañados de un `RegistroSemanal` de conteo, y el banco/deudas de sus transacciones.
 */
const { Usuario, RegistroSemanal, Banco, Transaccion, Apuesta } = require('../../src/models');

const CAMPOS = ['dojos', 'pendejos', 'mimidos', 'castitontos', 'chescos'];
const SEMANA_SEED = '2020-S1';

/** Crea un jugador con puntos iniciales registrados como conteo de una semana antigua. */
async function crearJugador(nombre, puntos = {}, { activo = true } = {}) {
  const usuario = await Usuario.create({ nombre, activo });
  const valores = Object.fromEntries(CAMPOS.map((c) => [c, puntos[c] || 0]));
  if (CAMPOS.some((c) => valores[c] !== 0)) {
    await RegistroSemanal.create({ usuario: usuario._id, semana: SEMANA_SEED, origen: 'conteo', ...valores });
    await Usuario.updateOne({ _id: usuario._id }, { $inc: valores });
  }
  return Usuario.findById(usuario._id);
}

async function crearJugadores(n, puntos = {}) {
  const jugadores = [];
  for (let i = 0; i < n; i += 1) {
    jugadores.push(await crearJugador(`Jugador${i + 1}`, puntos));
  }
  return jugadores;
}

/** Deja el banco con `total` mediante un pago de ahorro (transacción coherente). */
async function fondearBanco(total, usuario) {
  await Transaccion.create({ usuario: usuario?._id, monto: total, tipo: 'pago', descripcion: 'seed' });
  await Banco.findOneAndUpdate({}, { $inc: { total } }, { upsert: true, new: true });
}

/** Asigna una deuda coherente (transacción de retiro sin mover el banco ya fondeado). */
async function asignarDeuda(usuario, monto) {
  // Para mantener banco = Σpagos − Σretiros, el retiro sale de un banco fondeado antes.
  await fondearBanco(monto, usuario);
  await Transaccion.create({ usuario: usuario._id, monto, tipo: 'retiro', descripcion: 'seed deuda' });
  await Banco.findOneAndUpdate({}, { $inc: { total: -monto } });
  await Usuario.updateOne({ _id: usuario._id }, { $inc: { deuda: monto } });
}

async function crearApuestaPendiente(participantes, tipoPunto = 'dojos', cantidad = 1) {
  return Apuesta.create({
    participantes: participantes.map((p) => p._id),
    tipoPunto,
    cantidad,
    semana: SEMANA_SEED,
    estado: 'pendiente',
  });
}

module.exports = { CAMPOS, SEMANA_SEED, crearJugador, crearJugadores, fondearBanco, asignarDeuda, crearApuestaPendiente };
