const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { Usuario, RegistroSemanal, Apuesta } = require('../models');
const requireAuth = require('../middleware/requireAuth');

// Los jugadores "eliminados" son borrado lógico (activo: false): no se listan
// pero su historial sigue resolviendo referencias.
const SOLO_ACTIVOS = { activo: { $ne: false } };

// Configurar almacenamiento de multer para fotos de perfil
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, '../../uploads/avatars');
    // Crear directorio si no existe
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    // Nombre único: usuarioId-timestamp.extension
    const ext = path.extname(file.originalname);
    cb(null, `${req.params.id}-${Date.now()}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB máximo
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif|webp/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    if (extname && mimetype) {
      cb(null, true);
    } else {
      cb(new Error('Solo se permiten imágenes (jpeg, jpg, png, gif, webp)'));
    }
  }
});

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
      archivado.fotoUrl = null;
      await archivado.save();
      return res.status(201).json(archivado);
    }

    const usuario = new Usuario({ ...req.body, nombre, activo: true });
    const nuevoUsuario = await usuario.save();
    res.status(201).json(nuevoUsuario);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// PUT /api/usuarios/:id - Actualizar usuario
router.put('/:id', requireAuth, async (req, res) => {
  try {
    const usuario = await Usuario.findByIdAndUpdate(
      req.params.id,
      req.body,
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

// PUT /api/usuarios/:id/puntos - Actualizar puntos de usuario
router.put('/:id/puntos', requireAuth, async (req, res) => {
  try {
    const { dojos, pendejos, mimidos, castitontos, chescos } = req.body;
    const usuario = await Usuario.findById(req.params.id);

    if (!usuario) {
      return res.status(404).json({ message: 'Usuario no encontrado' });
    }

    if (dojos !== undefined) usuario.dojos += dojos;
    if (pendejos !== undefined) usuario.pendejos += pendejos;
    if (mimidos !== undefined) usuario.mimidos += mimidos;
    if (castitontos !== undefined) usuario.castitontos += castitontos;
    if (chescos !== undefined) usuario.chescos += chescos;

    await usuario.save();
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

    // Borrar la foto del disco (el historial se conserva en la base de datos).
    if (usuario.fotoUrl) {
      const fotoPath = path.join(__dirname, '../../uploads/avatars', path.basename(usuario.fotoUrl));
      if (fs.existsSync(fotoPath)) {
        fs.unlinkSync(fotoPath);
      }
    }

    usuario.activo = false;
    usuario.fotoUrl = null;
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

// POST /api/usuarios/:id/foto - Subir foto de perfil
router.post('/:id/foto', requireAuth, upload.single('foto'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No se envió ninguna foto' });
    }

    const usuario = await Usuario.findById(req.params.id);
    if (!usuario) {
      // Eliminar archivo subido si el usuario no existe
      fs.unlinkSync(req.file.path);
      return res.status(404).json({ message: 'Usuario no encontrado' });
    }

    // Eliminar foto anterior si existe
    if (usuario.fotoUrl) {
      const oldPhotoPath = path.join(__dirname, '../../uploads/avatars', path.basename(usuario.fotoUrl));
      if (fs.existsSync(oldPhotoPath)) {
        fs.unlinkSync(oldPhotoPath);
      }
    }

    // Guardar la URL relativa de la foto
    const fotoUrl = `/uploads/avatars/${req.file.filename}`;
    usuario.fotoUrl = fotoUrl;
    await usuario.save();

    res.json({
      message: 'Foto subida correctamente',
      fotoUrl: fotoUrl,
      usuario
    });
  } catch (error) {
    // Eliminar archivo en caso de error
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    res.status(500).json({ message: error.message });
  }
});

// DELETE /api/usuarios/:id/foto - Eliminar foto de perfil
router.delete('/:id/foto', requireAuth, async (req, res) => {
  try {
    const usuario = await Usuario.findById(req.params.id);
    if (!usuario) {
      return res.status(404).json({ message: 'Usuario no encontrado' });
    }

    if (usuario.fotoUrl) {
      const photoPath = path.join(__dirname, '../../uploads/avatars', path.basename(usuario.fotoUrl));
      if (fs.existsSync(photoPath)) {
        fs.unlinkSync(photoPath);
      }
      usuario.fotoUrl = null;
      await usuario.save();
    }

    res.json({ message: 'Foto eliminada', usuario });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;
