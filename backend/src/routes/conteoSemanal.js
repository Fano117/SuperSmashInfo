const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const { RegistroSemanal, Usuario } = require('../models');
const requireAuth = require('../middleware/requireAuth');
const {
  filtroUltimasDosSemanas,
  normalizarSemana,
} = require('../services/semanaService');
const {
  CAMPOS_PUNTOS,
  redondear,
  esIdValido,
  leerPuntos,
  incrementosNoNulos,
  sumaRedondeada,
  filtroSaldoSuficiente,
  invertir,
} = require('../services/puntosService');
const { errorInterno, esDuplicado } = require('../services/respuestas');

/** Máximo de jugadores por lote (el grupo es pequeño; evita abusos). */
const MAX_REGISTROS_LOTE = 100;

const MENSAJE_SEMANA = 'La semana debe tener el formato AAAA-Snn con semana 1–53 (ej. 2026-S49)';

const mensajeConteoRepetido = (nombre, semana) =>
  `${nombre} ya tiene dojos en la semana ${semana}. Solo se permite un conteo por semana; edita el registro existente.`;

/**
 * Suma (o resta) puntos con un update atómico y redondeado a 2 decimales.
 * Con `exigirSaldo`, los deltas negativos solo se aplican si el jugador tiene saldo suficiente.
 * Devuelve `true` si se aplicó.
 */
const aplicarPuntos = async (usuarioId, deltas, { exigirSaldo = false } = {}) => {
  const incrementos = incrementosNoNulos(deltas);
  if (Object.keys(incrementos).length === 0) return true;
  const filtro = { _id: usuarioId, ...(exigirSaldo ? filtroSaldoSuficiente(incrementos) : {}) };
  const resultado = await Usuario.updateOne(filtro, sumaRedondeada(incrementos));
  return resultado.matchedCount === 1;
};

const valoresCompletos = (valores) =>
  Object.fromEntries(CAMPOS_PUNTOS.map((campo) => [campo, valores[campo] || 0]));

const tieneAlgunPunto = (valores) => CAMPOS_PUNTOS.some((campo) => (valores[campo] || 0) !== 0);

/**
 * Registro de **conteo normal** con dojos del jugador en esa semana (RN-02).
 * Los registros de apuesta (`origen: 'apuesta'`) no cuentan; los antiguos sin
 * `origen` sí se consideran conteo.
 */
const filtroDojosDeLaSemana = (usuarioIds, semana) => ({
  usuario: { $in: usuarioIds },
  semana,
  dojos: { $gt: 0 },
  $or: [{ origen: 'conteo' }, { origen: { $exists: false } }],
});

// GET /api/conteo-semanal - Obtener todos los registros
router.get('/', async (req, res) => {
  try {
    const registros = await RegistroSemanal.find()
      .populate('usuario', 'nombre')
      .sort({ semana: -1 });
    res.json(registros);
  } catch (error) {
    errorInterno(res, error, 'Listar conteos');
  }
});

// GET /api/conteo-semanal/ultimas-dos-semanas - Obtener ultimas 2 semanas
router.get('/ultimas-dos-semanas', async (req, res) => {
  try {
    const registros = await RegistroSemanal.find(filtroUltimasDosSemanas())
      .populate('usuario', 'nombre')
      .sort({ semana: -1 });
    res.json(registros);
  } catch (error) {
    errorInterno(res, error, 'Listar últimas dos semanas');
  }
});

/**
 * Guarda un conjunto de conteos ya validados sin dejar escrituras a medias:
 * 1) inserta todos los registros (el índice único frena un doble conteo concurrente);
 * 2) aplica los puntos jugador por jugador;
 * si algo falla, borra los registros insertados y revierte los puntos ya aplicados.
 *
 * Lanza `{ conflicto: true }` si otro conteo ganó la carrera por la misma semana.
 */
