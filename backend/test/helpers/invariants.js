/**
 * Invariantes globales del dominio (docs/07-PLAN-PRUEBAS.md §6).
 *
 * `comprobarInvariantes()` revisa la base completa y lanza un AssertionError con el detalle de
 * cada violación. Las invariantes 9 (mutación sin token) y 10 (auditoría de edición) dependen de
 * la petición concreta y se comprueban con `sinCambios()` y en las suites.
 */
const assert = require('node:assert/strict');
const {
  Usuario,
  RegistroSemanal,
  Banco,
  Transaccion,
  Apuesta,
  Highscore,
} = require('../../src/models');

const CAMPOS = ['dojos', 'pendejos', 'mimidos', 'castitontos', 'chescos'];
const r2 = (n) => Math.round(n * 100) / 100;
const igual = (a, b) => Math.abs(r2(a) - r2(b)) < 1e-9;

async function comprobarInvariantes({ omitir = [] } = {}) {
  const errores = [];
  const usuarios = await Usuario.find().lean({ virtuals: false });
  const registros = await RegistroSemanal.find().lean();

  // 1. total = dojos − pendejos − mimidos − castitontos (chescos neutral)
  if (!omitir.includes(1)) {
    for (const u of await Usuario.find()) {
      const esperado = u.dojos - u.pendejos - u.mimidos - u.castitontos;
      if (!igual(u.total, esperado)) errores.push(`I1 ${u.nombre}: total ${u.total} ≠ ${esperado}`);
    }
  }

  // 2. Puntos del usuario = Σ de sus registros (conteo + apuesta), por categoría
  if (!omitir.includes(2)) {
    for (const u of usuarios) {
      const propios = registros.filter((r) => String(r.usuario) === String(u._id));
      for (const c of CAMPOS) {
        const suma = propios.reduce((acc, r) => acc + (r[c] || 0), 0);
        if (!igual(u[c], suma)) errores.push(`I2 ${u.nombre}.${c}: usuario ${u[c]} ≠ Σregistros ${r2(suma)}`);
      }
    }
  }

  // 4. Máximo un conteo con dojos > 0 por (usuario, semana)
  const vistos = new Map();
  for (const r of registros) {
    if ((r.origen ?? 'conteo') !== 'conteo' || !(r.dojos > 0)) continue;
    const clave = `${r.usuario}|${r.semana}`;
    vistos.set(clave, (vistos.get(clave) || 0) + 1);
  }
  for (const [clave, n] of vistos) if (n > 1) errores.push(`I4 ${clave}: ${n} conteos con dojos`);

  // 5. Ningún saldo de categoría ni deuda negativo
  for (const u of usuarios) {
    for (const c of [...CAMPOS, 'deuda']) {
      if ((u[c] || 0) < 0) errores.push(`I5 ${u.nombre}.${c} negativo: ${u[c]}`);
    }
  }

  // 6. banco.total = Σ pagos − Σ retiros; deuda = reproducción de retiros/abonos con suelo 0
  const bancos = await Banco.find().lean();
  if (bancos.length > 1) errores.push(`I6 hay ${bancos.length} documentos de banco`);
  const transacciones = await Transaccion.find().sort({ createdAt: 1, _id: 1 }).lean();
  const totalEsperado = transacciones.reduce(
    (acc, t) => acc + (t.tipo === 'retiro' ? -t.monto : t.monto),
    0
  );
  const totalBanco = bancos.reduce((acc, b) => acc + b.total, 0);
  if (!igual(totalBanco, totalEsperado)) errores.push(`I6 banco ${totalBanco} ≠ Σtransacciones ${r2(totalEsperado)}`);
  if (totalBanco < 0) errores.push(`I6 banco negativo: ${totalBanco}`);
  for (const t of transacciones) {
    if (t.usuario && !usuarios.some((u) => String(u._id) === String(t.usuario))) {
      errores.push(`I6 transacción huérfana ${t._id} (usuario ${t.usuario})`);
    }
  }
  for (const u of omitir.includes('deuda') ? [] : usuarios) {
    let deuda = 0;
    for (const t of transacciones.filter((x) => String(x.usuario) === String(u._id))) {
      if (t.tipo === 'retiro' && t.prestamo !== false) deuda += t.monto;
      if (t.tipo === 'pago_deuda') deuda = Math.max(0, deuda - t.monto);
    }
    if (!igual(u.deuda || 0, deuda)) errores.push(`I6 ${u.nombre}.deuda ${u.deuda} ≠ reproducida ${r2(deuda)}`);
  }

  // 3 y 7. Apuestas resueltas: Σdelta = 0, un registro por participante, sin duplicados.
  // (La 3 —la suma global por categoría no cambia— es consecuencia de Σdelta = 0 por apuesta.)
  const apuestas = await Apuesta.find().lean();
  for (const a of apuestas) {
    const movs = registros.filter((r) => String(r.apuesta) === String(a._id));
    if (a.estado !== 'resuelta') {
      if (movs.length > 0) errores.push(`I7 apuesta ${a.estado} ${a._id} tiene ${movs.length} movimientos`);
      continue;
    }
    const sumaDeltas = (a.cambios || []).reduce((acc, c) => acc + c.delta, 0);
    if (!igual(sumaDeltas, 0)) errores.push(`I3/I7 apuesta ${a._id}: Σdelta = ${sumaDeltas}`);
    if ((a.cambios || []).length !== a.participantes.length) {
      errores.push(`I7 apuesta ${a._id}: ${a.cambios.length} cambios para ${a.participantes.length} participantes`);
    }
    const porUsuario = new Map();
    for (const m of movs) porUsuario.set(String(m.usuario), (porUsuario.get(String(m.usuario)) || 0) + 1);
    for (const p of a.participantes) {
      const n = porUsuario.get(String(p)) || 0;
      if (n !== 1) errores.push(`I7 apuesta ${a._id}: ${n} registros para ${p}`);
    }
    const sumaHistorial = movs.reduce((acc, m) => acc + (m[a.tipoPunto] || 0), 0);
    if (!igual(sumaHistorial, 0)) errores.push(`I7 apuesta ${a._id}: Σhistorial = ${sumaHistorial}`);
  }

  // 8. Highscores únicos por (juego, usuario)
  const hs = await Highscore.find().lean();
  const claves = new Set();
  for (const h of hs) {
    const clave = `${h.juego}|${h.usuario}`;
    if (claves.has(clave)) errores.push(`I8 highscore duplicado ${clave}`);
    claves.add(clave);
    if (h.puntuacion < 0) errores.push(`I8 highscore negativo ${clave}`);
  }

  assert.deepEqual(errores, [], `Invariantes violadas:\n  ${errores.join('\n  ')}`);
}

