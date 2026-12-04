const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const { RegistroSemanal, Usuario } = require('../models');
const requireAuth = require('../middleware/requireAuth');
const {
  filtroUltimasDosSemanas,
  normalizarSemana,
} = require('../services/semanaService');
const { CAMPOS_PUNTOS, redondear, leerPuntos, incrementosNoNulos } = require('../services/puntosService');

/** Suma de forma atómica (`$inc`) para no pisar movimientos concurrentes, como una apuesta. */
const sumarPuntos = async (usuarioId, deltas) => {
  const incrementos = incrementosNoNulos(deltas);
  if (Object.keys(incrementos).length === 0) return;
  await Usuario.updateOne({ _id: usuarioId }, { $inc: incrementos });
};

/** Devuelve el jugador si existe y está activo; null si no se puede usar. */
const buscarJugadorActivo = async (usuarioId) => {
  if (!mongoose.isValidObjectId(usuarioId)) return null;
  return Usuario.findOne({ _id: usuarioId, activo: { $ne: false } }).select('nombre');
};

/**
 * Registro de **conteo normal** con dojos del jugador en esa semana (RN-02).
 * Los registros de apuesta (`origen: 'apuesta'`) no cuentan; los antiguos sin
 * `origen` sí se consideran conteo.
 */
const buscarDojosDeLaSemana = (usuarioId, semana) =>
  RegistroSemanal.findOne({
    usuario: usuarioId,
    semana,
    dojos: { $gt: 0 },
    $or: [{ origen: 'conteo' }, { origen: { $exists: false } }],
  }).select('_id');

// GET /api/conteo-semanal - Obtener todos los registros
router.get('/', async (req, res) => {
  try {
    const registros = await RegistroSemanal.find()
      .populate('usuario', 'nombre')
      .sort({ semana: -1 });
    res.json(registros);
  } catch (error) {
    res.status(500).json({ message: error.message });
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
    res.status(500).json({ message: error.message });
  }
});

