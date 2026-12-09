import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import Svg, { G, Path, Text as SvgText } from 'react-native-svg';
import { SmashColors, SmashFonts, SmashSpacing } from '@/constants/smashTheme';
import {
  RULETA_COLORS,
  calcularRotacionObjetivo,
  createPieSlice,
  getTextPosition,
} from './ruletaGeometria';

/**
 * Ruleta decorativa 100 % offline para la pantalla de carga.
 *
 * Solo gira cuando el usuario toca la pantalla (la pantalla de carga incrementa `toques`). Cada
 * giro elimina a un jugador; cuando queda uno solo se muestra como campeón y el ciclo vuelve a
 * empezar con los cuatro, esperando de nuevo un toque. No usa red ni acelerómetro.
 */

const JUGADORES_CARGA = ['Fano', 'Chino', 'MikeyN', 'MikeyB'];

const SIZE = 180;
const BORDER = 5;
const SVG_SIZE = SIZE - BORDER * 2;
const RADIUS = SVG_SIZE / 2;

const GIRO_MS = 1900;
const MARGEN_GIRO_MS = 100;
const RESULTADO_MS = 1000;
const CAMPEON_MS = 2200;
const VUELTAS = 4;

type Paso = 'espera' | 'girando' | 'resultado' | 'campeon';

interface RuletaCargaProps {
  /** Contador de toques en la pantalla: cada incremento lanza un giro si la ruleta está en espera. */
  toques: number;
}

