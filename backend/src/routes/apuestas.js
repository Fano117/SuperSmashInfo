const express = require('express');
const router = express.Router();
const { Apuesta, Usuario, RegistroSemanal } = require('../models');
const requireAuth = require('../middleware/requireAuth');
const { etiquetaSemanaDojo } = require('../services/semanaService');
const {
  redondear,
  esIdValido,
  aNumero,
  MAX_VALOR_PUNTOS,
  sumaRedondeada,
} = require('../services/puntosService');
const { errorInterno } = require('../services/respuestas');

const TIPOS_PUNTO = ['dojos', 'pendejos', 'mimidos', 'castitontos', 'chescos'];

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
      .populate('cambios.usuario', 'nombre')
      .sort({ createdAt: -1 });
    res.json(apuestas);
  } catch (error) {
    errorInterno(res, error, 'Listar apuestas');
  }
});

// GET /api/apuestas/historial - Obtener historial de apuestas
router.get('/historial', async (req, res) => {
  try {
    const apuestas = await Apuesta.find({ estado: 'resuelta' })
      .populate('participantes', 'nombre')
      .populate('ganador', 'nombre')
      .populate('cambios.usuario', 'nombre')
      .sort({ createdAt: -1 })
      .limit(20);
    res.json(apuestas);
  } catch (error) {
    errorInterno(res, error, 'Historial de apuestas');
  }
});

// POST /api/apuestas - Crear nueva apuesta
router.post('/', requireAuth, async (req, res) => {
  try {
    const { participantes, tipoPunto, cantidad } = req.body;

    if (!Array.isArray(participantes) || participantes.length < 2) {
      return res.status(400).json({ message: 'La apuesta necesita al menos 2 participantes' });
    }

    if (!participantes.every((id) => esIdValido(id))) {
      return res.status(400).json({ message: 'Hay un participante inválido' });
    }

    const idsUnicos = [...new Set(participantes.map((id) => id.toString().toLowerCase()))];
    if (idsUnicos.length !== participantes.length) {
      return res.status(400).json({ message: 'No se puede repetir un participante' });
    }

    if (!TIPOS_PUNTO.includes(tipoPunto)) {
      return res.status(400).json({ message: 'Tipo de punto inválido' });
    }

    const monto = aNumero(cantidad);
    if (monto === undefined || Number.isNaN(monto) || monto <= 0) {
      return res.status(400).json({ message: 'La cantidad debe ser mayor que 0' });
    }
    if (monto > MAX_VALOR_PUNTOS) {
      return res.status(400).json({ message: `La cantidad no puede superar ${MAX_VALOR_PUNTOS}` });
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
      semana: etiquetaSemanaDojo(),
      estado: 'pendiente'
    });

    await apuesta.save();

    const apuestaPopulada = await Apuesta.findById(apuesta._id)
      .populate('participantes', 'nombre');

    res.status(201).json(apuestaPopulada);
  } catch (error) {
    errorInterno(res, error, 'Crear apuesta');
  }
});

