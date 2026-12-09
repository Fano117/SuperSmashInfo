const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const { Banco, Transaccion, Usuario } = require('../models');
const requireAuth = require('../middleware/requireAuth');
const { aNumero, esIdValido, redondear, sumaRedondeada } = require('../services/puntosService');
const { errorInterno, esDuplicado } = require('../services/respuestas');

/** Monto máximo por operación (evita errores de dedo que descuadren el banco). */
const MAX_MONTO = 1000000;
const MAX_DESCRIPCION = 200;

/** `_id` fijo para crear el banco si no existe: dos peticiones simultáneas no pueden duplicarlo. */
const BANCO_ID_INICIAL = new mongoose.Types.ObjectId('000000000000000000000001');

/**
 * Devuelve el banco único. Si hay varios (datos antiguos) usa el más antiguo; si no hay ninguno,
 * lo crea con un `_id` fijo (upsert idempotente) para que no se dupliquen en accesos concurrentes.
 */
const obtenerBanco = async () => {
  const existente = await Banco.findOne().sort({ createdAt: 1, _id: 1 });
  if (existente) return existente;
  try {
    return await Banco.findOneAndUpdate(
      { _id: BANCO_ID_INICIAL },
      { $setOnInsert: { total: 0 } },
      { upsert: true, new: true }
    );
  } catch (error) {
    if (esDuplicado(error)) return Banco.findById(BANCO_ID_INICIAL);
    throw error;
  }
};

/** Monto válido (> 0, ≤ máximo) redondeado a centavos, o `null`. */
const leerMonto = (crudo) => {
  const numero = aNumero(crudo);
  if (numero === undefined || Number.isNaN(numero) || numero <= 0 || numero > MAX_MONTO) return null;
  const monto = redondear(numero);
  return monto > 0 ? monto : null;
};

/** Jugador activo o respuesta de error ya enviada (`null`). */
const jugadorActivoORespuesta = async (res, usuarioId) => {
  if (!esIdValido(usuarioId)) {
    res.status(400).json({ message: 'Debe seleccionar un jugador válido' });
    return null;
  }
  const jugador = await Usuario.findOne({ _id: usuarioId, activo: { $ne: false } }).select('nombre deuda');
  if (!jugador) {
    res.status(404).json({ message: 'Jugador no encontrado o eliminado' });
    return null;
  }
  return jugador;
};

/** Descripción opcional: string recortado y acotado, o `null` si es inválida. */
const leerDescripcion = (crudo, porDefecto) => {
  if (crudo === undefined || crudo === null || crudo === '') return porDefecto;
  if (typeof crudo !== 'string') return null;
  const limpia = crudo.trim();
  if (limpia.length > MAX_DESCRIPCION) return null;
  return limpia || porDefecto;
};

// GET /api/banco - Obtener total del banco
router.get('/', async (req, res) => {
  try {
    res.json(await obtenerBanco());
  } catch (error) {
    errorInterno(res, error, 'Consultar banco');
  }
});

// POST /api/banco/pago - Registrar pago (ahorro o deuda)
router.post('/pago', requireAuth, async (req, res) => {
  try {
    const { usuarioId, monto: montoCrudo, descripcion, pagoDeuda } = req.body;

    const monto = leerMonto(montoCrudo);
    if (monto === null) {
      return res.status(400).json({ message: `Monto inválido: debe ser mayor que 0 y como máximo ${MAX_MONTO}` });
    }

    const esPagoDeuda = pagoDeuda === true || pagoDeuda === 'true';
    const desc = leerDescripcion(descripcion, esPagoDeuda ? 'Pago de deuda' : 'Pago de ahorro');
    if (desc === null) {
      return res.status(400).json({ message: `La descripción debe ser texto de hasta ${MAX_DESCRIPCION} caracteres` });
    }

    const jugador = await jugadorActivoORespuesta(res, usuarioId);
    if (!jugador) return;

    const banco = await obtenerBanco();

    // Pasos con compensación: banco → deuda → transacción. Si uno falla, se deshacen los previos.
    let bancoActualizado = null;
    let deudaAnterior = null;
    try {
      bancoActualizado = await Banco.findOneAndUpdate(
        { _id: banco._id },
        sumaRedondeada({ total: monto }),
        { new: true }
      );

      if (esPagoDeuda) {
        // Atómico y con suelo 0 en un solo paso (antes eran dos updates y un gasto concurrente
        // entre ambos podía perderse).
        const antes = await Usuario.findOneAndUpdate(
          { _id: jugador._id },
          [{ $set: { deuda: { $max: [0, { $round: [{ $subtract: [{ $ifNull: ['$deuda', 0] }, monto] }, 2] }] } } }],
          { new: false }
        );
        deudaAnterior = antes ? antes.deuda || 0 : null;
      }

      const transaccion = await Transaccion.create({
        usuario: jugador._id,
        monto,
        tipo: esPagoDeuda ? 'pago_deuda' : 'pago',
        descripcion: desc
      });

      return res.status(201).json({ transaccion, bancoTotal: bancoActualizado.total });
    } catch (error) {
      if (bancoActualizado) {
        await Banco.updateOne({ _id: banco._id }, sumaRedondeada({ total: -monto })).catch(() => {});
      }
      if (deudaAnterior !== null) {
        await Usuario.updateOne({ _id: jugador._id }, { $set: { deuda: deudaAnterior } }).catch(() => {});
      }
      throw error;
    }
  } catch (error) {
    errorInterno(res, error, 'Registrar pago');
  }
});

