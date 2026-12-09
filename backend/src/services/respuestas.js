/**
 * Respuestas de error homogéneas.
 *
 * Un error inesperado responde 500 sin filtrar el mensaje interno (salvo en `development`), para no
 * exponer detalles de MongoDB en producción.
 */
function errorInterno(res, error, contexto = 'Operación') {
  console.error(`${contexto}:`, error);
  return res.status(500).json({
    message: 'Error interno del servidor. No se aplicó ningún cambio; intenta de nuevo.',
    ...(process.env.NODE_ENV === 'development' && { detalle: error.message }),
  });
}

/** ¿Es un error de índice único de MongoDB? */
const esDuplicado = (error) => Boolean(error && (error.code === 11000 || error.code === 11001));

module.exports = { errorInterno, esDuplicado };
