/**
 * Utilidades de dinero (montos con 2 decimales).
 *
 * Se trabaja en centavos enteros para que repartir un gasto no pierda ni invente centavos:
 * 100 / 3 → [33.34, 33.33, 33.33] (suma exactamente 100).
 */

/** Convierte un monto a centavos enteros. */
export function aCentavos(monto: number): number {
  return Math.round(monto * 100);
}

/**
 * Divide `total` entre `partes` jugadores. Los centavos sobrantes se asignan uno a uno a los
 * primeros, así la suma de las partes es exactamente el total.
 */
export function dividirMonto(total: number, partes: number): number[] {
  if (!Number.isInteger(partes) || partes <= 0) return [];
  const centavos = aCentavos(total);
  const base = Math.floor(centavos / partes);
  const sobrante = centavos - base * partes;
  return Array.from({ length: partes }, (_, i) => (base + (i < sobrante ? 1 : 0)) / 100);
}

/** Interpreta un monto escrito por el usuario aceptando coma o punto decimal ("12,5" o "12.5"). */
export function leerMonto(texto: string): number {
  const limpio = texto.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(limpio)) return NaN;
  return Math.round(Number(limpio) * 100) / 100;
}