// POST /api/banco/gasto - Registrar gasto/retiro asociado a un usuario
// `prestamo` (opcional, por defecto true por compatibilidad): si es true el monto se suma a la deuda
// del jugador ("Préstamo Smash"); si es false solo se descuenta del banco y no genera deuda.
router.post('/gasto', requireAuth, async (req, res) => {
  try {
    const { usuarioId, monto: montoCrudo, descripcion, prestamo: prestamoCrudo } = req.body;

    if (!usuarioId) {
      return res.status(400).json({ message: 'Debe seleccionar un usuario' });
    }

    const monto = leerMonto(montoCrudo);
    if (monto === null) {
      return res.status(400).json({ message: 'Monto inválido' });
    }

    if (typeof descripcion !== 'string' || descripcion.trim() === '') {
      return res.status(400).json({ message: 'La descripción es requerida para gastos' });
    }
    const desc = leerDescripcion(descripcion, '');
    if (!desc) {
      return res.status(400).json({ message: `La descripción debe tener como máximo ${MAX_DESCRIPCION} caracteres` });
    }

    let esPrestamo;
    if (prestamoCrudo === undefined || prestamoCrudo === null || prestamoCrudo === true || prestamoCrudo === 'true') {
      esPrestamo = true;
    } else if (prestamoCrudo === false || prestamoCrudo === 'false') {
      esPrestamo = false;
    } else {
      return res.status(400).json({ message: 'El campo "prestamo" debe ser verdadero o falso' });
    }

    const jugador = await jugadorActivoORespuesta(res, usuarioId);
    if (!jugador) return;

    const banco = await obtenerBanco();

    // Descuento condicional: solo si el saldo alcanza en ese instante. Dos gastos simultáneos
    // ya no pueden dejar el banco en negativo (T-BAN-08).
    const bancoActualizado = await Banco.findOneAndUpdate(
      { _id: banco._id, total: { $gte: monto } },
      sumaRedondeada({ total: -monto }),
      { new: true }
    );
    if (!bancoActualizado) {
      return res.status(400).json({ message: 'Saldo insuficiente en el banco' });
    }

    let deudaSumada = false;
    try {
      if (esPrestamo) {
        // Préstamo Smash: el gasto se suma a la deuda del jugador.
        const resultado = await Usuario.updateOne(
          { _id: jugador._id, activo: { $ne: false } },
          sumaRedondeada({ deuda: monto })
        );
        if (resultado.matchedCount !== 1) {
          await Banco.updateOne({ _id: banco._id }, sumaRedondeada({ total: monto }));
          return res.status(404).json({ message: 'Jugador no encontrado o eliminado' });
        }
        deudaSumada = true;
      }

      const transaccion = await Transaccion.create({
        usuario: jugador._id,
        monto,
        tipo: 'retiro',
        descripcion: desc,
        prestamo: esPrestamo
      });

      return res.status(201).json({ transaccion, bancoTotal: bancoActualizado.total });
    } catch (error) {
      await Banco.updateOne({ _id: banco._id }, sumaRedondeada({ total: monto })).catch(() => {});
      if (deudaSumada) {
        await Usuario.updateOne({ _id: jugador._id }, sumaRedondeada({ deuda: -monto })).catch(() => {});
      }
      throw error;
    }
  } catch (error) {
    errorInterno(res, error, 'Registrar gasto');
  }
});

// GET /api/banco/historial - Obtener historial de transacciones
router.get('/historial', async (req, res) => {
  try {
    const transacciones = await Transaccion.find()
      .populate('usuario', 'nombre avatar fotoUrl')
      .sort({ createdAt: -1 })
      .limit(50);
    res.json(transacciones);
  } catch (error) {
    errorInterno(res, error, 'Historial del banco');
  }
});

// GET /api/banco/usuarios - Obtener deudas/saldos por usuario
router.get('/usuarios', async (req, res) => {
  try {
    const usuarios = await Usuario.find({ activo: { $ne: false } }).select('nombre deuda');
    res.json(usuarios);
  } catch (error) {
    errorInterno(res, error, 'Deudas por jugador');
  }
});

module.exports = router;
