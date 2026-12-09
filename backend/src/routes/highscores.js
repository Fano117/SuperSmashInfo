const express = require('express');
const router = express.Router();
const { Highscore, Usuario } = require('../models');
const requireAuth = require('../middleware/requireAuth');
const { esIdValido } = require('../services/puntosService');
const { esDuplicado } = require('../services/respuestas');

const JUEGOS = ['flappy-yoshi', 'snake', 'tetris', 'pacman'];
const MAX_PUNTUACION = 1000000000;

/** Las respuestas de este módulo usan `error` (contrato histórico) además de `message`. */
const fallo = (res, status, texto) => res.status(status).json({ error: texto, message: texto });
const falloInterno = (res, error) => {
  console.error('Highscores:', error);
  return fallo(res, 500, 'Error interno del servidor');
};

// IMPORTANTE: Las rutas más específicas deben ir primero

// Obtener el highscore global (el mas alto) de un juego
router.get('/:juego/global', async (req, res) => {
  try {
    const { juego } = req.params;
    if (!JUEGOS.includes(juego)) return fallo(res, 400, 'Juego no valido');

    const highscore = await Highscore.findOne({ juego })
      .populate('usuario', 'nombre avatar fotoUrl')
      .sort({ puntuacion: -1 });

    if (!highscore) {
      return res.json({ puntuacion: 0 });
    }

    res.json(highscore);
  } catch (error) {
    falloInterno(res, error);
  }
});

// Obtener highscore de un usuario en un juego especifico
router.get('/:juego/usuario/:usuarioId', async (req, res) => {
  try {
    const { juego, usuarioId } = req.params;
    if (!JUEGOS.includes(juego)) return fallo(res, 400, 'Juego no valido');
    if (!esIdValido(usuarioId)) return fallo(res, 400, 'Usuario no valido');

    const highscore = await Highscore.findOne({ juego, usuario: usuarioId })
      .populate('usuario', 'nombre avatar fotoUrl');

    if (!highscore) {
      return res.json({ puntuacion: 0 });
    }

    res.json(highscore);
  } catch (error) {
    falloInterno(res, error);
  }
});

// Obtener top 10 highscores de un juego (debe ir después de las rutas más específicas)
router.get('/:juego', async (req, res) => {
  try {
    const { juego } = req.params;

    if (!JUEGOS.includes(juego)) {
      return fallo(res, 400, 'Juego no valido');
    }

    const highscores = await Highscore.find({ juego })
      .populate('usuario', 'nombre avatar fotoUrl')
      .sort({ puntuacion: -1 })
      .limit(10);

    res.json(highscores);
  } catch (error) {
    falloInterno(res, error);
  }
});

/**
 * Guarda el récord solo si es mayor, en un único paso atómico (`$max` + upsert).
 * Si dos primeras partidas llegan a la vez, una crea el documento y la otra, al chocar con el
 * índice único `(juego, usuario)`, reintenta y aplica `$max` sobre el ya creado (T-HSC-02).
 */
const guardarMaximo = async (juego, usuarioId, puntuacion) => {
  const operacion = () =>
    Highscore.findOneAndUpdate(
      { juego, usuario: usuarioId },
      { $max: { puntuacion }, $setOnInsert: { juego, usuario: usuarioId } },
      { upsert: true, new: true }
    );
  try {
    return await operacion();
  } catch (error) {
    if (esDuplicado(error)) return operacion();
    throw error;
  }
};

// Guardar o actualizar highscore
router.post('/', requireAuth, async (req, res) => {
  try {
    const { juego, usuarioId, puntuacion } = req.body;

    if (!juego || !usuarioId || puntuacion === undefined || puntuacion === null) {
      return fallo(res, 400, 'Faltan campos requeridos');
    }
    if (!JUEGOS.includes(juego)) {
      return fallo(res, 400, 'Juego no valido');
    }
    if (!esIdValido(usuarioId)) {
      return fallo(res, 400, 'Usuario no valido');
    }
    if (!Number.isInteger(puntuacion) || puntuacion < 0 || puntuacion > MAX_PUNTUACION) {
      return fallo(res, 400, 'La puntuación debe ser un entero mayor o igual a 0');
    }

    // Verificar que el usuario existe y sigue activo
    const usuario = await Usuario.findOne({ _id: usuarioId, activo: { $ne: false } }).select('_id');
    if (!usuario) {
      return fallo(res, 404, 'Usuario no encontrado');
    }

    const highscore = await guardarMaximo(juego, usuario._id, puntuacion);

    // Retornar el highscore actualizado con datos del usuario
    const resultado = await Highscore.findById(highscore._id)
      .populate('usuario', 'nombre avatar fotoUrl');

    res.json(resultado);
  } catch (error) {
    falloInterno(res, error);
  }
});

// Obtener todos los highscores de todos los juegos (resumen)
router.get('/', async (req, res) => {
  try {
    const resumen = {};

    for (const juego of JUEGOS) {
      const top = await Highscore.findOne({ juego })
        .populate('usuario', 'nombre avatar fotoUrl')
        .sort({ puntuacion: -1 });

      resumen[juego] = top || { puntuacion: 0 };
    }

    res.json(resumen);
  } catch (error) {
    falloInterno(res, error);
  }
});

module.exports = router;
