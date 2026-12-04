/**
 * Semanas del Dojo.
 *
 * El proyecto guarda la semana como **String** con formato `AAAA-Snn` (p. ej. `2026-S49`), no como
 * fecha. Este módulo centraliza su cálculo y los filtros de Mongo para que backend y cliente usen
 * la misma regla (la app la genera en `mobile/utils/semana.ts`).
 *
 * Formato: semanas **de lunes a domingo contadas desde el primer lunes de enero**. La semana 1 va
 * del primer lunes del año a su domingo, la 2 del lunes siguiente, etc. Los días de enero anteriores
 * a ese primer lunes pertenecen a la última semana del año anterior (p. ej. 2026-01-01 → `2025-S52`).
 * Se cuenta por la fecha porque el smash no cae siempre el mismo día: dos sesiones seguidas (jueves
 * y el miércoles siguiente) deben quedar en semanas distintas.
 */

/** Formato aceptado para `RegistroSemanal.semana`. */
const SEMANA_REGEX = /^\d{4}-S\d{1,2}$/;

const MS_POR_DIA = 24 * 60 * 60 * 1000;

/** Primer lunes de enero (00:00 UTC) del año dado. */
function primerLunesDelAnio(anio) {
  const primero = new Date(Date.UTC(anio, 0, 1));
  const diaIso = primero.getUTCDay() || 7; // 1 = lunes … 7 = domingo
  const diasHastaLunes = (8 - diaIso) % 7; // 0 si el 1 de enero es lunes
  return new Date(primero.getTime() + diasHastaLunes * MS_POR_DIA);
}

/**
 * Etiqueta de semana (`AAAA-Snn`) de una fecha: lunes a domingo desde el primer lunes de enero.
 *
 * Se calcula con días de calendario en UTC para que el cambio de horario (DST)
 * no desplace la etiqueta un día.
 */
function etiquetaSemana(fecha = new Date()) {
  const dia = Date.UTC(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
  let anio = fecha.getFullYear();
  let inicio = primerLunesDelAnio(anio);

  // Enero antes del primer lunes: es la última semana del año anterior.
  if (dia < inicio.getTime()) {
    anio -= 1;
    inicio = primerLunesDelAnio(anio);
  }

  const semana = Math.floor((dia - inicio.getTime()) / (7 * MS_POR_DIA)) + 1;
  return `${anio}-S${semana}`;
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