const guardarConteos = async (semana, lecturas) => {
  const documentos = lecturas.map(({ usuarioId, valores }) => ({
    _id: new mongoose.Types.ObjectId(),
    usuario: usuarioId,
    semana,
    origen: 'conteo',
    ...valoresCompletos(valores),
  }));
  const ids = documentos.map((d) => d._id);

  try {
    await RegistroSemanal.insertMany(documentos, { ordered: true });
  } catch (error) {
    await RegistroSemanal.deleteMany({ _id: { $in: ids } });
    if (esDuplicado(error)) {
      const conflicto = new Error('Conteo duplicado');
      conflicto.conflicto = true;
      throw conflicto;
    }
    throw error;
  }

  const aplicados = [];
  try {
    for (const { usuarioId, valores } of lecturas) {
      await aplicarPuntos(usuarioId, valores);
      aplicados.push({ usuarioId, valores });
    }
  } catch (error) {
    for (const { usuarioId, valores } of aplicados.reverse()) {
      await aplicarPuntos(usuarioId, invertir(valores)).catch((e) =>
        console.error('No se pudo revertir un conteo:', e.message)
      );
    }
    await RegistroSemanal.deleteMany({ _id: { $in: ids } });
    throw error;
  }

  return ids;
};

/** Valida usuarios, valores y la regla de un conteo por semana. Devuelve `{ lecturas }` o `{ status, message }`. */
const validarConteos = async (semana, registros) => {
  const lecturas = [];
  const vistos = new Set();

  for (const reg of registros) {
    if (!reg || typeof reg !== 'object' || !esIdValido(reg.usuarioId)) {
      return { status: 400, message: 'Jugador no encontrado o eliminado' };
    }
    const clave = String(reg.usuarioId).toLowerCase();
    if (vistos.has(clave)) {
      return { status: 400, message: 'Un jugador aparece dos veces en el conteo; corrige el lote antes de guardar' };
    }
    vistos.add(clave);

    const lectura = leerPuntos(reg);
    if (lectura.error) return { status: 400, message: lectura.error };
    lecturas.push({ usuarioId: String(reg.usuarioId), valores: lectura.valores });
  }

  const ids = lecturas.map((l) => l.usuarioId);
  const jugadores = await Usuario.find({ _id: { $in: ids }, activo: { $ne: false } }).select('nombre').lean();
  const nombres = new Map(jugadores.map((j) => [String(j._id), j.nombre]));
  const faltante = lecturas.find((l) => !nombres.has(l.usuarioId));
  if (faltante) {
    return { status: 400, message: `Jugador no encontrado o eliminado: ${faltante.usuarioId}` };
  }

  for (const lectura of lecturas) {
    if (!tieneAlgunPunto(lectura.valores)) {
      return { status: 400, message: `${nombres.get(lectura.usuarioId)}: no hay puntos que registrar` };
    }
  }

  // Un solo conteo con dojos por semana y jugador (RN-02).
  const conDojos = lecturas.filter((l) => (l.valores.dojos || 0) > 0).map((l) => l.usuarioId);
  if (conDojos.length > 0) {
    const existente = await RegistroSemanal.findOne(filtroDojosDeLaSemana(conDojos, semana)).select('usuario').lean();
    if (existente) {
      return { status: 409, message: mensajeConteoRepetido(nombres.get(String(existente.usuario)), semana) };
    }
  }

  return { lecturas, nombres };
};

// POST /api/conteo-semanal - Registrar conteo semanal
router.post('/', requireAuth, async (req, res) => {
  try {
    const { usuarioId, semana, dojos, pendejos, mimidos, castitontos, chescos } = req.body;

    const semanaNormalizada = normalizarSemana(semana);
    if (!semanaNormalizada) {
      return res.status(400).json({ message: MENSAJE_SEMANA });
    }

    const validacion = await validarConteos(semanaNormalizada, [
      { usuarioId, dojos, pendejos, mimidos, castitontos, chescos },
    ]);
    if (validacion.status) {
      return res.status(validacion.status).json({ message: validacion.message });
    }

    let ids;
    try {
      ids = await guardarConteos(semanaNormalizada, validacion.lecturas);
    } catch (error) {
      if (error.conflicto) {
        const nombre = validacion.nombres.get(validacion.lecturas[0].usuarioId);
        return res.status(409).json({ message: mensajeConteoRepetido(nombre, semanaNormalizada) });
      }
      throw error;
    }

    const registroPopulado = await RegistroSemanal.findById(ids[0]).populate('usuario', 'nombre');
    res.status(201).json(registroPopulado);
  } catch (error) {
    errorInterno(res, error, 'Registrar conteo');
  }
});

