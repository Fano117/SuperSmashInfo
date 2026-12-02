import { StyleSheet, View, Text, ScrollView, Alert, ActivityIndicator, TextInput, TouchableOpacity } from 'react-native';
import { useState, useRef } from 'react';
import { useApp } from '@/context/AppContext';
import { SmashColors, SmashSpacing, CategoryLabels, CategoryIcons } from '@/constants/smashTheme';
import SmashButton from '@/components/SmashButton';
import SmashCard from '@/components/SmashCard';
import Ruleta from '@/components/Ruleta';
import PasswordModal from '@/components/PasswordModal';
import { useAuthGate } from '@/hooks/useAuthGate';
import { SnakeGame, FlappyYoshi, TetrisGame, PacManGame } from '@/components/games';
import { crearApuesta, resolverApuesta, cancelarApuesta } from '@/services/api';
import { TipoPunto, RolApuesta } from '@/types';

type ModoRuleta = 'numeros' | 'integrantes';

interface ResultadoApuesta {
  nombre: string;
  tipoPunto: TipoPunto;
  cantidad: number;
  participantes: number;
  premio: number;
  esPuntoBueno: boolean;
  cambios: { nombre: string; delta: number; rol?: RolApuesta }[];
}

/** Acepta coma o punto decimal (0,5 / 0.5). Devuelve NaN si no es número. */
const parseCantidad = (texto: string): number => {
  const limpio = texto.replace(',', '.').trim();
  if (limpio === '') return NaN;
  const valor = Number(limpio);
  return Number.isFinite(valor) ? valor : NaN;
};

/** Muestra hasta 2 decimales sin ruido de coma flotante (0.30000000004 → 0.3). */
const formatearPuntos = (valor: number): string => {
  if (!Number.isFinite(valor)) return '0';
  return Number(valor.toFixed(2)).toString();
};

