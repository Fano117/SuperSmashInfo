const { isConfigured, verifyToken } = require('../services/authService');

/**
 * Exige un token válido en `Authorization: Bearer <token>`.
 * Se aplica solo a operaciones sensibles (mutaciones con efecto económico o de puntaje).
 */
module.exports = function requireAuth(req, res, next) {
  if (!isConfigured()) {
    return res.status(503).json({
      message:
        'Autenticación no configurada en el servidor. Define APP_PASSWORD y AUTH_SECRET.',
    });
  }

  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token || !verifyToken(token)) {
    return res.status(401).json({
      message: 'No autorizado. Ingresa la contraseña nuevamente.',
    });
  }

  return next();
};
