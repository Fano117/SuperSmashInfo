/**
 * Base de datos temporal y aislada para las pruebas.
 *
 * - Arranca un `mongod` propio (binario local, `MONGOD_BIN` o el del PATH) en un puerto libre y con
 *   un `dbpath` temporal. Nunca usa `MONGODB_URI` (producción).
 * - Si se define `TEST_MONGODB_URI`, se usa ese servidor en su lugar (solo para CI/local), siempre
 *   con una base `supersmash_test_<timestamp>` que se borra al terminar.
 */
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const mongoose = require('mongoose');

let proceso = null;
let dbpath = null;

const puertoLibre = () =>
  new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });

const esperarPuerto = (port, timeoutMs = 20000) =>
  new Promise((resolve, reject) => {
    const limite = Date.now() + timeoutMs;
    const intentar = () => {
      const socket = net.connect(port, '127.0.0.1');
      socket.once('connect', () => {
        socket.destroy();
        resolve();
      });
      socket.once('error', () => {
        socket.destroy();
        if (Date.now() > limite) reject(new Error(`mongod no respondió en el puerto ${port}`));
        else setTimeout(intentar, 100);
      });
    };
    intentar();
  });

async function iniciarMongod() {
  const port = await puertoLibre();
  dbpath = fs.mkdtempSync(path.join(os.tmpdir(), 'supersmash-mongod-'));
  const bin = process.env.MONGOD_BIN || 'mongod';
  proceso = spawn(
    bin,
    ['--port', String(port), '--dbpath', dbpath, '--bind_ip', '127.0.0.1', '--quiet', ...(process.platform === 'win32' ? [] : ['--nounixsocket'])],
    { stdio: 'ignore' }
  );
  proceso.on('error', (err) => {
    console.error(`No se pudo arrancar mongod (${bin}): ${err.message}`);
  });
  await esperarPuerto(port);
  return `mongodb://127.0.0.1:${port}`;
}

/** Conecta mongoose a una base `supersmash_test_<timestamp>` y sincroniza índices. */
async function conectar() {
  const base = process.env.TEST_MONGODB_URI || (await iniciarMongod());
  const nombre = `supersmash_test_${Date.now()}_${process.pid}`;
  await mongoose.connect(base, { dbName: nombre });
  // Los índices (únicos/parciales) deben existir antes de las pruebas de concurrencia.
  for (const modelo of Object.values(mongoose.models)) {
    await modelo.syncIndexes();
  }
  return nombre;
}

/** Vacía todas las colecciones (conserva los índices). */
async function limpiar() {
  const colecciones = await mongoose.connection.db.collections();
  await Promise.all(colecciones.map((c) => c.deleteMany({})));
}

/** Borra la base temporal, desconecta y detiene el mongod propio. */
async function cerrar() {
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.db.dropDatabase();
    await mongoose.disconnect();
  }
  if (proceso) {
    const salida = new Promise((resolve) => proceso.once('exit', resolve));
    proceso.kill();
    await Promise.race([salida, new Promise((r) => setTimeout(r, 5000))]);
    proceso = null;
  }
  if (dbpath) {
    try {
      fs.rmSync(dbpath, { recursive: true, force: true });
    } catch {
      // Windows puede retener el lock unos ms; el directorio es temporal.
    }
    dbpath = null;
  }
}

module.exports = { conectar, limpiar, cerrar };