// POST /api/conteo-semanal - Registrar conteo semanal
router.post('/', requireAuth, async (req, res) => {
  try {
    const { usuarioId, semana, dojos, pendejos, mimidos, castitontos, chescos } = req.body;

    const semanaNormalizada = normalizarSemana(semana);
    if (!semanaNormalizada) {
      return res.status(400).json({
        message: 'La semana debe tener el formato AAAA-Snn (ej. 2026-S49)'
      });
    }

    const jugador = await buscarJugadorActivo(usuarioId);
    if (!jugador) {
      return res.status(400).json({ message: 'Jugador no encontrado o eliminado' });
    }

    const { valores, error } = leerPuntos({ dojos, pendejos, mimidos, castitontos, chescos });
    if (error) {
      return res.status(400).json({ message: error });
    }

    // Un solo conteo por semana y jugador (RN-02).
    if ((valores.dojos || 0) > 0) {
      const existente = await buscarDojosDeLaSemana(usuarioId, semanaNormalizada);
      if (existente) {
        return res.status(409).json({
          message: `${jugador.nombre} ya tiene dojos en la semana ${semanaNormalizada}. Solo se permite un conteo por semana; edita el registro existente.`
        });
      }
    }

    // Crear registro semanal
    const registro = new RegistroSemanal({
      usuario: usuarioId,
      semana: semanaNormalizada,
      origen: 'conteo',
      dojos: valores.dojos || 0,
      pendejos: valores.pendejos || 0,
      mimidos: valores.mimidos || 0,
      castitontos: valores.castitontos || 0,
      chescos: valores.chescos || 0
    });

    await registro.save();

    // Actualizar totales del usuario
    await sumarPuntos(usuarioId, valores);

    const registroPopulado = await RegistroSemanal.findById(registro._id)
      .populate('usuario', 'nombre');

    res.status(201).json(registroPopulado);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// POST /api/conteo-semanal/batch - Registrar conteo para multiples usuarios
router.post('/batch', requireAuth, async (req, res) => {
  try {
    const { semana, registros } = req.body;
    const resultados = [];

    const semanaNormalizada = normalizarSemana(semana);
    if (!semanaNormalizada) {
      return res.status(400).json({
        message: 'La semana debe tener el formato AAAA-Snn (ej. 2026-S49)'
      });
    }

    if (!Array.isArray(registros) || registros.length === 0) {
      return res.status(400).json({ message: 'No hay registros para guardar' });
    }

    // Validar todos antes de escribir: si uno es inválido o está eliminado,
    // no se guarda ninguno y los totales no quedan a medias.
    const lecturas = [];
    for (const reg of registros) {
      const jugador = await buscarJugadorActivo(reg.usuarioId);
      if (!jugador) {
        return res.status(400).json({
          message: `Jugador no encontrado o eliminado: ${reg.usuarioId}`
        });
      }

      const lectura = leerPuntos(reg);
      if (lectura.error) {
        return res.status(400).json({ message: `${jugador.nombre}: ${lectura.error}` });
      }

      // Un solo conteo por semana y jugador (RN-02).
      if ((lectura.valores.dojos || 0) > 0) {
        const existente = await buscarDojosDeLaSemana(reg.usuarioId, semanaNormalizada);
        if (existente) {
          return res.status(409).json({
            message: `${jugador.nombre} ya tiene dojos en la semana ${semanaNormalizada}. Solo se permite un conteo por semana; edita el registro existente.`
          });
        }
      }

      lecturas.push(lectura.valores);
    }

    for (const [indice, reg] of registros.entries()) {
      const valores = lecturas[indice];
      const registro = new RegistroSemanal({
        usuario: reg.usuarioId,
        semana: semanaNormalizada,
        origen: 'conteo',
        dojos: valores.dojos || 0,
        pendejos: valores.pendejos || 0,
        mimidos: valores.mimidos || 0,
        castitontos: valores.castitontos || 0,
        chescos: valores.chescos || 0
      });

      await registro.save();

      // Actualizar totales del usuario
      await sumarPuntos(reg.usuarioId, valores);

      resultados.push(registro);
    }

    res.status(201).json(resultados);
  } catch (error) {
    res.status(400).json({ message: error.message });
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
    res.status(500).json({ message: error.message });
  }
});

// PUT /api/conteo-semanal/:id - Editar un registro semanal
router.put('/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const { dojos, pendejos, mimidos, castitontos, chescos } = req.body;

    const registro = await RegistroSemanal.findById(id);
    if (!registro) {
      return res.status(404).json({ message: 'Registro no encontrado' });
    }

    // Los movimientos de apuestas son un registro contable: no se editan a mano.
    if (registro.origen === 'apuesta') {
      return res.status(400).json({
        message: 'Los cambios generados por apuestas no se editan; resuelve o cancela la apuesta original'
      });
    }

    const { valores: nuevosLeidos, error: errorValores } = leerPuntos({
      dojos, pendejos, mimidos, castitontos, chescos
    });
    if (errorValores) {
      return res.status(400).json({ message: errorValores });
    }

    // Guardar valores anteriores para el historial
    const valoresAnteriores = {
      dojos: registro.dojos,
      pendejos: registro.pendejos,
      mimidos: registro.mimidos,
      castitontos: registro.castitontos,
      chescos: registro.chescos
    };

    // Los campos que no vienen en el body se conservan.
    const valoresNuevos = {};
    const diferencias = {};
    for (const campo of CAMPOS_PUNTOS) {
      valoresNuevos[campo] = nuevosLeidos[campo] !== undefined ? nuevosLeidos[campo] : registro[campo];
      diferencias[campo] = redondear(valoresNuevos[campo] - valoresAnteriores[campo]);
    }

    // Agregar al historial de modificaciones
    registro.historialModificaciones.push({
      fecha: new Date(),
      valoresAnteriores,
      valoresNuevos
    });

    // Actualizar valores del registro
    registro.dojos = valoresNuevos.dojos;
    registro.pendejos = valoresNuevos.pendejos;
    registro.mimidos = valoresNuevos.mimidos;
    registro.castitontos = valoresNuevos.castitontos;
    registro.chescos = valoresNuevos.chescos;

    await registro.save();

    // Actualizar totales del usuario con las diferencias (atómico)
    await sumarPuntos(registro.usuario, diferencias);

    const registroPopulado = await RegistroSemanal.findById(registro._id)
      .populate('usuario', 'nombre avatar fotoUrl');

    res.json(registroPopulado);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

module.exports = router;
