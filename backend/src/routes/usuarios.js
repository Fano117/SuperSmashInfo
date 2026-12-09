const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { Usuario, RegistroSemanal, Apuesta } = require('../models');
const requireAuth = require('../middleware/requireAuth');
const {
  leerPuntos,
  incrementosNoNulos,
  sumaRedondeada,
  filtroSaldoSuficiente,
} = require('../services/puntosService');

// Los jugadores "eliminados" son borrado lógico (activo: false): no se listan
// pero su historial sigue resolviendo referencias.
const SOLO_ACTIVOS = { activo: { $ne: false } };

// Mantener en memoria: la foto se persiste en MongoDB (disco efímero en producción).
const MAX_FOTO_BYTES = 5 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FOTO_BYTES, files: 1 }, // 5MB máximo
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif|webp/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    if (extname && mimetype) {
      cb(null, true);
    } else {
      const error = new Error('Solo se permiten imágenes (jpeg, jpg, png, gif, webp)');
      error.status = 400;
      cb(error);
    }
  }
});

/**
 * Ejecuta multer y traduce sus errores a 400/413 (antes llegaban al manejador global como 500).
 */
const recibirFoto = (req, res, next) => {
  upload.single('foto')(req, res, (error) => {
    if (!error) return next();
    if (error instanceof multer.MulterError) {
      const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      const message = status === 413 ? 'La foto supera el máximo de 5 MB' : 'Archivo de foto inválido';
      return res.status(status).json({ message });
    }
    return res.status(error.status || 400).json({ message: error.message });
  });
};

/** Ruta absoluta de una foto antigua guardada en disco (formato `/uploads/avatars/...`). */
const rutaFotoLegacy = (fotoUrl) => {
  if (!fotoUrl || !fotoUrl.startsWith('/uploads/')) return null;
  return path.join(__dirname, '../../uploads/avatars', path.basename(fotoUrl));
};

/** Borra del disco una foto antigua si todavía existe. */
const borrarFotoLegacy = (fotoUrl) => {
  const ruta = rutaFotoLegacy(fotoUrl);
  if (ruta && fs.existsSync(ruta)) {
    fs.unlinkSync(ruta);
  }
};

