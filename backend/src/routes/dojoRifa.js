const express = require('express');
const router = express.Router();
const { DojoRifa } = require('../models');
const requireAuth = require('../middleware/requireAuth');
const { esIdValido } = require('../services/puntosService');
const { esDuplicado } = require('../services/respuestas');

const MAX_RESULTADOS = 200;
const MAX_TEXTO = 100;

/** Las respuestas de este módulo usan `error` (contrato histórico) además de `message`. */
const fallo = (res, status, texto) => res.status(status).json({ error: texto, message: texto });

const textoValido = (valor) =>
  typeof valor === 'string' && valor.trim().length > 0 && valor.trim().length <= MAX_TEXTO;

/** Valida y limpia los resultados. Devuelve `{ resultados }` o `{ error }`. */
const leerResultados = (crudos) => {
  if (!Array.isArray(crudos) || crudos.length === 0) {
    return { error: 'Se requieren resultados para guardar la rifa' };
  }
  if (crudos.length > MAX_RESULTADOS) {
    return { error: `Máximo ${MAX_RESULTADOS} resultados por rifa` };
  }

  const resultados = [];
  const cosas = new Set();
  for (const r of crudos) {
    if (!r || typeof r !== 'object' || !textoValido(r.cosa) || !textoValido(r.jugador)) {
      return { error: `Cada resultado necesita "cosa" y "jugador" (texto de 1 a ${MAX_TEXTO} caracteres)` };
    }
    const cosa = r.cosa.trim();
    const clave = cosa.toLowerCase();
    // Regla de la rifa: una cosa asignada no vuelve a salir hasta reiniciar.
    if (cosas.has(clave)) {
      return { error: `"${cosa}" aparece asignada dos veces en la misma rifa` };
    }
    cosas.add(clave);
    resultados.push({ cosa, jugador: r.jugador.trim() });
  }
  return { resultados };
};

// POST /api/dojo-rifa - Guardar una rifa terminada
// `clave` (opcional): identificador de la rifa generado por la app. Si llega dos veces (doble toque
// o reintento), se devuelve la rifa ya guardada en lugar de crear otra (T-RIF-03).
router.post('/', requireAuth, async (req, res) => {
  try {
    const { nombre, clave } = req.body;

    const { resultados, error } = leerResultados(req.body.resultados);
    if (error) {
      return fallo(res, 400, error);
    }
    if (nombre !== undefined && nombre !== null && nombre !== '' && !textoValido(nombre)) {
      return fallo(res, 400, `El nombre debe ser texto de hasta ${MAX_TEXTO} caracteres`);
    }
    if (clave !== undefined && clave !== null && !(typeof clave === 'string' && /^[\w-]{1,100}$/.test(clave))) {
      return fallo(res, 400, 'Clave de rifa inválida');
    }

    const datos = {
      nombre: textoValido(nombre) ? nombre.trim() : `Rifa del Dojo - ${new Date().toLocaleDateString()}`,
      resultados,
      totalCosas: resultados.length,
    };

    if (!clave) {
      const nuevaRifa = await DojoRifa.create(datos);
      return res.status(201).json({ message: 'Rifa guardada exitosamente', rifa: nuevaRifa });
    }

    const guardar = () =>
      DojoRifa.findOneAndUpdate(
        { clave },
        { $setOnInsert: { ...datos, clave } },
        { upsert: true, new: true, includeResultMetadata: true }
      );
    let resultado;
    try {
      resultado = await guardar();
    } catch (errorGuardar) {
      if (!esDuplicado(errorGuardar)) throw errorGuardar;
      resultado = await guardar();
    }
    const creada = !resultado.lastErrorObject?.updatedExisting;
    return res.status(creada ? 201 : 200).json({
      message: creada ? 'Rifa guardada exitosamente' : 'Esta rifa ya estaba guardada',
      rifa: resultado.value,
    });
  } catch (error) {
    console.error('Error al guardar rifa:', error);
    fallo(res, 500, 'Error al guardar la rifa');
  }
});

// GET /api/dojo-rifa/ultima - Obtener la última rifa guardada
router.get('/ultima', async (req, res) => {
  try {
    const ultimaRifa = await DojoRifa.findOne().sort({ createdAt: -1, _id: -1 });

    if (!ultimaRifa) {
      return fallo(res, 404, 'No hay rifas guardadas');
    }

    res.json(ultimaRifa);
  } catch (error) {
    console.error('Error al obtener última rifa:', error);
    fallo(res, 500, 'Error al obtener la última rifa');
  }
});

// GET /api/dojo-rifa - Obtener todas las rifas (historial)
router.get('/', async (req, res) => {
  try {
    const rifas = await DojoRifa.find()
      .sort({ createdAt: -1, _id: -1 })
      .limit(10);

    res.json(rifas);
  } catch (error) {
    console.error('Error al obtener rifas:', error);
    fallo(res, 500, 'Error al obtener las rifas');
  }
});

// DELETE /api/dojo-rifa/:id - Eliminar una rifa
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    if (!esIdValido(id)) {
      return fallo(res, 400, 'Identificador inválido');
    }
    const eliminada = await DojoRifa.findByIdAndDelete(id);
    if (!eliminada) {
      return fallo(res, 404, 'Rifa no encontrada');
    }
    res.json({ message: 'Rifa eliminada' });
  } catch (error) {
    console.error('Error al eliminar rifa:', error);
    fallo(res, 500, 'Error al eliminar la rifa');
  }
});

module.exports = router;
