const CAMPOS_PUNTOS = ['dojos', 'pendejos', 'mimidos', 'castitontos', 'chescos'];

/** Cantidad con 2 decimales para evitar ruido de coma flotante. */
const redondear = (valor) => Math.round(valor * 100) / 100;

/**
 * Lee los campos de puntos de un body y los valida como números finitos.
 * - `{ valores }`: solo los campos presentes, redondeados a 2 decimales.
 * - `{ error }`: mensaje para responder 400 (evita que "1" + 1 termine en "11").
 */
const leerPuntos = (origen = {}) => {
  const valores = {};

  for (const campo of CAMPOS_PUNTOS) {
    const crudo = origen[campo];
    if (crudo === undefined || crudo === null || crudo === '') continue;

    const numero = typeof crudo === 'number' ? crudo : Number(crudo);
    if (!Number.isFinite(numero)) {
      return { error: `El valor de ${campo} no es un número válido` };
    }
    valores[campo] = redondear(numero);
  }

  return { valores };
};

/** Deja solo los campos distintos de cero, listos para un `$inc` atómico. */
const incrementosNoNulos = (deltas) =>
  Object.fromEntries(Object.entries(deltas).filter(([, valor]) => valor !== 0));

module.exports = { CAMPOS_PUNTOS, redondear, leerPuntos, incrementosNoNulos };
