const crypto = require('crypto');

/**
 * Servicio de autenticación mínima para las operaciones sensibles.
 *
 * - La contraseña vive SOLO en el servidor (`APP_PASSWORD`).
 * - Los tokens son firmados con HMAC-SHA256 usando `AUTH_SECRET` y caducan.
 * - No se guarda la contraseña en el cliente ni se compara allí.
 */

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 horas

function getPassword() {
  return process.env.APP_PASSWORD || null;
}

function getSecret() {
  return process.env.AUTH_SECRET || null;
}

function isConfigured() {
  return Boolean(getPassword() && getSecret());
}

/** Comparación en tiempo constante para evitar ataques de temporización. */
function safeEquals(a, b) {
  const bufferA = Buffer.from(String(a));
  const bufferB = Buffer.from(String(b));
  if (bufferA.length !== bufferB.length) return false;
  return crypto.timingSafeEqual(bufferA, bufferB);
}

function verifyPassword(password) {
  const expected = getPassword();
  if (!expected) return false;
  if (typeof password !== 'string' || password.length === 0) return false;
  return safeEquals(password, expected);
}

function sign(data) {
  return crypto.createHmac('sha256', getSecret()).update(data).digest('base64url');
}

function createToken() {
  if (!getSecret()) throw new Error('AUTH_SECRET no configurado');
  const exp = Date.now() + TOKEN_TTL_MS;
  const payload = Buffer.from(JSON.stringify({ exp })).toString('base64url');
  return {
    token: `${payload}.${sign(payload)}`,
    expiresAt: new Date(exp).toISOString(),
    expiresIn: TOKEN_TTL_MS,
  };
}

function verifyToken(token) {
  if (typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;

  const [payload, signature] = parts;
  const secret = getSecret();
  if (!secret) return false;
  if (!safeEquals(signature, sign(payload))) return false;

  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return typeof data.exp === 'number' && data.exp > Date.now();
  } catch {
    return false;
  }
}

module.exports = {
  TOKEN_TTL_MS,
  isConfigured,
  verifyPassword,
  createToken,
  verifyToken,
};
