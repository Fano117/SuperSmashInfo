const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const { RegistroSemanal, Usuario } = require('../models');
const requireAuth = require('../middleware/requireAuth');
const {
  filtroUltimasDosSemanas,
  normalizarSemana,
} = require('../services/semanaService');

/** Devuelve el jugador si existe y está activo; null si no se puede usar. */
const buscarJugadorActivo = async (usuarioId) => {
  if (!mongoose.isValidObjectId(usuarioId)) return null;
  return Usuario.findOne({ _id: usuarioId, activo: { $ne: false } }).select('nombre');
};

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

    // Crear registro semanal
    const registro = new RegistroSemanal({
      usuario: usuarioId,
      semana: semanaNormalizada,
      origen: 'conteo',
      dojos: dojos || 0,
      pendejos: pendejos || 0,
      mimidos: mimidos || 0,
      castitontos: castitontos || 0,
      chescos: chescos || 0
    });

    await registro.save();

    // Actualizar totales del usuario
    const usuario = await Usuario.findById(usuarioId);
    if (usuario) {
      usuario.dojos += dojos || 0;
      usuario.pendejos += pendejos || 0;
      usuario.mimidos += mimidos || 0;
      usuario.castitontos += castitontos || 0;
      usuario.chescos += chescos || 0;
      await usuario.save();
    }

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
    for (const reg of registros) {
      const jugador = await buscarJugadorActivo(reg.usuarioId);
      if (!jugador) {
        return res.status(400).json({
          message: `Jugador no encontrado o eliminado: ${reg.usuarioId}`
        });
      }
    }

    for (const reg of registros) {
      const registro = new RegistroSemanal({
        usuario: reg.usuarioId,
        semana: semanaNormalizada,
        origen: 'conteo',
        dojos: reg.dojos || 0,
        pendejos: reg.pendejos || 0,
        mimidos: reg.mimidos || 0,
        castitontos: reg.castitontos || 0,
        chescos: reg.chescos || 0
      });

      await registro.save();

      // Actualizar totales del usuario
      const usuario = await Usuario.findById(reg.usuarioId);
      if (usuario) {
        usuario.dojos += reg.dojos || 0;
        usuario.pendejos += reg.pendejos || 0;
        usuario.mimidos += reg.mimidos || 0;
        usuario.castitontos += reg.castitontos || 0;
        usuario.chescos += reg.chescos || 0;
        await usuario.save();
      }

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

    // Guardar valores anteriores para el historial
    const valoresAnteriores = {
      dojos: registro.dojos,
      pendejos: registro.pendejos,
      mimidos: registro.mimidos,
      castitontos: registro.castitontos,
      chescos: registro.chescos
    };

    const valoresNuevos = {
      dojos: dojos !== undefined ? dojos : registro.dojos,
      pendejos: pendejos !== undefined ? pendejos : registro.pendejos,
      mimidos: mimidos !== undefined ? mimidos : registro.mimidos,
      castitontos: castitontos !== undefined ? castitontos : registro.castitontos,
      chescos: chescos !== undefined ? chescos : registro.chescos
    };

    // Calcular diferencias para actualizar el usuario
    const diferencias = {
      dojos: valoresNuevos.dojos - valoresAnteriores.dojos,
      pendejos: valoresNuevos.pendejos - valoresAnteriores.pendejos,
      mimidos: valoresNuevos.mimidos - valoresAnteriores.mimidos,
      castitontos: valoresNuevos.castitontos - valoresAnteriores.castitontos,
      chescos: valoresNuevos.chescos - valoresAnteriores.chescos
    };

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

    // Actualizar totales del usuario con las diferencias
    const usuario = await Usuario.findById(registro.usuario);
    if (usuario) {
      usuario.dojos += diferencias.dojos;
      usuario.pendejos += diferencias.pendejos;
      usuario.mimidos += diferencias.mimidos;
      usuario.castitontos += diferencias.castitontos;
      usuario.chescos += diferencias.chescos;
      await usuario.save();
    }

    const registroPopulado = await RegistroSemanal.findById(registro._id)
      .populate('usuario', 'nombre avatar fotoUrl');

    res.json(registroPopulado);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

module.exports = router;