/** Foto de la base para verificar que una petición no escribió nada (invariante 9). */
async function fotoBase() {
  const [usuarios, registros, banco, transacciones, apuestas, highscores] = await Promise.all([
    Usuario.find().sort({ _id: 1 }).lean(),
    RegistroSemanal.find().sort({ _id: 1 }).lean(),
    Banco.find().lean(),
    Transaccion.find().sort({ _id: 1 }).lean(),
    Apuesta.find().sort({ _id: 1 }).lean(),
    Highscore.find().sort({ _id: 1 }).lean(),
  ]);
  const rifas = await require('../../src/models').DojoRifa.find().sort({ _id: 1 }).lean();
  // `updatedAt`/`__v` son metadatos: una compensación (rollback) los toca aunque los datos queden
  // idénticos. Lo que se exige es que los datos de negocio no cambien.
  return JSON.stringify({ usuarios, registros, banco, transacciones, apuestas, highscores, rifas }, (clave, valor) =>
    clave === 'updatedAt' || clave === '__v' ? undefined : valor
  );
}

/** Ejecuta `fn` y comprueba que la base quedó idéntica. Devuelve el resultado de `fn`. */
async function sinCambios(fn) {
  const antes = await fotoBase();
  const resultado = await fn();
  const despues = await fotoBase();
  assert.equal(despues, antes, 'La petición modificó la base de datos');
  return resultado;
}

module.exports = { comprobarInvariantes, sinCambios, fotoBase, r2 };