// POST /api/conteo-semanal/batch - Registrar conteo para multiples usuarios
router.post('/batch', requireAuth, async (req, res) => {
  try {
    const { semana, registros } = req.body;

    const semanaNormalizada = normalizarSemana(semana);
    if (!semanaNormalizada) {
      return res.status(400).json({ message: MENSAJE_SEMANA });
    }

    if (!Array.isArray(registros) || registros.length === 0) {
      return res.status(400).json({ message: 'No hay registros para guardar' });
    }
    if (registros.length > MAX_REGISTROS_LOTE) {
      return res.status(400).json({ message: `Máximo ${MAX_REGISTROS_LOTE} jugadores por conteo` });
    }

    // Validar todo antes de escribir: si uno es inválido, está repetido o eliminado,
    // no se guarda ninguno y los totales no quedan a medias.
    const validacion = await validarConteos(semanaNormalizada, registros);
    if (validacion.status) {
      return res.status(validacion.status).json({ message: validacion.message });
    }

    let ids;
    try {
      ids = await guardarConteos(semanaNormalizada, validacion.lecturas);
    } catch (error) {
      if (error.conflicto) {
        return res.status(409).json({
          message: `Otro conteo de la semana ${semanaNormalizada} se guardó al mismo tiempo. Recarga el historial; no se aplicó ningún cambio.`,
        });
      }
      throw error;
    }

    const resultados = await RegistroSemanal.find({ _id: { $in: ids } });
    res.status(201).json(resultados);
  } catch (error) {
    errorInterno(res, error, 'Registrar conteo por lote');
  }
});

// GET /api/conteo-semanal/historial - Obtener historial completo agrupado por semanas
router.get('/historial', async (req, res) => {
  try {
    const registros = await RegistroSemanal.find()
      .populate('usuario', 'nombre avatar fotoUrl')
      .sort({ semana: -1, createdAt: -1 });

    // Agrupar por semana
    const agrupado = {};
    registros.forEach(reg => {
      if (!agrupado[reg.semana]) {
        agrupado[reg.semana] = [];
      }
      agrupado[reg.semana].push(reg);
    });

    // Convertir a array ordenado
    const resultado = Object.keys(agrupado)
      .sort((a, b) => b.localeCompare(a))
      .map(semana => ({
        semana,
        registros: agrupado[semana]
      }));

    res.json(resultado);
  } catch (error) {
    errorInterno(res, error, 'Historial de conteos');
  }
});

