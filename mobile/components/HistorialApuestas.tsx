import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { CategoryIcons, CategoryLabels } from '@/constants/smashTheme';
import { RegistroSemanal, TipoPunto } from '@/types';

// Misma paleta que la pantalla de conteo (tema Mario/Yoshi) donde se muestra.
const Colores = {
  yellow: '#fbd000',
  white: '#ffffff',
  brown: '#5c3c0d',
};

const TIPOS: TipoPunto[] = ['dojos', 'pendejos', 'mimidos', 'castitontos', 'chescos'];

const formatearPuntos = (valor: number): string => {
  if (!Number.isFinite(valor)) return '0';
  return Number(valor.toFixed(2)).toString();
};

interface BloqueApuesta {
  id: string;
  tipo: TipoPunto | null;
  registros: RegistroSemanal[];
}

/** Agrupa los movimientos de una semana por apuesta (un bloque por apuesta resuelta). */
const agruparPorApuesta = (registros: RegistroSemanal[]): BloqueApuesta[] => {
  const bloques = new Map<string, BloqueApuesta>();

  registros.forEach((registro) => {
    const id = registro.apuesta ?? registro._id;
    const bloque = bloques.get(id) ?? { id, tipo: null, registros: [] };
    bloque.registros.push(registro);
    bloque.tipo = bloque.tipo ?? TIPOS.find((tipo) => (registro[tipo] || 0) !== 0) ?? null;
    bloques.set(id, bloque);
  });

  return [...bloques.values()];
};

interface Props {
  /** Registros de la semana con `origen === 'apuesta'`. */
  registros: RegistroSemanal[];
  nombreDe: (registro: RegistroSemanal) => string;
}

/**
 * Cambios de puntos generados por apuestas. Van aparte del conteo normal y ya están
 * incluidos en los totales del jugador (no se suman otra vez).
 */
export default function HistorialApuestas({ registros, nombreDe }: Props) {
  const bloques = useMemo(() => agruparPorApuesta(registros), [registros]);

  if (bloques.length === 0) return null;

  return (
    <View style={styles.container}>
      <Text style={styles.titulo}>🎲 CAMBIOS POR APUESTAS</Text>

      {bloques.map((bloque, indice) => (
        <View key={bloque.id} style={styles.bloque}>
          <Text style={styles.bloqueTitulo}>
            APUESTA {bloques.length > 1 ? `#${indice + 1} · ` : '· '}
            {bloque.tipo ? `${CategoryIcons[bloque.tipo]} ${CategoryLabels[bloque.tipo]}` : 'Puntos'} ·{' '}
            {bloque.registros.length} jugadores
          </Text>

          {bloque.registros.map((registro) => {
            const tipo = TIPOS.find((t) => (registro[t] || 0) !== 0);
            const valor = tipo ? registro[tipo] || 0 : 0;
            const gano = registro.rol === 'ganador';

            return (
              <View key={registro._id} style={styles.fila}>
                <View style={styles.filaInfo}>
                  <Text style={styles.nombre}>
                    {registro.rol ? (gano ? '🏆 ' : '💀 ') : ''}
                    {nombreDe(registro)}
                  </Text>
                  <Text style={styles.detalle}>{registro.detalle || 'Movimiento de apuesta'}</Text>
                </View>
                <Text style={[styles.valor, registro.rol ? (gano ? styles.gano : styles.perdio) : null]}>
                  {valor >= 0 ? '+' : ''}
                  {formatearPuntos(valor)} {tipo ? CategoryLabels[tipo] : ''}
                </Text>
              </View>
            );
          })}
        </View>
      ))}

      <Text style={styles.nota}>
        Se muestran aparte del conteo normal y ya están incluidos en los totales.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 10,
    backgroundColor: 'rgba(0,0,0,0.3)',
    borderWidth: 3,
    borderColor: Colores.brown,
  },
  titulo: {
    backgroundColor: Colores.brown,
    color: Colores.yellow,
    fontSize: 11,
    fontWeight: 'bold',
    paddingVertical: 6,
    paddingHorizontal: 8,
    letterSpacing: 1,
  },
  bloque: {
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.2)',
  },
  bloqueTitulo: {
    color: Colores.yellow,
    fontSize: 11,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 4,
  },
  filaInfo: {
    flex: 1,
  },
  nombre: {
    color: Colores.white,
    fontSize: 12,
    fontWeight: 'bold',
  },
  detalle: {
    color: Colores.white,
    fontSize: 10,
    opacity: 0.75,
    marginTop: 2,
  },
  valor: {
    color: Colores.white,
    fontSize: 12,
    fontWeight: 'bold',
    textAlign: 'right',
  },
  gano: {
    color: '#b9ffb0',
  },
  perdio: {
    color: '#ffb3ad',
  },
  nota: {
    color: Colores.white,
    fontSize: 10,
    opacity: 0.7,
    paddingVertical: 8,
    paddingHorizontal: 8,
    lineHeight: 14,
  },
});
