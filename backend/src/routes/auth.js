const express = require('express');
const router = express.Router();

const {
  isConfigured,
  verifyPassword,
  createToken,
} = require('../services/authService');

// Límite simple de intentos para frenar fuerza bruta (en memoria)
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;
const attempts = new Map();

function getAttempt(ip) {
  const now = Date.now();
  const current = attempts.get(ip);
  if (!current || current.resetAt <= now) {
    return { count: 0, resetAt: now + WINDOW_MS };
  }
  return current;
}

function registerFailure(ip) {
  const current = getAttempt(ip);
  attempts.set(ip, { count: current.count + 1, resetAt: current.resetAt });
}

function clearAttempts(ip) {
  attempts.delete(ip);
}

// POST /api/auth/login — verifica la contraseña y devuelve un token temporal
router.post('/login', (req, res) => {
  if (!isConfigured()) {
    return res.status(503).json({
      message:
        'Autenticación no configurada en el servidor. Define APP_PASSWORD y AUTH_SECRET.',
    });
  }

  const ip = req.ip || 'unknown';
  const { count, resetAt } = getAttempt(ip);

  if (count >= MAX_ATTEMPTS) {
    const minutes = Math.max(1, Math.ceil((resetAt - Date.now()) / 60000));
    return res.status(429).json({
      message: `Demasiados intentos. Intenta de nuevo en ${minutes} min.`,
    });
  }

  const { password } = req.body || {};

  if (!verifyPassword(password)) {
    registerFailure(ip);
    return res.status(401).json({ message: 'Contraseña incorrecta' });
  }

  clearAttempts(ip);

  try {
    const { token, expiresAt, expiresIn } = createToken();
    return res.json({ token, expiresAt, expiresIn });
  } catch (error) {
    console.error('Error creando token:', error);
    return res.status(500).json({ message: 'No se pudo crear la sesión' });
  }
});

module.exports = router;
