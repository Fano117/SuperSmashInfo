/**
 * Entorno de prueba y cliente HTTP autenticado.
 *
 * Las credenciales son ficticias y solo existen en el proceso de pruebas.
 */
const crypto = require('node:crypto');

process.env.NODE_ENV = 'test';
process.env.APP_PASSWORD = process.env.TEST_APP_PASSWORD || `test-${crypto.randomUUID()}`;
process.env.AUTH_SECRET = `secret-${crypto.randomUUID()}`;

const app = require('../../src/app');

let servidor = null;
let baseUrl = null;

/** Levanta la app en un puerto efímero y espera a `GET /health`. */
async function iniciarServidor() {
  servidor = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  baseUrl = `http://127.0.0.1:${servidor.address().port}`;
  const salud = await fetch(`${baseUrl}/health`);
  if (!salud.ok) throw new Error('El servidor de pruebas no respondió /health');
  return baseUrl;
}

async function detenerServidor() {
  if (servidor) {
    servidor.closeAllConnections?.();
    await new Promise((resolve) => servidor.close(resolve));
    servidor = null;
  }
}

/**
 * Petición a la API. Devuelve `{ status, body }` (body JSON o texto).
 * `token: null` envía la petición sin cabecera Authorization.
 */
async function api(metodo, ruta, { body, token, headers = {} } = {}) {
  const opciones = { method: metodo, headers: { ...headers } };
  if (body !== undefined) {
    opciones.headers['Content-Type'] = 'application/json';
    opciones.body = typeof body === 'string' ? body : JSON.stringify(body);
  }
  if (token) opciones.headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}/api${ruta}`, opciones);
  const texto = await res.text();
  let datos = texto;
  try {
    datos = JSON.parse(texto);
  } catch {
    // respuesta no JSON (p. ej. XLSX)
  }
  return { status: res.status, body: datos, headers: res.headers };
}

/** Login con la contraseña de prueba; devuelve el token. */
async function login() {
  const { status, body } = await api('POST', '/auth/login', {
    body: { password: process.env.APP_PASSWORD },
  });
  if (status !== 200) throw new Error(`Login falló (${status}): ${JSON.stringify(body)}`);
  return body.token;
}

/** Cliente con token: `cliente.post('/ruta', body)` etc. */
function clienteAutenticado(token) {
  return {
    get: (ruta) => api('GET', ruta, { token }),
    post: (ruta, body) => api('POST', ruta, { body, token }),
    put: (ruta, body) => api('PUT', ruta, { body, token }),
    del: (ruta) => api('DELETE', ruta, { token }),
  };
}

module.exports = {
  iniciarServidor,
  detenerServidor,
  api,
  login,
  clienteAutenticado,
  getBaseUrl: () => baseUrl,
};
