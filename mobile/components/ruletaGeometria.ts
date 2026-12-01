import { SmashColors } from '@/constants/smashTheme';

/**
 * Geometría compartida por las ruletas (la de los minijuegos y la de la pantalla de carga).
 * Evita duplicar el cálculo de las porciones del SVG y de la rotación final.
 */

export const RULETA_COLORS: string[] = [
  SmashColors.accent,
  SmashColors.tertiary,
  SmashColors.fire,
  SmashColors.dojos,
  SmashColors.chescos,
  SmashColors.mimidos,
  SmashColors.pendejos,
  SmashColors.castitontos,
];

/** Path SVG de la porción `index` de un círculo dividido en `total` porciones. */
export function createPieSlice(index: number, total: number, radius: number): string {
  const anglePerSlice = (2 * Math.PI) / total;
  const startAngle = index * anglePerSlice - Math.PI / 2;
  const endAngle = (index + 1) * anglePerSlice - Math.PI / 2;

  const x1 = radius + radius * Math.cos(startAngle);
  const y1 = radius + radius * Math.sin(startAngle);
  const x2 = radius + radius * Math.cos(endAngle);
  const y2 = radius + radius * Math.sin(endAngle);

  const largeArcFlag = anglePerSlice > Math.PI ? 1 : 0;

  return `M ${radius} ${radius} L ${x1} ${y1} A ${radius} ${radius} 0 ${largeArcFlag} 1 ${x2} ${y2} Z`;
}

/** Posición y rotación del texto dentro de la porción `index`. */
export function getTextPosition(
  index: number,
  total: number,
  radius: number
): { x: number; y: number; rotation: number } {
  const anglePerSlice = (2 * Math.PI) / total;
  const midAngle = (index + 0.5) * anglePerSlice - Math.PI / 2;
  const textRadius = radius * 0.65;

  return {
    x: radius + textRadius * Math.cos(midAngle),
    y: radius + textRadius * Math.sin(midAngle),
    rotation: (midAngle * 180) / Math.PI + 90,
  };
}

/**
 * Rotación absoluta a la que hay que llevar la ruleta para que la porción `resultIndex`
 * quede justo bajo la flecha (arriba), dando `vueltas` giros completos.
 *
 * `rotacionActual` permite encadenar giros sin que la ruleta "salte" al empezar de cero.
 */
export function calcularRotacionObjetivo(
  resultIndex: number,
  total: number,
  vueltas: number,
  rotacionActual = 0
): number {
  const segmentAngle = 360 / total;
  const segmentCenterAngle = resultIndex * segmentAngle + segmentAngle / 2;
  const objetivoBase = (360 - segmentCenterAngle + 360) % 360;
  const delta = (objetivoBase - (rotacionActual % 360) + 360) % 360;

  return rotacionActual + vueltas * 360 + delta;
}
