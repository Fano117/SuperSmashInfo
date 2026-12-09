const { describe, test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { preparar, parchear, api } = require('./helpers/contexto');
const { crearJugador, crearJugadores, fondearBanco, asignarDeuda } = require('./helpers/seed');
const { comprobarInvariantes, sinCambios } = require('./helpers/invariants');
const { Usuario, Banco, Transaccion } = require('../src/models');

const ctx = preparar();
let restaurar = null;
afterEach(() => {
  if (restaurar) {
    restaurar();
    restaurar = null;
  }
});

const totalBanco = async () => (await Banco.findOne().lean())?.total ?? 0;
const deuda = async (j) => (await Usuario.findById(j._id).lean()).deuda;

describe('Banco — pagos', () => {
  test('T-BAN-01 pago de ahorro suma el monto exacto y crea transacción "pago"', async () => {
    const j = await crearJugador('Ana');
    const res = await ctx.cli.post('/banco/pago', { usuarioId: j._id, monto: 100.5 });
    assert.equal(res.status, 201);
    assert.equal(res.body.bancoTotal, 100.5);
    assert.equal(res.body.transaccion.tipo, 'pago');
    assert.equal(await totalBanco(), 100.5);
    await comprobarInvariantes();
  });

  test('T-BAN-02 pago de deuda 100 con deuda 150 → deuda 50 y banco +100', async () => {
    const j = await crearJugador('Ana');
    await asignarDeuda(j, 150);
    const antes = await totalBanco();
    const res = await ctx.cli.post('/banco/pago', { usuarioId: j._id, monto: 100, pagoDeuda: true });
    assert.equal(res.status, 201);
    assert.equal(await deuda(j), 50);
    assert.equal(await totalBanco(), antes + 100);
    await comprobarInvariantes();
  });

  test('T-BAN-03 abono mayor que la deuda → deuda 0 (nunca negativa); el excedente se suma al banco como ahorro (decisión 2026-12-05)', async () => {
    const j = await crearJugador('Ana');
    await asignarDeuda(j, 30);
    const antes = await totalBanco();
    const res = await ctx.cli.post('/banco/pago', { usuarioId: j._id, monto: 50, pagoDeuda: true });
    assert.equal(res.status, 201);
    assert.equal(await deuda(j), 0);
    assert.equal(await totalBanco(), antes + 50);
    await comprobarInvariantes();
  });

  test('abonos de deuda concurrentes con gastos no pierden deuda (actualización atómica con suelo 0)', async () => {
    const j = await crearJugador('Ana');
    await asignarDeuda(j, 50);
    await fondearBanco(1000, j);
    await Promise.all([
      ctx.cli.post('/banco/pago', { usuarioId: j._id, monto: 100, pagoDeuda: true }),
      ...Array.from({ length: 5 }, () => ctx.cli.post('/banco/gasto', { usuarioId: j._id, monto: 10, descripcion: 'x' })),
    ]);
    // Con suelo 0 el resultado depende del orden real (abono antes o después de los gastos), así
    // que la deuda se acota en vez de reproducirse: entre 0 y 50 y nunca negativa.
    const final = await deuda(j);
    assert.ok(final >= 0 && final <= 50, `deuda ${final}`);
    await comprobarInvariantes({ omitir: ['deuda'] });
  });

  test('T-BAN-04 monto 0, negativo, NaN, string no numérica, ausente → 400 sin escribir', async () => {
    const j = await crearJugador('Ana');
    for (const monto of [0, -5, 'abc', undefined, null, {}, '', 1e12]) {
      const res = await sinCambios(() => ctx.cli.post('/banco/pago', { usuarioId: j._id, monto }));
      assert.equal(res.status, 400, `monto ${JSON.stringify(monto)} → ${res.status}`);
    }
  });

  test('T-BAN-05 usuarioId inválido, inexistente o eliminado en pago → 400/404 sin transacción huérfana', async () => {
    const eliminado = await crearJugador('Borrado', {}, { activo: false });
    for (const usuarioId of ['abc', '0123456789abcdef01234567', eliminado._id, undefined]) {
      const res = await sinCambios(() => ctx.cli.post('/banco/pago', { usuarioId, monto: 10 }));
      assert.ok([400, 404].includes(res.status), `${usuarioId} → ${res.status}`);
    }
  });

  test('T-BAN-14 pago sin token → 401', async () => {
    const j = await crearJugador('Ana');
    const res = await sinCambios(() => api('POST', '/banco/pago', { body: { usuarioId: j._id, monto: 10 } }));
    assert.equal(res.status, 401);
  });
});

describe('Banco — gastos', () => {
  test('T-BAN-06 gasto válido: banco −monto, deuda +monto, transacción "retiro"', async () => {
    const j = await crearJugador('Ana');
    await fondearBanco(200, j);
    const res = await ctx.cli.post('/banco/gasto', { usuarioId: j._id, monto: 80, descripcion: 'Pizza' });
    assert.equal(res.status, 201);
    assert.equal(res.body.transaccion.tipo, 'retiro');
    assert.equal(await totalBanco(), 120);
    assert.equal(await deuda(j), 80);
    await comprobarInvariantes();
  });

  test('T-BAN-16 gasto sin "Préstamo Smash" (prestamo:false): banco −monto, deuda intacta', async () => {
    const j = await crearJugador('Ana');
    await fondearBanco(200, j);
    const res = await ctx.cli.post('/banco/gasto', { usuarioId: j._id, monto: 80, descripcion: 'Botanas', prestamo: false });
    assert.equal(res.status, 201);
    assert.equal(res.body.transaccion.tipo, 'retiro');
    assert.equal(res.body.transaccion.prestamo, false);
    assert.equal(await totalBanco(), 120);
    assert.equal(await deuda(j), 0);
    await comprobarInvariantes();
  });

  test('T-BAN-17 gasto con "Préstamo Smash" (prestamo:true) suma deuda; prestamo inválido → 400', async () => {
    const j = await crearJugador('Ana');
    await fondearBanco(200, j);
    const res = await ctx.cli.post('/banco/gasto', { usuarioId: j._id, monto: 50, descripcion: 'Préstamo', prestamo: true });
    assert.equal(res.status, 201);
    assert.equal(res.body.transaccion.prestamo, true);
    assert.equal(await deuda(j), 50);
    for (const prestamo of ['si', 1, {}]) {
      const r = await sinCambios(() => ctx.cli.post('/banco/gasto', { usuarioId: j._id, monto: 10, descripcion: 'x', prestamo }));
      assert.equal(r.status, 400, `prestamo ${JSON.stringify(prestamo)} → ${r.status}`);
    }
    await comprobarInvariantes();
  });

  test('T-BAN-07 gasto con saldo insuficiente → 400 sin cambios', async () => {
    const j = await crearJugador('Ana');
    await fondearBanco(50, j);
    const res = await sinCambios(() => ctx.cli.post('/banco/gasto', { usuarioId: j._id, monto: 80, descripcion: 'x' }));
    assert.equal(res.status, 400);
  });

  test('T-BAN-08 veinte gastos concurrentes que superan el saldo → el banco nunca queda negativo (×3)', async () => {
    for (let ronda = 0; ronda < 3; ronda += 1) {
      await Banco.deleteMany({});
      await Transaccion.deleteMany({});
      await Usuario.deleteMany({});
      const j = await crearJugador(`Ana${ronda}`);
      await fondearBanco(100, j);
      const respuestas = await Promise.all(
        Array.from({ length: 20 }, () => ctx.cli.post('/banco/gasto', { usuarioId: j._id, monto: 30, descripcion: 'x' }))
      );
      const ok = respuestas.filter((r) => r.status === 201).length;
      assert.equal(ok, 3, `ronda ${ronda}: ${respuestas.map((r) => r.status)}`);
      assert.equal(await totalBanco(), 10);
      assert.equal(await deuda(j), 90);
      await comprobarInvariantes();
    }
  });

  test('T-BAN-09 gasto con usuarioId inexistente/eliminado/inválido → no descuenta banco ni deja transacción', async () => {
    const j = await crearJugador('Ana');
    await fondearBanco(100, j);
    const eliminado = await crearJugador('Borrado', {}, { activo: false });
    for (const usuarioId of ['0123456789abcdef01234567', eliminado._id, 'abc']) {
      const res = await sinCambios(() => ctx.cli.post('/banco/gasto', { usuarioId, monto: 10, descripcion: 'x' }));
      assert.ok([400, 404].includes(res.status), `${usuarioId} → ${res.status}`);
    }
  });

  test('T-BAN-10 gasto con monto string, NaN, negativo o sin descripción → 400 antes de escribir', async () => {
    const j = await crearJugador('Ana');
    await fondearBanco(100, j);
    for (const body of [
      { monto: 'abc', descripcion: 'x' },
      { monto: '10abc', descripcion: 'x' },
      { monto: -10, descripcion: 'x' },
      { monto: 0, descripcion: 'x' },
      { monto: 10, descripcion: '   ' },
      { monto: 10, descripcion: 42 },
    ]) {
      const res = await sinCambios(() => ctx.cli.post('/banco/gasto', { usuarioId: j._id, ...body }));
      assert.equal(res.status, 400, `${JSON.stringify(body)} → ${res.status}`);
    }
  });

  test('fallo inyectado al subir la deuda tras descontar el banco → 500 y rollback', async () => {
    const j = await crearJugador('Ana');
    await fondearBanco(100, j);
    restaurar = parchear(Usuario, 'updateOne', () => () => Promise.reject(new Error('fallo inyectado')));
    const res = await sinCambios(() => ctx.cli.post('/banco/gasto', { usuarioId: j._id, monto: 10, descripcion: 'x' }));
    assert.equal(res.status, 500);
  });

  test('T-BAN-14 gasto sin token → 401', async () => {
    const j = await crearJugador('Ana');
    await fondearBanco(100, j);
    const res = await sinCambios(() =>
      api('POST', '/banco/gasto', { body: { usuarioId: j._id, monto: 10, descripcion: 'x' } })
    );
    assert.equal(res.status, 401);
  });
});

describe('Banco — lecturas y reparto', () => {
  test('T-BAN-11 GET /banco concurrente sin documento crea un solo banco', async () => {
    const respuestas = await Promise.all(Array.from({ length: 15 }, () => api('GET', '/banco')));
    for (const r of respuestas) assert.equal(r.status, 200);
    assert.equal(await Banco.countDocuments(), 1);
  });

  test('T-BAN-12 reparto del gasto en el cliente: Σ partes = monto, sin pérdida por redondeo', (t) => {
    let dinero;
    try {
      dinero = require('../../mobile/utils/dinero.ts');
    } catch (err) {
      t.skip(`no se pudo cargar dinero.ts: ${err.message}`);
      return;
    }
    for (const [total, n] of [[100, 3], [10, 3], [0.1, 3], [99.99, 2], [50, 1], [7, 6]]) {
      const partes = dinero.dividirMonto(total, n);
      assert.equal(partes.length, n);
      const suma = Math.round(partes.reduce((s, p) => s + p, 0) * 100) / 100;
      assert.equal(suma, total, `${total}/${n} → ${partes}`);
      for (const p of partes) assert.equal(Math.round(p * 100) / 100, p);
    }
  });

  test('T-BAN-13 historial y total reconcilian tras una secuencia mixta', async () => {
    const [a, b] = await crearJugadores(2);
    await ctx.cli.post('/banco/pago', { usuarioId: a._id, monto: 100 });
    await ctx.cli.post('/banco/pago', { usuarioId: b._id, monto: 50.25 });
    await ctx.cli.post('/banco/gasto', { usuarioId: a._id, monto: 33.33, descripcion: 'x' });
    await ctx.cli.post('/banco/gasto', { usuarioId: b._id, monto: 33.34, descripcion: 'x' });
    await ctx.cli.post('/banco/pago', { usuarioId: a._id, monto: 20, pagoDeuda: true });
    assert.equal(await totalBanco(), 103.58);
    const historial = await api('GET', '/banco/historial');
    assert.equal(historial.body.length, 5);
    await comprobarInvariantes();
  });
});