// PUT /api/conteo-semanal/:id - Editar un registro semanal
router.put('/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    if (!esIdValido(id)) {
      return res.status(400).json({ message: 'Identificador inválido' });
    }

    const registro = await RegistroSemanal.findById(id).lean();
    if (!registro) {
      return res.status(404).json({ message: 'Registro no encontrado' });
    }

    // Los movimientos de apuestas son un registro contable: no se editan a mano.
    if (registro.origen === 'apuesta') {
      return res.status(400).json({
        message: 'Los cambios generados por apuestas no se editan; resuelve o cancela la apuesta original'
      });
    }

    const jugador = await Usuario.findOne({ _id: registro.usuario, activo: { $ne: false } }).lean();
    if (!jugador) {
      return res.status(400).json({ message: 'El jugador de este registro fue eliminado; no se puede editar' });
    }

    const { dojos, pendejos, mimidos, castitontos, chescos } = req.body;
    const { valores: nuevosLeidos, error: errorValores } = leerPuntos({
      dojos, pendejos, mimidos, castitontos, chescos
    });
    if (errorValores) {
      return res.status(400).json({ message: errorValores });
    }

    // Los campos que no vienen en el body se conservan.
    const valoresAnteriores = {};
    const valoresNuevos = {};
    const diferencias = {};
    for (const campo of CAMPOS_PUNTOS) {
      valoresAnteriores[campo] = registro[campo] || 0;
      valoresNuevos[campo] = nuevosLeidos[campo] !== undefined ? nuevosLeidos[campo] : valoresAnteriores[campo];
      diferencias[campo] = redondear(valoresNuevos[campo] - valoresAnteriores[campo]);
    }

    // RN-02: no se puede convertir este registro en un segundo conteo con dojos de la semana.
    if (valoresNuevos.dojos > 0) {
      const otro = await RegistroSemanal.findOne({
        ...filtroDojosDeLaSemana([registro.usuario], registro.semana),
        _id: { $ne: registro._id },
      }).select('_id');
      if (otro) {
        return res.status(409).json({ message: mensajeConteoRepetido(jugador.nombre, registro.semana) });
      }
    }

    // Bajar un valor no puede dejar al jugador en negativo (p. ej. si ya apostó esos puntos).
    const insuficiente = CAMPOS_PUNTOS.find(
      (campo) => diferencias[campo] < 0 && redondear((jugador[campo] || 0) + diferencias[campo]) < 0
    );
    if (insuficiente) {
      return res.status(409).json({
        message: `${jugador.nombre} quedaría con ${insuficiente} negativos (ya los usó en apuestas). Ajusta el valor.`
      });
    }

    // Escritura optimista: solo se aplica si nadie editó el registro desde que se leyó.
    // Así dos ediciones simultáneas no aplican su diferencia sobre la misma base (T-CON-09).
    const filtroVersion = {
      _id: registro._id,
      historialModificaciones: { $size: (registro.historialModificaciones || []).length },
      ...Object.fromEntries(
        CAMPOS_PUNTOS.map((campo) => [campo, registro[campo] === undefined ? { $exists: false } : registro[campo]])
      ),
    };
    let actualizado;
    try {
      actualizado = await RegistroSemanal.findOneAndUpdate(
        filtroVersion,
        {
          $set: valoresNuevos,
          $push: { historialModificaciones: { fecha: new Date(), valoresAnteriores, valoresNuevos } },
        },
        { new: true }
      );
    } catch (error) {
      if (esDuplicado(error)) {
        return res.status(409).json({ message: mensajeConteoRepetido(jugador.nombre, registro.semana) });
      }
      throw error;
    }
    if (!actualizado) {
      return res.status(409).json({
        message: 'El registro cambió mientras lo editabas. Recarga el historial e inténtalo de nuevo.'
      });
    }

    // Ajustar al jugador por la diferencia; si falla, se deshace la edición del registro.
    const deshacerEdicion = () =>
      RegistroSemanal.updateOne(
        { _id: registro._id },
        { $set: valoresAnteriores, $pop: { historialModificaciones: 1 } }
      );
    let aplicado;
    try {
      aplicado = await aplicarPuntos(registro.usuario, diferencias, { exigirSaldo: true });
    } catch (error) {
      await deshacerEdicion();
      throw error;
    }
    if (!aplicado) {
      await deshacerEdicion();
      return res.status(409).json({
        message: `${jugador.nombre} ya no tiene saldo suficiente para esta corrección. Recarga e inténtalo de nuevo.`
      });
    }

    const registroPopulado = await RegistroSemanal.findById(registro._id)
      .populate('usuario', 'nombre avatar fotoUrl');

    res.json(registroPopulado);
  } catch (error) {
    errorInterno(res, error, 'Editar conteo');
  }
});

module.exports = router;