// POST /api/apuestas/:id/resolver - Resolver apuesta
router.post('/:id/resolver', requireAuth, async (req, res) => {
  try {
    const { ganadorId } = req.body;

    if (!esIdValido(req.params.id) || !esIdValido(ganadorId)) {
      return res.status(400).json({ message: 'Identificador inválido' });
    }
    const elegido = String(ganadorId).toLowerCase();

    // Reclamo atómico: solo una petición puede pasar la apuesta a "resuelta".
    // Es lo que impide que se dupliquen los puntos con dobles toques o reintentos.
    // El elegido debe ser participante: se exige en el mismo filtro del reclamo.
    const apuesta = await Apuesta.findOneAndUpdate(
      { _id: req.params.id, estado: 'pendiente', participantes: elegido },
      { $set: { estado: 'resuelta', ganador: elegido, resueltaEn: new Date() } },
      { new: true }
    );

    if (!apuesta) {
      const existe = await Apuesta.findById(req.params.id).select('estado');
      if (!existe) {
        return res.status(404).json({ message: 'Apuesta no encontrada' });
      }
      if (existe.estado !== 'pendiente') {
        return res.status(409).json({ message: 'La apuesta ya fue resuelta o cancelada' });
      }
      return res.status(400).json({ message: 'El jugador elegido debe ser un participante de la apuesta' });
    }

    const cantidad = apuesta.cantidad;
    const tipoPunto = apuesta.tipoPunto;
    const esPuntoBueno = tipoPunto === 'dojos';
    const otros = apuesta.participantes.filter((p) => p.toString() !== elegido);

    // Con dojos el elegido es el GANADOR; con pendejos/mimidos/castitontos/chescos es el
    // PERDEDOR. En ambos casos el elegido recibe lo aportado por el resto y cada uno de
    // los demás pierde `cantidad` del mismo punto, así que el total de puntos no cambia.
    // Ej.: 4 × 0.5 → elegido +1.5, cada uno de los otros 3 −0.5 (suma 0).
    const premio = redondear(cantidad * otros.length);

    // Compensación: si cualquier paso falla, se devuelven los puntos movidos, se borra el
    // historial parcial y la apuesta vuelve a "pendiente". Nada queda a medias (T-APU-10).
    const debitados = [];
    let acreditado = false;
    const revertirResolucion = async () => {
      for (const id of debitados) {
        await Usuario.updateOne({ _id: id }, sumaRedondeada({ [tipoPunto]: cantidad }));
      }
      if (acreditado) {
        await Usuario.updateOne({ _id: elegido }, sumaRedondeada({ [tipoPunto]: -premio }));
      }
      await RegistroSemanal.deleteMany({ apuesta: apuesta._id });
      await devolverAPendiente(apuesta._id);
    };

    try {
      // Debitar a los demás con guarda de saldo: nadie queda en negativo.
      for (const otroId of otros) {
        const debitado = await Usuario.findOneAndUpdate(
          { _id: otroId, [tipoPunto]: { $gte: cantidad } },
          sumaRedondeada({ [tipoPunto]: -cantidad }),
          { new: true }
        );

        if (!debitado) {
          await revertirResolucion();

          const usuario = await Usuario.findById(otroId).select('nombre');
          return res.status(400).json({
            message: `Saldo insuficiente de ${tipoPunto} para ${
              usuario ? usuario.nombre : 'un participante'
            }. La apuesta sigue pendiente.`
          });
        }

        debitados.push(otroId);
      }

      // Acreditar al elegido con lo aportado por el resto.
      await Usuario.updateOne({ _id: elegido }, sumaRedondeada({ [tipoPunto]: premio }));
      acreditado = true;

      // Movimientos de la apuesta: un registro por participante, con su rol.
      const movimientos = apuesta.participantes.map((participante) => {
        const esElegido = participante.toString() === elegido;
        return {
          usuario: participante,
          delta: esElegido ? premio : -cantidad,
          rol: esElegido === esPuntoBueno ? 'ganador' : 'perdedor'
        };
      });

      // Se registran en el historial semanal como "apuesta" para no confundirlos con el conteo
      // normal. Forman parte de la contabilidad (Σ registros = puntos), así que si fallan se
      // revierte la apuesta completa.
      await RegistroSemanal.insertMany(
        movimientos.map((movimiento) => {
          const esElegido = movimiento.usuario.toString() === elegido;
          let detalle;
          if (esPuntoBueno) {
            detalle = esElegido
              ? `Ganó la apuesta de ${cantidad} ${tipoPunto}`
              : `Perdió la apuesta de ${cantidad} ${tipoPunto}`;
          } else {
            detalle = esElegido
              ? `Perdió la apuesta de ${cantidad} ${tipoPunto}`
              : `Se libró de la apuesta de ${cantidad} ${tipoPunto}`;
          }

          return {
            usuario: movimiento.usuario,
            semana: apuesta.semana || etiquetaSemanaDojo(),
            origen: 'apuesta',
            apuesta: apuesta._id,
            rol: movimiento.rol,
            detalle,
            [tipoPunto]: movimiento.delta
          };
        })
      );

      await Apuesta.updateOne({ _id: apuesta._id }, { $set: { cambios: movimientos } });
    } catch (errorResolucion) {
      await revertirResolucion().catch((e) =>
        console.error('No se pudo revertir la apuesta', String(apuesta._id), e.message)
      );
      throw errorResolucion;
    }

    const apuestaResuelta = await Apuesta.findById(apuesta._id)
      .populate('participantes', 'nombre')
      .populate('ganador', 'nombre')
      .populate('cambios.usuario', 'nombre');

    res.json(apuestaResuelta);
  } catch (error) {
    errorInterno(res, error, 'Resolver apuesta');
  }
});

// DELETE /api/apuestas/:id - Cancelar apuesta
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    if (!esIdValido(req.params.id)) {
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
    errorInterno(res, error, 'Cancelar apuesta');
  }
});

module.exports = router;
