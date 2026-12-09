/**
 * Ciclo de vida común a todas las suites: base temporal + servidor efímero + token.
 *
 *   const ctx = preparar();          // registra before/after/beforeEach
 *   ctx.cli.post('/ruta', body)       // cliente autenticado
 */
const { before, after, beforeEach } = require('node:test');
const db = require('./db');
const auth = require('./auth');

function preparar() {
  const ctx = { cli: null, token: null };

  before(async () => {
    await db.conectar();
    await auth.iniciarServidor();
    ctx.token = await auth.login();
    ctx.cli = auth.clienteAutenticado(ctx.token);
  });

  beforeEach(async () => {
    await db.limpiar();
  });

  after(async () => {
    await auth.detenerServidor();
    await db.cerrar();
  });

  return ctx;
}

/** Restaura un método parcheado tras la prueba (inyección de fallos). */
function parchear(objeto, metodo, reemplazo) {
  const original = objeto[metodo];
  objeto[metodo] = reemplazo(original);
  return () => {
    objeto[metodo] = original;
  };
}

module.exports = { preparar, parchear, api: auth.api };
