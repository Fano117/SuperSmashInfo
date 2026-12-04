/**
 * Semana del Dojo.
 *
 * Semanas de **lunes a domingo contadas desde el primer lunes de enero**: la semana 1 va del
 * primer lunes del año a su domingo, la 2 del lunes siguiente, etc. Los días de enero anteriores
 * a ese primer lunes pertenecen a la última semana del año anterior (2026-01-01 → `2025-S52`).
 *
 * Se cuenta por la fecha porque el smash no siempre cae el mismo día: dos sesiones seguidas
 * (jueves y el miércoles siguiente) tienen que caer en semanas distintas.
 *
 * Debe coincidir con `backend/src/services/semanaService.js`.
 */

const MS_POR_DIA = 24 * 60 * 60 * 1000;

const MESES_CORTOS = [
  'ene', 'feb', 'mar', 'abr', 'may', 'jun',
  'jul', 'ago', 'sep', 'oct', 'nov', 'dic',
];

/** Primer lunes de enero (00:00 UTC) del año dado. */
function primerLunesDelAnio(anio: number): Date {
  const primero = new Date(Date.UTC(anio, 0, 1));
  const diaIso = primero.getUTCDay() || 7; // 1 = lunes … 7 = domingo
  const diasHastaLunes = (8 - diaIso) % 7; // 0 si el 1 de enero es lunes
  return new Date(primero.getTime() + diasHastaLunes * MS_POR_DIA);
}

/** Lunes (00:00 UTC) de la semana que contiene la fecha. */
function lunesDeLaSemana(fecha: Date): Date {
  const base = new Date(Date.UTC(fecha.getFullYear(), fecha.getMonth(), fecha.getDate()));
  const diaIso = base.getUTCDay() || 7; // 1 = lunes … 7 = domingo
  return new Date(base.getTime() - (diaIso - 1) * MS_POR_DIA);
}

/**
 * Etiqueta `AAAA-Snn` de la semana que contiene la fecha (lunes a domingo, contada desde el
 * primer lunes de enero). Se usan días de calendario UTC para que el DST no desplace la etiqueta.
 */
export function etiquetaSemana(fecha: Date = new Date()): string {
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

/** Lunes y domingo (00:00 UTC) de la semana de una fecha. */
export function rangoSemana(fecha: Date = new Date()): { inicio: Date; fin: Date } {
  const inicio = lunesDeLaSemana(fecha);
  return { inicio, fin: new Date(inicio.getTime() + 6 * MS_POR_DIA) };
}

/** Texto legible del rango, p. ej. `30 nov – 6 dic`. */
export function textoRangoSemana(fecha: Date = new Date()): string {
  const { inicio, fin } = rangoSemana(fecha);
  const formatear = (d: Date) =>
    `${d.getUTCDate()} ${MESES_CORTOS[d.getUTCMonth()]}`;
  return `${formatear(inicio)} – ${formatear(fin)}`;
}