export default function MinijuegoScreen() {
  const { usuarios, loading, refreshUsuarios } = useApp();
  const [modo, setModo] = useState<ModoRuleta>('numeros');
  const [numCampos, setNumCampos] = useState(6);
  const [participantesSeleccionados, setParticipantesSeleccionados] = useState<string[]>([]);
  const [tipoPunto, setTipoPunto] = useState<TipoPunto>('dojos');
  const [cantidad, setCantidad] = useState('0');
  const [resultado, setResultado] = useState<string | null>(null);
  const [apuestaId, setApuestaId] = useState<string | null>(null);
  const [ganadorSeleccionado, setGanadorSeleccionado] = useState<string | null>(null);
  const [procesando, setProcesando] = useState(false);
  const [cancelando, setCancelando] = useState(false);
  const [resultadoApuesta, setResultadoApuesta] = useState<ResultadoApuesta | null>(null);
  const [showSnake, setShowSnake] = useState(false);
  const [showFlappy, setShowFlappy] = useState(false);
  const [showTetris, setShowTetris] = useState(false);
  const [showPacman, setShowPacman] = useState(false);
  const [jugadorActivo, setJugadorActivo] = useState<string | null>(null);
  // Guardar un récord es una escritura en el servidor: exige autorización
  const authRecords = useAuthGate();
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Evitan que un doble disparo del modal cree/resuelva la apuesta dos veces
  const creandoApuestaRef = useRef(false);
  const resolviendoApuestaRef = useRef(false);

  // Estado para modal de contraseña
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [showPasswordModalResolver, setShowPasswordModalResolver] = useState(false);

  const opciones = modo === 'numeros'
    ? Array.from({ length: numCampos }, (_, i) => (i + 1).toString())
    : usuarios.map(u => u.nombre);

  // --- Apuestas -------------------------------------------------------------
  // Con dojos el elegido es el GANADOR; con el resto de puntos es el PERDEDOR
  // (recibe el pozo de puntos "malos"). La aritmética es la misma en ambos casos.
  const esPuntoBueno = tipoPunto === 'dojos';
  const objetivoLabel = esPuntoBueno ? 'GANADOR' : 'PERDEDOR';
  const cantidadNumero = parseCantidad(cantidad);
  const cantidadValida = Number.isFinite(cantidadNumero) && cantidadNumero > 0;
  const pozo = cantidadValida ? cantidadNumero * participantesSeleccionados.length : 0;
  const premioNeto = cantidadValida
    ? cantidadNumero * Math.max(participantesSeleccionados.length - 1, 0)
    : 0;
  const participantesSinSaldo = participantesSeleccionados.flatMap((id) => {
    const usuario = usuarios.find(u => u._id === id);
    if (!usuario) return [];
    return (usuario[tipoPunto] || 0) < cantidadNumero ? [usuario.nombre] : [];
  });
  const puedeCrearApuesta =
    participantesSeleccionados.length >= 2 &&
    cantidadValida &&
    participantesSinSaldo.length === 0 &&
    !procesando;

  const toggleParticipante = (usuarioId: string) => {
    if (participantesSeleccionados.includes(usuarioId)) {
      setParticipantesSeleccionados(prev => prev.filter(id => id !== usuarioId));
    } else {
      setParticipantesSeleccionados(prev => [...prev, usuarioId]);
    }
  };

  const handleCrearApuesta = () => {
    if (participantesSeleccionados.length < 2) {
      Alert.alert('⚠️ ATENCION', 'Selecciona al menos 2 participantes');
      return;
    }

    if (!cantidadValida) {
      Alert.alert('⚠️ ATENCION', 'Ingresa una cantidad válida (mayor que 0)');
      return;
    }

    if (participantesSinSaldo.length > 0) {
      Alert.alert(
        '⚠️ SALDO INSUFICIENTE',
        `${participantesSinSaldo.join(', ')} no tiene${participantesSinSaldo.length === 1 ? '' : 'n'} ${cantidadNumero} ${CategoryLabels[tipoPunto].toLowerCase()}. Solo se puede apostar con puntos existentes.`
      );
      return;
    }

    // Mostrar modal de contraseña
    setShowPasswordModal(true);
  };

  const handleCrearApuestaConfirmado = async () => {
    if (creandoApuestaRef.current) return;
    creandoApuestaRef.current = true;

    try {
      setProcesando(true);
      const apuesta = await crearApuesta(participantesSeleccionados, tipoPunto, cantidadNumero);
      setApuestaId(apuesta._id);
      setResultadoApuesta(null);
    } catch (error) {
      Alert.alert('❌ ERROR', error instanceof Error ? error.message : 'Error al crear apuesta');
    } finally {
      creandoApuestaRef.current = false;
      setProcesando(false);
    }
  };

  const handleResultadoRuleta = (resultado: string, index: number) => {
    setResultado(resultado);
    Alert.alert('🎯 RESULTADO', `Ha salido: ${resultado}`);
  };

  // Seleccionar jugador para récords (requiere autorización porque escribe en el servidor)
  const seleccionarJugadorRecord = (id: string) => {
    if (jugadorActivo === id) {
      setJugadorActivo(null);
      return;
    }
    authRecords.pedirAutorizacion(() => setJugadorActivo(id));
  };

  const handleResolverApuesta = () => {
    if (!apuestaId || !ganadorSeleccionado) {
      Alert.alert('⚠️ ATENCION', `Selecciona un ${objetivoLabel.toLowerCase()}`);
      return;
    }

    // La resolución mueve puntos: exige contraseña
    setShowPasswordModalResolver(true);
  };

  const confirmarResolverApuesta = async () => {
    if (!apuestaId || !ganadorSeleccionado) return;
    if (resolviendoApuestaRef.current) return;
    resolviendoApuestaRef.current = true;

    try {
      setProcesando(true);
      const ganador = usuarios.find(u => u._id === ganadorSeleccionado);
      const premio = cantidadNumero * (participantesSeleccionados.length - 1);

      const resuelta = await resolverApuesta(apuestaId, ganadorSeleccionado);
      await refreshUsuarios();

      const cambios = (resuelta.cambios ?? []).map((cambio) => ({
        nombre:
          typeof cambio.usuario === 'string'
            ? usuarios.find(u => u._id === cambio.usuario)?.nombre ?? 'Jugador'
            : cambio.usuario.nombre,
        delta: cambio.delta,
        rol: cambio.rol,
      }));

      setResultadoApuesta({
        nombre: ganador?.nombre ?? 'Jugador',
        tipoPunto,
        cantidad: cantidadNumero,
        participantes: participantesSeleccionados.length,
        premio,
        esPuntoBueno,
        cambios,
      });
      resetApuesta();
    } catch (error) {
      Alert.alert('❌ ERROR', error instanceof Error ? error.message : 'Error al resolver apuesta');
    } finally {
      resolviendoApuestaRef.current = false;
      setProcesando(false);
    }
  };

  const resetApuesta = () => {
    setApuestaId(null);
    setGanadorSeleccionado(null);
    setParticipantesSeleccionados([]);
  };

  const confirmarCancelarApuesta = async () => {
    if (!apuestaId) return;

    try {
      setCancelando(true);
      await cancelarApuesta(apuestaId);
      resetApuesta();
      setResultadoApuesta(null);
    } catch (error) {
      Alert.alert('❌ ERROR', error instanceof Error ? error.message : 'Error al cancelar apuesta');
    } finally {
      setCancelando(false);
    }
  };

  const handleCancelarApuesta = () => {
    if (!apuestaId) return;
    Alert.alert(
      '¿CANCELAR APUESTA?',
      'No se moverá ningún punto. La apuesta quedará anulada.',
      [
        { text: 'VOLVER', style: 'cancel' },
        { text: 'CANCELAR', style: 'destructive', onPress: confirmarCancelarApuesta },
      ]
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={SmashColors.accent} />
        <Text style={styles.loadingText}>LOADING...</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
      <View style={styles.container}>
        {/* Modo de Ruleta */}
        <SmashCard style={styles.card}>
          <Text style={styles.sectionTitle}>MODO DE RULETA</Text>
          <View style={styles.modoButtons}>
            <SmashButton
              title="🔢 NUMEROS"
              onPress={() => setModo('numeros')}
              variant={modo === 'numeros' ? 'accent' : 'secondary'}
              style={styles.modoButton}
            />
            <SmashButton
              title="👥 INTEGRANTES"
              onPress={() => setModo('integrantes')}
              variant={modo === 'integrantes' ? 'accent' : 'secondary'}
              style={styles.modoButton}
            />
          </View>

          {modo === 'numeros' && (
            <View style={styles.camposContainer}>
              <Text style={styles.label}>NUMERO DE CAMPOS:</Text>
              <View style={styles.camposButtons}>
                {[2, 4, 6, 8, 10].map(n => (
                  <SmashButton
                    key={n}
                    title={n.toString()}
                    onPress={() => setNumCampos(n)}
                    variant={numCampos === n ? 'fire' : 'secondary'}
                    style={styles.campoButton}
                  />
                ))}
              </View>
            </View>
          )}
        </SmashCard>

        {/* Ruleta */}
        <SmashCard style={styles.card}>
          <Text style={styles.sectionTitle}>🎰 RULETA</Text>
          {resultado && (
            <View style={styles.resultadoContainer}>
              <Text style={styles.resultadoLabel}>RESULTADO:</Text>
              <Text style={styles.resultadoText}>{resultado}</Text>
            </View>
          )}
          <Ruleta key={opciones.join('|')} opciones={opciones} onResultado={handleResultadoRuleta} />
        </SmashCard>

        {/* Titulo Minijuego - Long press 3s en dados abre Snake */}
        <View style={styles.titleContainer}>
          <TouchableOpacity
            onPressIn={() => {
              longPressTimer.current = setTimeout(() => {
                setShowSnake(true);
              }, 3000);
            }}
            onPressOut={() => {
              if (longPressTimer.current) {
                clearTimeout(longPressTimer.current);
                longPressTimer.current = null;
              }
            }}
          >
            <Text style={styles.title}>🎲 MINIJUEGO 🎲</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.subtitle}>ROBO DE PUNTOS</Text>

        {/* Seccion Minijuegos Arcade */}
        <SmashCard style={styles.card}>
          <Text style={styles.sectionTitle}>🕹️ ARCADE</Text>
          <Text style={styles.label}>JUGADOR PARA RÉCORDS:</Text>
          <View style={styles.jugadorRow}>
            {usuarios.map(usuario => (
              <SmashButton
                key={usuario._id}
                title={usuario.nombre}
                onPress={() => seleccionarJugadorRecord(usuario._id)}
                variant={jugadorActivo === usuario._id ? 'primary' : 'secondary'}
                style={styles.jugadorChip}
              />
            ))}
          </View>
          <Text style={styles.jugadorHint}>
            {jugadorActivo
              ? `Récord a nombre de ${usuarios.find(u => u._id === jugadorActivo)?.nombre ?? 'jugador'}`
              : 'Elige quién juega para guardar su récord'}
          </Text>

          <View style={styles.gamesGrid}>
            <SmashButton
              title="🐍 SNAKE"
              onPress={() => setShowSnake(true)}
              variant="accent"
              style={styles.gameButton}
            />
            <SmashButton
              title="🥚 FLAPPY"
              onPress={() => setShowFlappy(true)}
              variant="accent"
              style={styles.gameButton}
            />
            <SmashButton
              title="🧱 TETRIS"
              onPress={() => setShowTetris(true)}
              variant="accent"
              style={styles.gameButton}
            />
            <SmashButton
              title="👻 PACMAN"
              onPress={() => setShowPacman(true)}
              variant="accent"
              style={styles.gameButton}
            />
          </View>
        </SmashCard>

        {/* Games Modals */}
        <SnakeGame visible={showSnake} onClose={() => setShowSnake(false)} usuarioId={jugadorActivo || undefined} />
        <FlappyYoshi visible={showFlappy} onClose={() => setShowFlappy(false)} usuarioId={jugadorActivo || undefined} />
        <TetrisGame visible={showTetris} onClose={() => setShowTetris(false)} usuarioId={jugadorActivo || undefined} />
        <PacManGame visible={showPacman} onClose={() => setShowPacman(false)} usuarioId={jugadorActivo || undefined} />

        {/* Resultado de la última apuesta (feedback en pantalla) */}
        {resultadoApuesta && !apuestaId && (
          <SmashCard style={styles.card}>
            <Text style={styles.sectionTitle}>✅ APUESTA RESUELTA</Text>
            <Text style={styles.resultadoApuestaNombre}>{resultadoApuesta.nombre}</Text>
            <Text style={styles.resultadoApuestaTexto}>
              {resultadoApuesta.esPuntoBueno
                ? `Ganó +${formatearPuntos(resultadoApuesta.premio)} ${CategoryLabels[resultadoApuesta.tipoPunto]} (neto)`
                : `Perdió la apuesta y recibió +${formatearPuntos(resultadoApuesta.premio)} ${CategoryLabels[resultadoApuesta.tipoPunto]}`}
            </Text>
            <Text style={styles.apuestaInfoSub}>
              {resultadoApuesta.participantes} jugadores apostaron{' '}
              {formatearPuntos(resultadoApuesta.cantidad)} cada uno.{' '}
              {resultadoApuesta.esPuntoBueno
                ? `Cada perdedor aportó ${formatearPuntos(resultadoApuesta.cantidad)}.`
                : `A los demás se les descontaron ${formatearPuntos(resultadoApuesta.cantidad)}.`}
            </Text>
            {resultadoApuesta.cambios.map((cambio) => (
              <Text key={cambio.nombre} style={styles.apuestaInfoSub}>
                {cambio.rol === 'ganador' ? '🏆' : '💀'} {cambio.nombre}:{' '}
                {cambio.delta >= 0 ? '+' : ''}
                {formatearPuntos(cambio.delta)} {CategoryLabels[resultadoApuesta.tipoPunto]}
              </Text>
            ))}
            <SmashButton
              title="NUEVA APUESTA"
              onPress={() => setResultadoApuesta(null)}
              variant="accent"
              fullWidth
            />
          </SmashCard>
        )}

        {/* Configurar Apuesta */}
        <SmashCard style={styles.card}>
          <Text style={styles.sectionTitle}>⚔️ APUESTAS</Text>

          {!apuestaId ? (
            <>
              <Text style={styles.label}>PARTICIPANTES (saldo de {CategoryLabels[tipoPunto]}):</Text>
              <View style={styles.participantesContainer}>
                {usuarios.map(usuario => {
                  const seleccionado = participantesSeleccionados.includes(usuario._id);
                  const saldo = usuario[tipoPunto] || 0;
                  const insuficiente = cantidadValida && saldo < cantidadNumero;
                  return (
                    <SmashButton
                      key={usuario._id}
                      title={`${usuario.nombre} (${formatearPuntos(saldo)})${insuficiente ? ' ⚠' : ''}`}
                      onPress={() => toggleParticipante(usuario._id)}
                      variant={seleccionado ? 'accent' : 'secondary'}
                      style={styles.participanteButton}
                    />
                  );
                })}
              </View>

              <Text style={styles.label}>TIPO DE PUNTO:</Text>
              <View style={styles.tipoButtons}>
                {(['dojos', 'pendejos', 'chescos', 'mimidos', 'castitontos'] as TipoPunto[]).map(tipo => (
                  <SmashButton
                    key={tipo}
                    title={`${CategoryIcons[tipo]} ${CategoryLabels[tipo]}`}
                    onPress={() => setTipoPunto(tipo)}
                    variant={tipoPunto === tipo ? 'fire' : 'secondary'}
                    style={styles.tipoButton}
                  />
                ))}
              </View>

              <Text style={styles.apuestaHint}>
                {esPuntoBueno
                  ? 'Con DOJOS el jugador elegido es el GANADOR y se lleva el pozo.'
                  : `Con ${CategoryLabels[tipoPunto]} el jugador elegido es el PERDEDOR y recibe el pozo.`}
              </Text>

              <Text style={styles.label}>CANTIDAD POR JUGADOR:</Text>
              <TextInput
                style={styles.input}
                value={cantidad}
                onChangeText={(valor) => setCantidad(valor.replace(',', '.'))}
                placeholder="0.5"
                placeholderTextColor={SmashColors.textDark}
                keyboardType="decimal-pad"
              />

              {cantidadValida && participantesSinSaldo.length > 0 && (
                <Text style={styles.warningText}>
                  Sin saldo suficiente: {participantesSinSaldo.join(', ')}. Baja la cantidad o quita a ese jugador.
                </Text>
              )}

              {participantesSeleccionados.length >= 2 && cantidadValida && (
                <View style={styles.pozoBox}>
                  <Text style={styles.pozoTitle}>
                    POZO: {formatearPuntos(pozo)} {CategoryLabels[tipoPunto]}
                  </Text>
                  <Text style={styles.pozoSub}>
                    Cada uno aporta {formatearPuntos(cantidadNumero)}. El {objetivoLabel.toLowerCase()} recibe{' '}
                    +{formatearPuntos(premioNeto)} y cada uno de los otros {participantesSeleccionados.length - 1} pierde{' '}
                    {formatearPuntos(cantidadNumero)}.
                  </Text>
                  <Text style={styles.pozoSub}>
                    Solo se apuesta con los puntos que ya tiene cada jugador.
                  </Text>
                </View>
              )}

              <SmashButton
                title={procesando ? "CREANDO..." : "🎲 CREAR APUESTA"}
                onPress={handleCrearApuesta}
                variant="accent"
                fullWidth
                disabled={!puedeCrearApuesta}
              />
            </>
          ) : (
            <>
              <View style={styles.apuestaInfo}>
                <Text style={styles.apuestaInfoText}>
                  {participantesSeleccionados.length} jugadores × {formatearPuntos(cantidadNumero)}{' '}
                  {CategoryLabels[tipoPunto]}
                </Text>
                <Text style={styles.apuestaInfoSub}>
                  Pozo: {formatearPuntos(pozo)} {CategoryLabels[tipoPunto]} · El{' '}
                  {objetivoLabel.toLowerCase()} recibe {formatearPuntos(premioNeto)}
                </Text>
              </View>

              <Text style={styles.label}>SELECCIONA EL {objetivoLabel}:</Text>
              <View style={styles.participantesContainer}>
                {participantesSeleccionados.map(id => {
                  const usuario = usuarios.find(u => u._id === id);
                  return (
                    <SmashButton
                      key={id}
                      title={`${esPuntoBueno ? '🏆' : '💀'} ${usuario?.nombre}`}
                      onPress={() => setGanadorSeleccionado(id)}
                      variant={ganadorSeleccionado === id ? 'fire' : 'secondary'}
                      style={styles.participanteButton}
                    />
                  );
                })}
              </View>

              <SmashButton
                title={procesando ? "RESOLVIENDO..." : `✅ CONFIRMAR ${objetivoLabel}`}
                onPress={handleResolverApuesta}
                variant="accent"
                fullWidth
                disabled={procesando || !ganadorSeleccionado}
                style={styles.confirmarButton}
              />

              <SmashButton
                title={cancelando ? "CANCELANDO..." : "❌ CANCELAR APUESTA"}
                onPress={handleCancelarApuesta}
                variant="secondary"
                fullWidth
                disabled={cancelando || procesando}
              />
            </>
          )}
        </SmashCard>
      </View>

      {/* Modal: Contraseña para crear apuesta */}
      <PasswordModal
        visible={showPasswordModal}
        onCancel={() => setShowPasswordModal(false)}
        onSuccess={() => {
          setShowPasswordModal(false);
          handleCrearApuestaConfirmado();
        }}
        title="🔐 AUTORIZACIÓN REQUERIDA"
      />

      {/* Modal: Contraseña para resolver apuesta */}
      <PasswordModal
        visible={showPasswordModalResolver}
        onCancel={() => setShowPasswordModalResolver(false)}
        onSuccess={() => {
          setShowPasswordModalResolver(false);
          confirmarResolverApuesta();
        }}
        title="🔐 RESOLVER APUESTA"
      />

      {/* Modal: Contraseña para guardar récords arcade */}
      <PasswordModal
        visible={authRecords.visible}
        onCancel={authRecords.cancelar}
        onSuccess={authRecords.confirmar}
        title="🔐 RÉCORDS ARCADE"
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollView: {
    flex: 1,
    backgroundColor: SmashColors.primary,
  },
  scrollContent: {
    flexGrow: 1,
  },
  container: {
    padding: SmashSpacing.lg,
    paddingBottom: SmashSpacing.xxl,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: SmashColors.primary,
  },
  loadingText: {
    fontSize: 14,
    color: SmashColors.textDark,
    marginTop: SmashSpacing.md,
    fontWeight: 'bold',
  },
  titleContainer: {
    alignItems: 'center',
  },
  title: {
    fontSize: 22,
    fontWeight: 'bold',
    color: SmashColors.fire,
    textAlign: 'center',
    marginBottom: SmashSpacing.xs,
    letterSpacing: 1,
  },
  subtitle: {
    fontSize: 12,
    color: SmashColors.textDark,
    textAlign: 'center',
    marginBottom: SmashSpacing.lg,
    fontWeight: 'bold',
  },
  card: {
    marginBottom: SmashSpacing.lg,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: SmashColors.text,
    marginBottom: SmashSpacing.md,
    textAlign: 'center',
  },
  label: {
    fontSize: 10,
    fontWeight: 'bold',
    color: SmashColors.textDark,
    marginBottom: SmashSpacing.sm,
    marginTop: SmashSpacing.sm,
  },
  modoButtons: {
    flexDirection: 'row',
    gap: SmashSpacing.sm,
  },
  modoButton: {
    flex: 1,
  },
  camposContainer: {
    marginTop: SmashSpacing.md,
  },
  camposButtons: {
    flexDirection: 'row',
    gap: SmashSpacing.sm,
    flexWrap: 'wrap',
  },
  campoButton: {
    width: 50,
    paddingVertical: SmashSpacing.sm,
    paddingHorizontal: 0,
    minHeight: 0,
  },
  resultadoContainer: {
    alignItems: 'center',
    marginBottom: SmashSpacing.md,
    padding: SmashSpacing.md,
    backgroundColor: SmashColors.tertiary,
    borderRadius: 0,
  },
  resultadoLabel: {
    fontSize: 12,
    fontWeight: 'bold',
    color: SmashColors.textDark,
    marginBottom: SmashSpacing.xs,
  },
  resultadoText: {
    fontSize: 24,
    fontWeight: 'bold',
    color: SmashColors.dojos,
  },
  participantesContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SmashSpacing.sm,
  },
  participanteButton: {
    paddingVertical: SmashSpacing.sm,
    paddingHorizontal: SmashSpacing.md,
    minHeight: 0,
  },
  tipoButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SmashSpacing.sm,
  },
  tipoButton: {
    paddingVertical: SmashSpacing.sm,
    paddingHorizontal: SmashSpacing.md,
    minHeight: 0,
  },
  input: {
    height: 40,
    backgroundColor: SmashColors.secondary,
    borderWidth: 3,
    borderColor: SmashColors.border,
    color: SmashColors.text,
    fontSize: 18,
    fontWeight: 'bold',
    paddingHorizontal: SmashSpacing.md,
    marginBottom: SmashSpacing.md,
    textAlign: 'center',
  },
  apuestaInfo: {
    backgroundColor: SmashColors.tertiary,
    padding: SmashSpacing.md,
    marginBottom: SmashSpacing.md,
    alignItems: 'center',
    borderWidth: 3,
    borderColor: SmashColors.border,
  },
  apuestaInfoText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: SmashColors.text,
  },
  apuestaInfoSub: {
    fontSize: 12,
    color: SmashColors.textDark,
    marginTop: SmashSpacing.xs,
    textAlign: 'center',
  },
  apuestaHint: {
    fontSize: 12,
    color: SmashColors.textDark,
    marginBottom: SmashSpacing.md,
    lineHeight: 18,
  },
  warningText: {
    fontSize: 12,
    color: SmashColors.accent,
    fontWeight: 'bold',
    marginBottom: SmashSpacing.md,
    lineHeight: 18,
  },
  pozoBox: {
    backgroundColor: SmashColors.secondary,
    borderWidth: 3,
    borderColor: SmashColors.dojos,
    padding: SmashSpacing.md,
    marginBottom: SmashSpacing.md,
  },
  pozoTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: SmashColors.dojos,
    marginBottom: SmashSpacing.xs,
  },
  pozoSub: {
    fontSize: 12,
    color: SmashColors.text,
    lineHeight: 18,
  },
  resultadoApuestaNombre: {
    fontSize: 20,
    fontWeight: 'bold',
    color: SmashColors.dojos,
    marginBottom: SmashSpacing.xs,
    textAlign: 'center',
  },
  resultadoApuestaTexto: {
    fontSize: 16,
    fontWeight: 'bold',
    color: SmashColors.text,
    marginBottom: SmashSpacing.md,
    textAlign: 'center',
  },
  confirmarButton: {
    marginBottom: SmashSpacing.sm,
  },
  gamesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SmashSpacing.sm,
    justifyContent: 'center',
  },
  jugadorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SmashSpacing.sm,
    justifyContent: 'center',
    marginBottom: SmashSpacing.sm,
  },
  jugadorChip: {
    minHeight: 44,
    paddingVertical: SmashSpacing.sm,
    paddingHorizontal: SmashSpacing.md,
  },
  jugadorHint: {
    fontSize: 10,
    color: SmashColors.textDark,
    textAlign: 'center',
    marginBottom: SmashSpacing.md,
  },
  gameButton: {
    width: '45%',
    paddingVertical: SmashSpacing.md,
  },
});
