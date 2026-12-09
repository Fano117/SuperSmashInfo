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

/** Una semana válida va de la 1 a la 53 (un año puede tener 53 lunes contados desde el primero). */
const SEMANA_MAXIMA = 53;

/**
 * Zona horaria del Dojo. El servidor (Render) corre en UTC; sin esto, un domingo a las 19:00 en
 * México ya sería "lunes" para el servidor y una apuesta caería en la semana siguiente (T-CON-15).
 */
const ZONA_DOJO = process.env.DOJO_TIMEZONE || 'America/Mexico_City';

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
 * Fecha "local" (12:00) con el día de calendario que marca la zona del Dojo para ese instante.
 * Permite reutilizar `etiquetaSemana` (que trabaja con el día local) en cualquier zona del servidor.
 */
function fechaEnZonaDojo(instante = new Date(), zona = ZONA_DOJO) {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(instante)
      .filter((p) => p.type !== 'literal')
      .map((p) => [p.type, Number(p.value)])
  );
  return new Date(partes.year, partes.month - 1, partes.day, 12);
}

/** Etiqueta de la semana en curso según el calendario del Dojo (no el del servidor). */
function etiquetaSemanaDojo(instante = new Date()) {
  return etiquetaSemana(fechaEnZonaDojo(instante));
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
      { semana: { $in: ultimasDosSemanas(fechaEnZonaDojo(ahora)) } },
      { semana: { $not: SEMANA_REGEX }, createdAt: { $gte: desde } },
    ],
  };
}

/**
 * Normaliza la semana recibida por la API.
 *
 * - Vacía (`undefined`, `null`, `''`) → semana actual del Dojo.
 * - Válida (`AAAA-Snn`, semana 1–53) → forma canónica sin ceros a la izquierda (`2026-S01` →
 *   `2026-S1`), para que dos escrituras de la misma semana no esquiven la regla de un conteo.
 * - Inválida → `null` (la ruta debe responder 400).
 */
function normalizarSemana(valor, ahora = new Date()) {
  if (valor === undefined || valor === null || valor === '') {
    return etiquetaSemanaDojo(ahora);
  }

  if (typeof valor !== 'string') {
    return null;
  }

  const limpia = valor.trim();
  if (!SEMANA_REGEX.test(limpia)) return null;

  const [anio, semana] = limpia.split('-S').map(Number);
  if (anio < 2000 || anio > 2100 || semana < 1 || semana > SEMANA_MAXIMA) return null;
  return `${anio}-S${semana}`;
}

module.exports = {
  SEMANA_REGEX,
  ZONA_DOJO,
  etiquetaSemana,
  etiquetaSemanaDojo,
  fechaEnZonaDojo,
  ultimasDosSemanas,
  filtroUltimasDosSemanas,
  normalizarSemana,
};
