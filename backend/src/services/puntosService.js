const mongoose = require('mongoose');

const CAMPOS_PUNTOS = ['dojos', 'pendejos', 'mimidos', 'castitontos', 'chescos'];

/** Máximo por valor en un conteo, apuesta o ajuste (evita totales corruptos por errores de dedo). */
const MAX_VALOR_PUNTOS = 1000;

/** Cantidad con 2 decimales para evitar ruido de coma flotante. */
const redondear = (valor) => Math.round(valor * 100) / 100;

/** `ObjectId` en formato canónico (24 hex). Rechaza números y strings de 12 bytes. */
const esIdValido = (valor) =>
  valor instanceof mongoose.Types.ObjectId ||
  (typeof valor === 'string' && /^[a-f\d]{24}$/i.test(valor));

/**
 * Convierte un valor recibido por la API en número finito.
 * Acepta números y strings numéricos ("0.5"); rechaza objetos, arrays, booleanos y "1e400".
 * Devuelve `undefined` si el valor está vacío (`undefined`, `null`, `''`) y `NaN` si no es válido.
 */
const aNumero = (crudo) => {
  if (crudo === undefined || crudo === null || crudo === '') return undefined;
  if (typeof crudo === 'number') return Number.isFinite(crudo) ? crudo : NaN;
  if (typeof crudo === 'string' && crudo.trim() !== '') {
    const numero = Number(crudo.trim());
    return Number.isFinite(numero) ? numero : NaN;
  }
  return NaN;
};

/**
 * Lee los campos de puntos de un body y los valida.
 * - `{ valores }`: solo los campos presentes, redondeados a 2 decimales.
 * - `{ error }`: mensaje para responder 400 (evita que "1" + 1 termine en "11").
 *
 * Por defecto no admite negativos: un conteo o una edición registran cantidades, no restas.
 */
const leerPuntos = (origen = {}, { permitirNegativos = false, max = MAX_VALOR_PUNTOS } = {}) => {
  const valores = {};

  for (const campo of CAMPOS_PUNTOS) {
    const numero = aNumero(origen[campo]);
    if (numero === undefined) continue;

    if (Number.isNaN(numero)) {
      return { error: `El valor de ${campo} no es un número válido` };
    }
    if (!permitirNegativos && numero < 0) {
      return { error: `El valor de ${campo} no puede ser negativo` };
    }
    if (Math.abs(numero) > max) {
      return { error: `El valor de ${campo} no puede superar ${max}` };
    }
    valores[campo] = redondear(numero);
  }

  return { valores };
};

/** Deja solo los campos distintos de cero. */
const incrementosNoNulos = (deltas) =>
  Object.fromEntries(Object.entries(deltas).filter(([, valor]) => valor !== 0));

/**
 * Update de *pipeline* que suma los deltas y redondea a 2 decimales en el mismo paso atómico.
 * Sustituye a `$inc` para que 0.7 + 0.6 quede en 1.3 y no en 1.2999999999999998.
 */
const sumaRedondeada = (deltas) => [
  {
    $set: Object.fromEntries(
      Object.entries(deltas).map(([campo, delta]) => [
        campo,
        { $round: [{ $add: [{ $ifNull: [`$${campo}`, 0] }, delta] }, 2] },
      ])
    ),
  },
];

/** Condición de saldo para los deltas negativos: nadie queda por debajo de 0. */
const filtroSaldoSuficiente = (deltas) =>
  Object.fromEntries(
    Object.entries(deltas)
      .filter(([, delta]) => delta < 0)
      .map(([campo, delta]) => [campo, { $gte: -delta }])
  );

/** Invierte el signo de unos deltas (para compensar una escritura). */
const invertir = (deltas) =>
  Object.fromEntries(Object.entries(deltas).map(([campo, valor]) => [campo, -valor]));

module.exports = {
  CAMPOS_PUNTOS,
  MAX_VALOR_PUNTOS,
  redondear,
  esIdValido,
  aNumero,
  leerPuntos,
  incrementosNoNulos,
  sumaRedondeada,
  filtroSaldoSuficiente,
  invertir,
};