// GET /api/usuarios - Obtener todos los usuarios activos
router.get('/', async (req, res) => {
  try {
    const usuarios = await Usuario.find(SOLO_ACTIVOS).sort({ nombre: 1 });
    res.json(usuarios);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// GET /api/usuarios/:id - Obtener usuario por ID
router.get('/:id', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Identificador inválido' });
    }
    const usuario = await Usuario.findById(req.params.id);
    if (!usuario) {
      return res.status(404).json({ message: 'Usuario no encontrado' });
    }
    res.json(usuario);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// POST /api/usuarios - Crear nuevo usuario
router.post('/', requireAuth, async (req, res) => {
  try {
    const nombre = typeof req.body.nombre === 'string' ? req.body.nombre.trim() : '';
    if (!nombre) {
      return res.status(400).json({ message: 'El nombre es requerido' });
    }

    // Si existe un jugador eliminado con ese nombre, se reactiva con puntos a cero
    // en lugar de fallar por el índice único de nombre.
    const archivado = await Usuario.findOne({ nombre, activo: false });
    if (archivado) {
      archivado.activo = true;
      archivado.dojos = 0;
      archivado.pendejos = 0;
      archivado.mimidos = 0;
      archivado.castitontos = 0;
      archivado.chescos = 0;
      archivado.deuda = 0;
      archivado.avatar = req.body.avatar || 'mario';
      archivado.fotoData = undefined;
      archivado.fotoMime = undefined;
      archivado.fotoUrl = null;
      await archivado.save();
      return res.status(201).json(archivado);
    }

    // Solo nombre y avatar: los puntos, la deuda y el estado nunca vienen del cliente (T-USU-03).
    const usuario = new Usuario({
      nombre,
      ...(req.body.avatar !== undefined && { avatar: req.body.avatar }),
      activo: true,
    });
    const nuevoUsuario = await usuario.save();
    res.status(201).json(nuevoUsuario);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// PUT /api/usuarios/:id - Actualizar datos del usuario (nombre y avatar)
// Los puntos no se tocan aquí: se mueven solo con conteo, apuestas o /puntos (deltas atómicos).
router.put('/:id', requireAuth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Identificador inválido' });
    }

    const cambios = {};
    for (const campo of ['nombre', 'avatar']) {
      if (req.body[campo] !== undefined) cambios[campo] = req.body[campo];
    }
    if (Object.keys(cambios).length === 0) {
      return res.status(400).json({ message: 'No hay datos válidos para actualizar' });
    }

    const usuario = await Usuario.findByIdAndUpdate(
      req.params.id,
      { $set: cambios },
      { new: true, runValidators: true }
    );
    if (!usuario) {
      return res.status(404).json({ message: 'Usuario no encontrado' });
    }
    res.json(usuario);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// PUT /api/usuarios/:id/puntos - Sumar/restar puntos al usuario (deltas)
router.put('/:id/puntos', requireAuth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Identificador inválido' });
    }

    const { valores, error } = leerPuntos(req.body, { permitirNegativos: true });
    if (error) {
      return res.status(400).json({ message: error });
    }

    const incrementos = incrementosNoNulos(valores);
    if (Object.keys(incrementos).length === 0) {
      return res.status(400).json({ message: 'No hay puntos que actualizar' });
    }

    // Update atómico y condicionado: no pisa movimientos concurrentes (p. ej. una apuesta al
    // resolverse) y un ajuste negativo nunca deja al jugador por debajo de 0.
    const usuario = await Usuario.findOneAndUpdate(
      { _id: req.params.id, activo: { $ne: false }, ...filtroSaldoSuficiente(incrementos) },
      sumaRedondeada(incrementos),
      { new: true }
    );

    if (!usuario) {
      const existe = await Usuario.exists({ _id: req.params.id, activo: { $ne: false } });
      if (!existe) {
        return res.status(404).json({ message: 'Usuario no encontrado' });
      }
      return res.status(409).json({ message: 'El ajuste dejaría al jugador con puntos negativos' });
    }

    res.json(usuario);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// DELETE /api/usuarios/:id - Eliminar usuario (borrado lógico)
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Identificador inválido' });
    }

    const usuario = await Usuario.findById(req.params.id);
    if (!usuario) {
      return res.status(404).json({ message: 'Usuario no encontrado' });
    }
    if (usuario.activo === false) {
      return res.status(409).json({ message: 'El usuario ya estaba eliminado' });
    }

    // Una apuesta pendiente compromete puntos de otros: hay que resolverla o cancelarla.
    const pendientes = await Apuesta.countDocuments({
      participantes: usuario._id,
      estado: 'pendiente'
    });
    if (pendientes > 0) {
      return res.status(409).json({
        message: 'El jugador tiene apuestas pendientes. Resuélvelas o cancélalas antes de eliminarlo.'
      });
    }

    // No ocultar deudas vigentes: se deben regularizar antes de eliminarlo.
    if ((usuario.deuda || 0) > 0) {
      return res.status(409).json({
        message: `El jugador debe ${usuario.deuda}. Salda la deuda antes de eliminarlo.`
      });
    }

    // Borrar la foto (el historial se conserva en la base de datos).
    borrarFotoLegacy(usuario.fotoUrl);

    usuario.activo = false;
    usuario.fotoUrl = null;
    usuario.fotoData = undefined;
    usuario.fotoMime = undefined;
    await usuario.save();

    res.json({ message: 'Usuario eliminado' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// GET /api/usuarios/:id/historial - Obtener historial de un usuario
router.get('/:id/historial', async (req, res) => {
  try {
    const registros = await RegistroSemanal.find({ usuario: req.params.id })
      .sort({ semana: -1 })
      .limit(10);
    res.json(registros);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// GET /api/usuarios/:id/foto - Servir la foto (desde MongoDB o desde disco legado)
router.get('/:id/foto', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Identificador inválido' });
    }

    const usuario = await Usuario.findById(req.params.id)
      .select('+fotoData +fotoMime fotoUrl');
    if (!usuario) {
      return res.status(404).json({ message: 'Usuario no encontrado' });
    }

    if (usuario.fotoData && usuario.fotoData.length > 0) {
      res.set('Content-Type', usuario.fotoMime || 'image/jpeg');
      res.set('Cache-Control', 'public, max-age=31536000, immutable');
      return res.send(usuario.fotoData);
    }

    // Compatibilidad: fotos subidas antes de guardarlas en la base de datos.
    const legacy = rutaFotoLegacy(usuario.fotoUrl);
    if (legacy && fs.existsSync(legacy)) {
      res.set('Cache-Control', 'public, max-age=86400');
      return res.sendFile(legacy);
    }

    return res.status(404).json({ message: 'Foto no encontrada' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// POST /api/usuarios/:id/foto - Subir foto de perfil
router.post('/:id/foto', requireAuth, recibirFoto, async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No se envió ninguna foto' });
    }

    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Identificador inválido' });
    }

    const usuario = await Usuario.findById(req.params.id).select('+fotoData +fotoMime');
    if (!usuario) {
      return res.status(404).json({ message: 'Usuario no encontrado' });
    }

    // Eliminar foto anterior en disco (si venía del almacenamiento antiguo)
    borrarFotoLegacy(usuario.fotoUrl);

    // Guardar la foto en MongoDB: el disco del contenedor es efímero.
    // La versión en la URL evita que la app muestre una foto cacheada.
    usuario.fotoData = req.file.buffer;
    usuario.fotoMime = req.file.mimetype;
    usuario.fotoUrl = `/api/usuarios/${usuario._id}/foto?v=${Date.now()}`;
    await usuario.save();

    res.json({
      message: 'Foto subida correctamente',
      fotoUrl: usuario.fotoUrl,
      usuario
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// DELETE /api/usuarios/:id/foto - Eliminar foto de perfil
router.delete('/:id/foto', requireAuth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Identificador inválido' });
    }

    const usuario = await Usuario.findById(req.params.id).select('+fotoData +fotoMime');
    if (!usuario) {
      return res.status(404).json({ message: 'Usuario no encontrado' });
    }

    borrarFotoLegacy(usuario.fotoUrl);

    usuario.fotoUrl = null;
    usuario.fotoData = undefined;
    usuario.fotoMime = undefined;
    await usuario.save();

    res.json({ message: 'Foto eliminada', usuario });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;