export default function RuletaCarga({ toques }: RuletaCargaProps) {
  const [jugadores, setJugadores] = useState<string[]>(JUGADORES_CARGA);
  const [eliminados, setEliminados] = useState<string[]>([]);
  const [paso, setPaso] = useState<Paso>('espera');
  const [resaltado, setResaltado] = useState<string | null>(null);

  const rotacion = useRef(new Animated.Value(0)).current;
  const rotacionActual = useRef(0);
  const pulso = useRef(new Animated.Value(1)).current;
  const jugadoresRef = useRef(jugadores);
  const pasoRef = useRef<Paso>(paso);
  const toquesVistos = useRef(toques);

  useEffect(() => {
    jugadoresRef.current = jugadores;
  }, [jugadores]);

  useEffect(() => {
    pasoRef.current = paso;
  }, [paso]);

  // Girar solo con un toque nuevo y solo si la ruleta está quieta (los toques durante el giro se ignoran)
  useEffect(() => {
    if (toques === toquesVistos.current) return;
    toquesVistos.current = toques;
    if (pasoRef.current === 'espera') setPaso('girando');
  }, [toques]);

  // Giro. El avance al siguiente paso se programa con un temporizador (no con el callback de
  // fin de animación nativa, que en algunos dispositivos solo llega tras un toque en pantalla).
  useEffect(() => {
    if (paso !== 'girando') return;

    const total = jugadores.length;
    if (total === 0) return;

    const indice = Math.floor(Math.random() * total);
    const elegido = jugadores[indice] ?? null;
    const destino = calcularRotacionObjetivo(
      indice,
      total,
      VUELTAS,
      rotacionActual.current
    );

    const animacion = Animated.timing(rotacion, {
      toValue: destino,
      duration: GIRO_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animacion.start();
    rotacionActual.current = destino;

    const timer = setTimeout(() => {
      setResaltado(elegido);
      setPaso('resultado');
    }, GIRO_MS + MARGEN_GIRO_MS);

    return () => {
      clearTimeout(timer);
      animacion.stop();
    };
  }, [paso, jugadores, rotacion]);

  // Resultado: eliminar al elegido (o coronarlo si es el último)
  useEffect(() => {
    if (paso !== 'resultado' || !resaltado) return;

    const timer = setTimeout(() => {
      const restantes = jugadoresRef.current.filter((jugador) => jugador !== resaltado);

      setEliminados((previos) => [...previos, resaltado]);
      setJugadores(restantes);
      setResaltado(null);
      setPaso(restantes.length <= 1 ? 'campeon' : 'espera');
    }, RESULTADO_MS);

    return () => clearTimeout(timer);
  }, [paso, resaltado]);

  // Campeón: reiniciar el ciclo con los cuatro jugadores
  useEffect(() => {
    if (paso !== 'campeon') return;

    const timer = setTimeout(() => {
      setJugadores(JUGADORES_CARGA);
      setEliminados([]);
      setPaso('espera');
    }, CAMPEON_MS);

    return () => clearTimeout(timer);
  }, [paso]);

  // Pequeño rebote al anunciar el resultado
  useEffect(() => {
    if (paso !== 'resultado') return;
    pulso.setValue(0.6);
    Animated.spring(pulso, {
      toValue: 1,
      friction: 3,
      tension: 90,
      useNativeDriver: true,
    }).start();
  }, [paso, pulso]);

  const spin = rotacion.interpolate({
    inputRange: [0, 360],
    outputRange: ['0deg', '360deg'],
  });

  const esCampeon = paso === 'campeon' && jugadores.length === 1;

  return (
    <View
      style={styles.container}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Text style={styles.label}>SORTEO DE CARGA</Text>

      {esCampeon ? (
        <Animated.View style={[styles.campeon, { transform: [{ scale: pulso }] }]}>
          <Text style={styles.campeonEmoji}>🏆</Text>
          <Text style={styles.campeonNombre}>{jugadores[0]}</Text>
          <Text style={styles.campeonTexto}>¡GANÓ LA RULETA!</Text>
        </Animated.View>
      ) : (
        <>
          <View style={styles.ruletaContainer}>
            <View style={styles.arrow}>
              <Text style={styles.arrowText}>▼</Text>
            </View>

            <Animated.View style={[styles.ruleta, { transform: [{ rotate: spin }] }]}>
              <Svg width={SVG_SIZE} height={SVG_SIZE}>
                <G>
                  {jugadores.map((jugador, index) => {
                    const color = RULETA_COLORS[index % RULETA_COLORS.length];
                    const textPos = getTextPosition(index, jugadores.length, RADIUS);

                    return (
                      <G key={jugador}>
                        <Path
                          d={createPieSlice(index, jugadores.length, RADIUS)}
                          fill={color}
                          stroke={SmashColors.shadow}
                          strokeWidth={2}
                        />
                        <SvgText
                          x={textPos.x}
                          y={textPos.y}
                          fill={SmashColors.text}
                          fontSize={12}
                          fontWeight="bold"
                          textAnchor="middle"
                          rotation={textPos.rotation}
                          origin={`${textPos.x}, ${textPos.y}`}
                        >
                          {jugador}
                        </SvgText>
                      </G>
                    );
                  })}
                </G>
              </Svg>
            </Animated.View>
          </View>

          <Animated.Text style={[styles.resultado, { transform: [{ scale: pulso }] }]}>
            {paso === 'resultado' && resaltado
              ? `SALIÓ: ${resaltado}`
              : paso === 'espera'
                ? 'TOCA LA PANTALLA PARA GIRAR'
                : ' '}
          </Animated.Text>
        </>
      )}

      {eliminados.length > 0 && (
        <View style={styles.eliminadosRow}>
          {eliminados.map((nombre) => (
            <Text key={nombre} style={styles.eliminado}>
              {nombre}
            </Text>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    marginBottom: SmashSpacing.md,
  },
  label: {
    fontFamily: SmashFonts.pixel,
    fontSize: 8,
    color: SmashColors.textDark,
    letterSpacing: 2,
    marginBottom: SmashSpacing.md,
  },
  ruletaContainer: {
    position: 'relative',
    width: SIZE,
    height: SIZE,
  },
  arrow: {
    position: 'absolute',
    top: -15,
    left: SIZE / 2 - 10,
    width: 20,
    height: 20,
    zIndex: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowText: {
    fontSize: 18,
    color: SmashColors.dojos,
    textShadowColor: SmashColors.shadow,
    textShadowOffset: { width: 2, height: 2 },
    textShadowRadius: 0,
  },
  ruleta: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    borderWidth: BORDER,
    borderColor: SmashColors.border,
    backgroundColor: SmashColors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  resultado: {
    fontFamily: SmashFonts.mono,
    fontSize: 18,
    textAlign: 'center',
    color: SmashColors.dojos,
    marginTop: SmashSpacing.xs,
    height: 22,
  },
  eliminadosRow: {
    flexDirection: 'row',
    gap: SmashSpacing.sm,
    marginTop: SmashSpacing.xs,
  },
  eliminado: {
    fontFamily: SmashFonts.mono,
    fontSize: 14,
    color: SmashColors.textDark,
    textDecorationLine: 'line-through',
  },
  campeon: {
    width: SIZE,
    height: SIZE,
    borderWidth: 4,
    borderColor: SmashColors.dojos,
    backgroundColor: SmashColors.secondary,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SmashSpacing.sm,
  },
  campeonEmoji: {
    fontSize: 42,
    marginBottom: SmashSpacing.xs,
  },
  campeonNombre: {
    fontFamily: SmashFonts.mono,
    fontSize: 28,
    color: SmashColors.dojos,
  },
  campeonTexto: {
    fontFamily: SmashFonts.pixel,
    fontSize: 7,
    color: SmashColors.text,
    marginTop: SmashSpacing.xs,
  },
});
