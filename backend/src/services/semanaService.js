/**
 * Semanas del Dojo.
 *
 * El proyecto guarda la semana como **String** con formato `AAAA-Snn` (p. ej. `2026-S49`), no como
 * fecha. Este módulo centraliza su cálculo y los filtros de Mongo para que backend y cliente usen
 * la misma regla (la app la genera en `conteo.tsx`).
 *
 * Formato: semana aproximada del año (1…53), no ISO-8601. Se mantiene así para no romper los datos
 * históricos ya guardados.
 */

/** Formato aceptado para `RegistroSemanal.semana`. */
const SEMANA_REGEX = /^\d{4}-S\d{1,2}$/;

const MS_POR_DIA = 24 * 60 * 60 * 1000;

/**
 * Etiqueta de semana (`AAAA-Snn`) de una fecha, con la misma regla que usa la app.
 *
 * Regla propia del Dojo (no ISO-8601): la semana 1 empieza el 1 de enero y cada
 * semana son 7 días, así que el año siempre termina en `S52` o `S53`.
 * Se calcula con días de calendario en UTC para que el cambio de horario (DST)
 * no desplace la etiqueta un día.
 */
function etiquetaSemana(fecha = new Date()) {
  const anio = fecha.getFullYear();
  const inicioAnio = Date.UTC(anio, 0, 1);
  const diaActual = Date.UTC(anio, fecha.getMonth(), fecha.getDate());
  const dias = Math.round((diaActual - inicioAnio) / MS_POR_DIA);
  return `${anio}-S${Math.ceil((dias + 1) / 7)}`;
}

/**
 * Etiquetas de la semana actual y la anterior. Devuelve `[anterior, actual]`.
 */
function ultimasDosSemanas(ahora = new Date()) {
  const anterior = new Date(ahora.getTime() - 7 * MS_POR_DIA);
  return [etiquetaSemana(anterior), etiquetaSemana(ahora)];
}

/**
 * Filtro de Mongo para los registros de las últimas dos semanas.
 *
 * Corrige H-04: antes se comparaba `semana` (String) con un `Date`, lo que devolvía todas las
 * semanas del año o ninguna. Ahora se comparan etiquetas.
 *
 * Los registros antiguos guardados con un formato inválido (H-11, p. ej. un ISO string) se incluyen
 * por fecha de creación para no perder historial reciente.
 */
function filtroUltimasDosSemanas(ahora = new Date()) {
  const desde = new Date(ahora.getTime() - 14 * MS_POR_DIA);

  return {
    $or: [
      { semana: { $in: ultimasDosSemanas(ahora) } },
      { semana: { $not: SEMANA_REGEX }, createdAt: { $gte: desde } },
    ],
  };
}

/**
 * Normaliza la semana recibida por la API.
 *
 * - Vacía → etiqueta de la semana actual.
 * - Válida (`AAAA-Snn`) → tal cual (sin espacios).
 * - Inválida → `null` (la ruta debe responder 400).
 */
function normalizarSemana(valor, ahora = new Date()) {
  if (valor === undefined || valor === null || valor === '') {
    return etiquetaSemana(ahora);
  }

  if (typeof valor !== 'string') {
    return null;
  }

  const limpia = valor.trim();
  return SEMANA_REGEX.test(limpia) ? limpia : null;
}

module.exports = {
  SEMANA_REGEX,
  etiquetaSemana,
  ultimasDosSemanas,
  filtroUltimasDosSemanas,
  normalizarSemana,
};
