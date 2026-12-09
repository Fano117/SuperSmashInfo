const { describe, test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { preparar, parchear, api } = require('./helpers/contexto');
const { crearJugador, crearJugadores, crearApuestaPendiente } = require('./helpers/seed');
const { comprobarInvariantes, sinCambios } = require('./helpers/invariants');
const { Usuario, RegistroSemanal, Apuesta } = require('../src/models');

const ctx = preparar();
let restaurar = null;
afterEach(() => {
  if (restaurar) {
    restaurar();
    restaurar = null;
  }
});

const crear = (participantes, tipoPunto = 'dojos', cantidad = 1) =>
  ctx.cli.post('/apuestas', { participantes: participantes.map((p) => p._id), tipoPunto, cantidad });
const resolver = (apuestaId, ganador) =>
  ctx.cli.post(`/apuestas/${apuestaId}/resolver`, { ganadorId: ganador._id });
const valor = async (jugador, campo) => (await Usuario.findById(jugador._id).lean())[campo];
const estado = async (id) => (await Apuesta.findById(id).lean()).estado;

describe('Apuestas — creación', () => {
  test('T-APU-03 sin saldo suficiente → 400 con nombres; no crea la apuesta', async () => {
    const a = await crearJugador('Ana', { dojos: 2 });
    const b = await crearJugador('Beto', { dojos: 0.5 });
    const res = await sinCambios(() => crear([a, b], 'dojos', 1));
    assert.equal(res.status, 400);
    assert.match(res.body.message, /Beto/);
  });

  test('T-APU-06 participantes repetidos, < 2, ObjectId inválido o tipo inválido → 400', async () => {
    const [a, b] = await crearJugadores(2, { dojos: 5 });
    const casos = [
      { participantes: [a._id, a._id], tipoPunto: 'dojos', cantidad: 1 },
      { participantes: [a._id], tipoPunto: 'dojos', cantidad: 1 },
      { participantes: [a._id, 'abc'], tipoPunto: 'dojos', cantidad: 1 },
      { participantes: [a._id, 123], tipoPunto: 'dojos', cantidad: 1 },
      { participantes: [a._id, '0123456789abcdef01234567'], tipoPunto: 'dojos', cantidad: 1 },
      { participantes: [a._id, b._id], tipoPunto: 'monedas', cantidad: 1 },
      { participantes: 'x', tipoPunto: 'dojos', cantidad: 1 },
    ];
    for (const body of casos) {
      const res = await sinCambios(() => ctx.cli.post('/apuestas', body));
      assert.equal(res.status, 400, `${JSON.stringify(body)} → ${res.status}`);
    }
  });

  test('T-APU-08 cantidad 0, negativa, NaN, 0.001, string no numérica, objeto → 400', async () => {
    const [a, b] = await crearJugadores(2, { dojos: 5 });
    for (const cantidad of [0, -1, 'abc', 0.001, null, {}, '', 1e9]) {
      const res = await sinCambios(() =>
        ctx.cli.post('/apuestas', { participantes: [a._id, b._id], tipoPunto: 'dojos', cantidad })
      );
      assert.equal(res.status, 400, `cantidad ${JSON.stringify(cantidad)} → ${res.status}`);
    }
    // "0.5" en texto se acepta y se redondea a 2 decimales
    const ok = await ctx.cli.post('/apuestas', { participantes: [a._id, b._id], tipoPunto: 'dojos', cantidad: '0.505' });
    assert.equal(ok.status, 201);
    assert.equal(ok.body.cantidad, 0.51);
  });

  test('jugador eliminado no puede apostar → 400', async () => {
    const a = await crearJugador('Ana', { dojos: 5 });
    const b = await crearJugador('Borrado', { dojos: 5 }, { activo: false });
    const res = await sinCambios(() => crear([a, b]));
    assert.equal(res.status, 400);
  });
});

describe('Apuestas — resolución', () => {
  test('T-APU-01 fórmula con 2–5 jugadores; Σdeltas = 0', async () => {
    for (const n of [2, 3, 4, 5]) {
      const jugadores = [];
      for (let i = 0; i < n; i += 1) jugadores.push(await crearJugador(`N${n}J${i}`, { dojos: 3 }));
      const apuesta = await crear(jugadores, 'dojos', 0.5);
      assert.equal(apuesta.status, 201);
      const res = await resolver(apuesta.body._id, jugadores[0]);
      assert.equal(res.status, 200);
      assert.equal(await valor(jugadores[0], 'dojos'), 3 + 0.5 * (n - 1));
      for (const j of jugadores.slice(1)) assert.equal(await valor(j, 'dojos'), 2.5);
      assert.equal(res.body.cambios.reduce((s, c) => s + c.delta, 0), 0);
    }
    await comprobarInvariantes();
  });

  test('T-APU-02 rol: con dojos el elegido gana; con el resto de puntos el elegido pierde', async () => {
    for (const tipo of ['dojos', 'pendejos', 'mimidos', 'castitontos', 'chescos']) {
      const [a, b, c] = [
        await crearJugador(`${tipo}A`, { [tipo]: 2 }),
        await crearJugador(`${tipo}B`, { [tipo]: 2 }),
        await crearJugador(`${tipo}C`, { [tipo]: 2 }),
      ];
      const apuesta = await crear([a, b, c], tipo, 1);
      const res = await resolver(apuesta.body._id, a);
      assert.equal(res.status, 200);
      const rolElegido = res.body.cambios.find((x) => String(x.usuario._id ?? x.usuario) === String(a._id)).rol;
      assert.equal(rolElegido, tipo === 'dojos' ? 'ganador' : 'perdedor', tipo);
      assert.equal(await valor(a, tipo), 4);
      assert.equal(await valor(b, tipo), 1);
    }
    await comprobarInvariantes();
  });

  test('T-APU-04 saldo gastado entre creación y resolución → 400, sigue pendiente, sin débitos parciales', async () => {
    const [a, b, c] = await crearJugadores(3, { dojos: 1 });
    const apuesta = await crear([a, b, c], 'dojos', 1);
    // c pierde su dojo en otra apuesta antes de que se resuelva la primera
    const otra = await crear([c, a], 'dojos', 1);
    await resolver(otra.body._id, a);
    const antesB = await valor(b, 'dojos');
    const res = await resolver(apuesta.body._id, a);
    assert.equal(res.status, 400);
    assert.equal(await estado(apuesta.body._id), 'pendiente');
    assert.equal(await valor(b, 'dojos'), antesB);
    await comprobarInvariantes();
  });

  test('T-APU-05 diez resoluciones concurrentes → una 200, nueve 409 (×3)', async () => {
    for (let ronda = 0; ronda < 3; ronda += 1) {
      const jugadores = [];
      for (let i = 0; i < 3; i += 1) jugadores.push(await crearJugador(`C${ronda}J${i}`, { pendejos: 2 }));
      const apuesta = await crear(jugadores, 'pendejos', 1);
      const respuestas = await Promise.all(
        Array.from({ length: 10 }, (_, i) => resolver(apuesta.body._id, jugadores[i % 3]))
      );
      const codigos = respuestas.map((r) => r.status);
      assert.equal(codigos.filter((c) => c === 200).length, 1, String(codigos));
      assert.equal(codigos.filter((c) => c === 409).length, 9, String(codigos));
    }
    await comprobarInvariantes();
  });

  test('resolver y cancelar a la vez → solo una operación gana', async () => {
    const [a, b] = await crearJugadores(2, { dojos: 2 });
    const apuesta = await crear([a, b], 'dojos', 1);
    const [r1, r2] = await Promise.all([resolver(apuesta.body._id, a), ctx.cli.del(`/apuestas/${apuesta.body._id}`)]);
    assert.equal([r1.status, r2.status].filter((s) => s === 200).length, 1);
    await comprobarInvariantes();
  });

  test('T-APU-07 elegido no participante → 400; sigue pendiente', async () => {
    const [a, b, c] = await crearJugadores(3, { dojos: 2 });
    const apuesta = await crear([a, b], 'dojos', 1);
    const res = await sinCambios(() => resolver(apuesta.body._id, c));
    assert.equal(res.status, 400);
    assert.equal(await estado(apuesta.body._id), 'pendiente');
  });

  test('T-APU-09 decimales 0.1, 0.2, 0.25, 0.5 suman exacto a 2 decimales', async () => {
    for (const cantidad of [0.1, 0.2, 0.25, 0.5]) {
      const jugadores = [];
      for (let i = 0; i < 4; i += 1) jugadores.push(await crearJugador(`D${cantidad}J${i}`, { dojos: 0.7 }));
      const apuesta = await crear(jugadores, 'dojos', cantidad);
      const res = await resolver(apuesta.body._id, jugadores[0]);
      assert.equal(res.status, 200);
      const ganador = await valor(jugadores[0], 'dojos');
      assert.equal(ganador, Math.round((0.7 + cantidad * 3) * 100) / 100, `ganador ${ganador}`);
      for (const j of jugadores.slice(1)) {
        const v = await valor(j, 'dojos');
        assert.equal(v, Math.round((0.7 - cantidad) * 100) / 100, `perdedor ${v}`);
      }
    }
    await comprobarInvariantes();
  });

  test('T-APU-10a fallo inyectado tras debitar y antes de acreditar → 500, rollback completo', async () => {
    const [a, b, c] = await crearJugadores(3, { dojos: 2 });
    const apuesta = await crear([a, b, c], 'dojos', 1);
    let fallado = false;
    restaurar = parchear(Usuario, 'updateOne', (original) =>
      function parcheado(filtro, update, ...resto) {
        // El abono al elegido es el primer updateOne sobre su _id.
        if (!fallado && String(filtro._id) === String(a._id)) {
          fallado = true;
          return Promise.reject(new Error('fallo inyectado al acreditar'));
        }
        return original.call(this, filtro, update, ...resto);
      }
    );
    const res = await resolver(apuesta.body._id, a);
    restaurar();
    restaurar = null;
    assert.equal(res.status, 500);
    assert.equal(await estado(apuesta.body._id), 'pendiente');
    for (const j of [a, b, c]) assert.equal(await valor(j, 'dojos'), 2);
    await comprobarInvariantes();
  });

  test('T-APU-10b fallo inyectado al escribir el historial → 500, puntos devueltos y apuesta pendiente', async () => {
    const [a, b] = await crearJugadores(2, { dojos: 2 });
    const apuesta = await crear([a, b], 'dojos', 1);
    restaurar = parchear(RegistroSemanal, 'insertMany', () => () =>
      Promise.reject(new Error('fallo inyectado en historial'))
    );
    const res = await resolver(apuesta.body._id, a);
    restaurar();
    restaurar = null;
    assert.equal(res.status, 500);
    assert.equal(await estado(apuesta.body._id), 'pendiente');
    assert.equal(await valor(a, 'dojos'), 2);
    assert.equal(await valor(b, 'dojos'), 2);
    await comprobarInvariantes();
    // Y se puede resolver después sin duplicar nada
    assert.equal((await resolver(apuesta.body._id, a)).status, 200);
    await comprobarInvariantes();
  });

  test('T-APU-11 cancelar pendiente 200 / cancelar resuelta 409 / resolver cancelada 409', async () => {
    const [a, b] = await crearJugadores(2, { dojos: 3 });
    const p1 = await crear([a, b]);
    assert.equal((await ctx.cli.del(`/apuestas/${p1.body._id}`)).status, 200);
    assert.equal((await resolver(p1.body._id, a)).status, 409);
    const p2 = await crear([a, b]);
    assert.equal((await resolver(p2.body._id, a)).status, 200);
    assert.equal((await ctx.cli.del(`/apuestas/${p2.body._id}`)).status, 409);
    assert.equal((await ctx.cli.del('/apuestas/0123456789abcdef01234567')).status, 404);
    await comprobarInvariantes();
  });

  test('T-APU-12 dos apuestas pendientes compiten por el mismo saldo → la segunda falla limpia', async () => {
    const [a, b] = await crearJugadores(2, { mimidos: 1 });
    const p1 = await crear([a, b], 'mimidos', 1);
    const p2 = await crear([a, b], 'mimidos', 1);
    // a elegido en p1 (pierde): b paga 1 → b queda en 0; en p2, a elegido de nuevo: b ya no tiene saldo.
    assert.equal((await resolver(p1.body._id, a)).status, 200);
    const r2 = await resolver(p2.body._id, a);
    assert.equal(r2.status, 400);
    assert.equal(await estado(p2.body._id), 'pendiente');
    await comprobarInvariantes();
  });

  test('T-APU-13 resolver en una semana posterior registra los movimientos en la semana de creación', async () => {
    const [a, b] = await crearJugadores(2, { dojos: 2 });
    const apuesta = await crearApuestaPendiente([a, b], 'dojos', 1); // semana 2020-S1
    assert.equal((await resolver(apuesta._id, a)).status, 200);
    const movs = await RegistroSemanal.find({ apuesta: apuesta._id }).lean();
    assert.deepEqual([...new Set(movs.map((m) => m.semana))], ['2020-S1']);
  });

  test('T-APU-14/15 reintento tras 409 no duplica; historial: uno por participante con origen, rol y detalle', async () => {
    const [a, b, c] = await crearJugadores(3, { castitontos: 2 });
    const apuesta = await crear([a, b, c], 'castitontos', 0.5);
    assert.equal((await resolver(apuesta.body._id, b)).status, 200);
    assert.equal((await resolver(apuesta.body._id, b)).status, 409);
    assert.equal((await resolver(apuesta.body._id, c)).status, 409);
    const movs = await RegistroSemanal.find({ apuesta: apuesta.body._id }).lean();
    assert.equal(movs.length, 3);
    for (const m of movs) {
      assert.equal(m.origen, 'apuesta');
      assert.ok(['ganador', 'perdedor'].includes(m.rol));
      assert.ok(m.detalle.length > 0);
    }
    assert.equal(movs.reduce((s, m) => s + m.castitontos, 0), 0);
    await comprobarInvariantes();
  });

  test('T-APU-16 crear/resolver/cancelar sin token → 401 sin escribir', async () => {
    const [a, b] = await crearJugadores(2, { dojos: 2 });
    const apuesta = await crearApuestaPendiente([a, b]);
    const casos = [
      ['POST', '/apuestas', { participantes: [a._id, b._id], tipoPunto: 'dojos', cantidad: 1 }],
      ['POST', `/apuestas/${apuesta._id}/resolver`, { ganadorId: a._id }],
      ['DELETE', `/apuestas/${apuesta._id}`, undefined],
    ];
    for (const [metodo, ruta, body] of casos) {
      const res = await sinCambios(() => api(metodo, ruta, { body }));
      assert.equal(res.status, 401, `${metodo} ${ruta}`);
    }
  });
});
