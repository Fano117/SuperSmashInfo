const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const { Apuesta, Usuario, RegistroSemanal } = require('../models');
const requireAuth = require('../middleware/requireAuth');
const { etiquetaSemana } = require('../services/semanaService');

const TIPOS_PUNTO = ['dojos', 'pendejos', 'mimidos', 'castitontos', 'chescos'];

/** Cantidad con 2 decimales para evitar ruido de coma flotante. */
const redondear = (valor) => Math.round(valor * 100) / 100;

/**
 * Revierte el "reclamo" de resolución y deja la apuesta pendiente otra vez.
 * Se usa cuando la resolución no puede completarse (p. ej. saldo insuficiente).
 */
const devolverAPendiente = async (apuestaId) => {
  await Apuesta.updateOne(
    { _id: apuestaId },
    {
      $set: { estado: 'pendiente' },
      $unset: { ganador: '', resueltaEn: '', cambios: '' }
    }
  );
};

// GET /api/apuestas - Obtener todas las apuestas
router.get('/', async (req, res) => {
  try {
    const apuestas = await Apuesta.find()
      .populate('participantes', 'nombre')
      .populate('ganador', 'nombre')
      .sort({ createdAt: -1 });
    res.json(apuestas);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// GET /api/apuestas/historial - Obtener historial de apuestas
router.get('/historial', async (req, res) => {
  try {
    const apuestas = await Apuesta.find({ estado: 'resuelta' })
      .populate('participantes', 'nombre')
      .populate('ganador', 'nombre')
      .sort({ createdAt: -1 })
      .limit(20);
    res.json(apuestas);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// POST /api/apuestas - Crear nueva apuesta
router.post('/', requireAuth, async (req, res) => {
  try {
    const { participantes, tipoPunto, cantidad } = req.body;

    if (!Array.isArray(participantes) || participantes.length < 2) {
      return res.status(400).json({ message: 'La apuesta necesita al menos 2 participantes' });
    }

    if (!participantes.every((id) => mongoose.isValidObjectId(id))) {
      return res.status(400).json({ message: 'Hay un participante inválido' });
    }

    const idsUnicos = [...new Set(participantes.map((id) => id.toString()))];
    if (idsUnicos.length !== participantes.length) {
      return res.status(400).json({ message: 'No se puede repetir un participante' });
    }

    if (!TIPOS_PUNTO.includes(tipoPunto)) {
      return res.status(400).json({ message: 'Tipo de punto inválido' });
    }

    const monto = Number(cantidad);
    if (!Number.isFinite(monto) || monto <= 0) {
      return res.status(400).json({ message: 'La cantidad debe ser mayor que 0' });
    }
    const montoRedondeado = redondear(monto);
    if (montoRedondeado <= 0) {
      return res.status(400).json({ message: 'La cantidad es demasiado pequeña' });
    }

    // Solo se apuesta con puntos existentes: todos deben cubrir la cantidad.
    const usuarios = await Usuario.find({ _id: { $in: idsUnicos }, activo: { $ne: false } })
      .select('nombre dojos pendejos mimidos castitontos chescos');

    if (usuarios.length !== idsUnicos.length) {
      return res.status(400).json({ message: 'Algún participante no existe' });
    }

    const sinSaldo = usuarios.filter((u) => (u[tipoPunto] || 0) < montoRedondeado);
    if (sinSaldo.length > 0) {
      return res.status(400).json({
        message: `Saldo insuficiente de ${tipoPunto}: ${sinSaldo
          .map((u) => u.nombre)
          .join(', ')}. Cada jugador necesita al menos ${montoRedondeado}.`
      });
    }

    const apuesta = new Apuesta({
      participantes: idsUnicos,
      tipoPunto,
      cantidad: montoRedondeado,
      semana: etiquetaSemana(),
      estado: 'pendiente'
    });

    await apuesta.save();

    const apuestaPopulada = await Apuesta.findById(apuesta._id)
      .populate('participantes', 'nombre');

    res.status(201).json(apuestaPopulada);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// POST /api/apuestas/:id/resolver - Resolver apuesta
router.post('/:id/resolver', requireAuth, async (req, res) => {
  try {
    const { ganadorId } = req.body;

    if (!mongoose.isValidObjectId(req.params.id) || !mongoose.isValidObjectId(ganadorId)) {
      return res.status(400).json({ message: 'Identificador inválido' });
    }

    // Reclamo atómico: solo una petición puede pasar la apuesta a "resuelta".
    // Es lo que impide que se dupliquen los puntos con dobles toques o reintentos.
    const apuesta = await Apuesta.findOneAndUpdate(
      { _id: req.params.id, estado: 'pendiente' },
      { $set: { estado: 'resuelta', ganador: ganadorId, resueltaEn: new Date() } },
      { new: true }
    );

    if (!apuesta) {
      const existe = await Apuesta.findById(req.params.id);
      if (!existe) {
        return res.status(404).json({ message: 'Apuesta no encontrada' });
      }
      return res.status(409).json({ message: 'La apuesta ya fue resuelta o cancelada' });
    }

    if (!apuesta.participantes.some((p) => p.toString() === ganadorId)) {
      await devolverAPendiente(apuesta._id);
      return res.status(400).json({ message: 'El ganador debe ser un participante' });
    }

    const perdedores = apuesta.participantes.filter((p) => p.toString() !== ganadorId);
    const cantidad = apuesta.cantidad;
    const tipoPunto = apuesta.tipoPunto;

    // El ganador recibe lo aportado por el resto (equivale a que todos apuesten
    // y se lleven el pozo). Ej.: 4 × 0.5 → ganador +1.5, cada perdedor −0.5.
    const premio = redondear(cantidad * perdedores.length);

    // Debitar a cada perdedor con guarda de saldo, usando $inc atómico.
    // Si alguno no alcanza, se devuelven los débitos ya aplicados y sigue pendiente.
    const debitados = [];
    for (const perdedorId of perdedores) {
      const debitado = await Usuario.findOneAndUpdate(
        { _id: perdedorId, [tipoPunto]: { $gte: cantidad } },
        { $inc: { [tipoPunto]: -cantidad } },
        { new: true }
      );

      if (!debitado) {
        for (const id of debitados) {
          await Usuario.updateOne({ _id: id }, { $inc: { [tipoPunto]: cantidad } });
        }
        await devolverAPendiente(apuesta._id);

        const usuario = await Usuario.findById(perdedorId).select('nombre');
        return res.status(400).json({
          message: `Saldo insuficiente de ${tipoPunto} para ${
            usuario ? usuario.nombre : 'un participante'
          }. La apuesta sigue pendiente.`
        });
      }

      debitados.push(perdedorId);
    }

    // Acreditar al ganador con el neto del pozo.
    await Usuario.updateOne({ _id: ganadorId }, { $inc: { [tipoPunto]: premio } });

    // Registrar los movimientos en el historial semanal como "apuesta"
    // para que no se confundan con el conteo normal.
    const esPuntoBueno = tipoPunto === 'dojos';
    const movimientos = apuesta.participantes.map((participante) => {
      const esGanador = participante.toString() === ganadorId;
      return {
        usuario: participante,
        delta: esGanador ? premio : -cantidad
      };
    });

    try {
      await RegistroSemanal.insertMany(
        movimientos.map((movimiento) => {
          const esGanador = movimiento.usuario.toString() === ganadorId;
          const detalle = esGanador
            ? esPuntoBueno
              ? `Ganó la apuesta (+${premio} ${tipoPunto})`
              : `Perdió la apuesta (+${premio} ${tipoPunto})`
            : `Aportó ${cantidad} ${tipoPunto} a la apuesta`;

          return {
            usuario: movimiento.usuario,
            semana: apuesta.semana || etiquetaSemana(),
            origen: 'apuesta',
            apuesta: apuesta._id,
            detalle,
            [tipoPunto]: movimiento.delta
          };
        })
      );
    } catch (errorHistorial) {
      // El historial es auxiliar: no se revierte una apuesta ya pagada por esto.
      console.error('No se pudo registrar la apuesta en el historial:', errorHistorial.message);
    }

    apuesta.cambios = movimientos;
    await apuesta.save();

    const apuestaResuelta = await Apuesta.findById(apuesta._id)
      .populate('participantes', 'nombre')
      .populate('ganador', 'nombre');

    res.json(apuestaResuelta);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// DELETE /api/apuestas/:id - Cancelar apuesta
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Identificador inválido' });
    }

    // Cancelación atómica: una apuesta resuelta ya movió puntos y no se toca.
    const apuesta = await Apuesta.findOneAndUpdate(
      { _id: req.params.id, estado: 'pendiente' },
      { $set: { estado: 'cancelada' } },
      { new: true }
    );

    if (!apuesta) {
      const existe = await Apuesta.findById(req.params.id);
      if (!existe) {
        return res.status(404).json({ message: 'Apuesta no encontrada' });
      }
      return res.status(409).json({ message: 'Solo se puede cancelar una apuesta pendiente' });
    }

    res.json({ message: 'Apuesta cancelada' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;
