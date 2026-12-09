const { describe, test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { preparar, parchear, api } = require('./helpers/contexto');
const { crearJugador, crearJugadores } = require('./helpers/seed');
const { comprobarInvariantes, sinCambios } = require('./helpers/invariants');
const { Usuario, RegistroSemanal } = require('../src/models');
const semanaService = require('../src/services/semanaService');

const ctx = preparar();
const SEMANA = '2026-S10';
let restaurar = null;

afterEach(async () => {
  if (restaurar) {
    restaurar();
    restaurar = null;
  }
});

const puntosDe = async (id) => Usuario.findById(id).lean();

describe('Conteo semanal — POST /conteo-semanal', () => {
  test('T-CON-01 conteo válido crea registro y aplica $inc exactos', async () => {
    const j = await crearJugador('Ana');
    const res = await ctx.cli.post('/conteo-semanal', {
      usuarioId: j._id, semana: SEMANA, dojos: 1.5, pendejos: 0.25, chescos: 2,
    });
    assert.equal(res.status, 201);
    const u = await puntosDe(j._id);
    assert.deepEqual([u.dojos, u.pendejos, u.mimidos, u.castitontos, u.chescos], [1.5, 0.25, 0, 0, 2]);
    assert.equal(await RegistroSemanal.countDocuments({ usuario: j._id, semana: SEMANA }), 1);
    await comprobarInvariantes();
  });

  test('T-CON-02 segundo conteo con dojos en la misma semana → 409 sin mover puntos', async () => {
    const j = await crearJugador('Ana');
    await ctx.cli.post('/conteo-semanal', { usuarioId: j._id, semana: SEMANA, dojos: 1 });
    const res = await sinCambios(() =>
      ctx.cli.post('/conteo-semanal', { usuarioId: j._id, semana: SEMANA, dojos: 2 })
    );
    assert.equal(res.status, 409);
    await comprobarInvariantes();
  });

  test('T-CON-03 diez POST concurrentes del mismo jugador/semana → uno 201, resto 409 (×3)', async () => {
    for (let ronda = 0; ronda < 3; ronda += 1) {
      const j = await crearJugador(`Concurrente${ronda}`);
      const respuestas = await Promise.all(
        Array.from({ length: 10 }, () =>
          ctx.cli.post('/conteo-semanal', { usuarioId: j._id, semana: SEMANA, dojos: 1 })
        )
      );
      const codigos = respuestas.map((r) => r.status).sort();
      assert.equal(codigos.filter((c) => c === 201).length, 1, `ronda ${ronda}: ${codigos}`);
      assert.equal(codigos.filter((c) => c === 409).length, 9, `ronda ${ronda}: ${codigos}`);
      assert.equal((await puntosDe(j._id)).dojos, 1);
    }
    await comprobarInvariantes();
  });

  test('T-CON-13 semanas fuera de rango o mal formadas → 400; S01 se normaliza a S1', async () => {
    const j = await crearJugador('Ana');
    for (const semana of ['2026-S0', '2026-S54', '2026-S99', '2026-S001', 'abc', 2026, '   ', '2026-W10']) {
      const res = await ctx.cli.post('/conteo-semanal', { usuarioId: j._id, semana, dojos: 1 });
      assert.equal(res.status, 400, `semana ${JSON.stringify(semana)} → ${res.status}`);
    }
    const ok = await ctx.cli.post('/conteo-semanal', { usuarioId: j._id, semana: ' 2026-S01 ', dojos: 1 });
    assert.equal(ok.status, 201);
    assert.equal(ok.body.semana, '2026-S1');
    // El mismo jugador ya no puede colarse con la variante sin cero.
    const dup = await ctx.cli.post('/conteo-semanal', { usuarioId: j._id, semana: '2026-S1', dojos: 1 });
    assert.equal(dup.status, 409);
    await comprobarInvariantes();
  });

  test('T-CON-17 valores no válidos (negativos, strings, enormes, objetos) → 400 sin escribir', async () => {
    const j = await crearJugador('Ana');
    const invalidos = [
      { dojos: -1 }, { pendejos: -0.5 }, { dojos: 'abc' }, { dojos: '1e400' }, { dojos: 1e308 },
      { dojos: 100000 }, { dojos: {} }, { dojos: [] }, { dojos: true },
    ];
    for (const valores of invalidos) {
      const res = await sinCambios(() =>
        ctx.cli.post('/conteo-semanal', { usuarioId: j._id, semana: SEMANA, ...valores })
      );
      assert.equal(res.status, 400, `${JSON.stringify(valores)} → ${res.status}`);
    }
  });

  test('T-CON-17b null, "" y ausentes cuentan como 0; "0.5" se acepta como 0.5', async () => {
    const j = await crearJugador('Ana');
    const res = await ctx.cli.post('/conteo-semanal', {
      usuarioId: j._id, semana: SEMANA, dojos: '0.5', pendejos: null, mimidos: '',
    });
    assert.equal(res.status, 201);
    assert.equal((await puntosDe(j._id)).dojos, 0.5);
    await comprobarInvariantes();
  });

  test('T-CON-18 conteo individual solo con ceros → 400', async () => {
    const j = await crearJugador('Ana');
    const res = await sinCambios(() =>
      ctx.cli.post('/conteo-semanal', { usuarioId: j._id, semana: SEMANA, dojos: 0 })
    );
    assert.equal(res.status, 400);
  });

  test('T-CON-19 jugador inexistente, inválido o eliminado → 400 sin escribir', async () => {
    const eliminado = await crearJugador('Borrado', {}, { activo: false });
    for (const usuarioId of ['123', '0123456789abcdef01234567', eliminado._id, undefined]) {
      const res = await sinCambios(() =>
        ctx.cli.post('/conteo-semanal', { usuarioId, semana: SEMANA, dojos: 1 })
      );
      assert.equal(res.status, 400);
    }
  });

  test('T-CON-20 POST sin token / token manipulado → 401 sin escribir', async () => {
    const j = await crearJugador('Ana');
    const body = { usuarioId: j._id, semana: SEMANA, dojos: 1 };
    for (const token of [null, 'x.y', `${ctx.token}a`]) {
      const res = await sinCambios(() => api('POST', '/conteo-semanal', { body, token }));
      assert.equal(res.status, 401);
    }
  });
});

describe('Conteo semanal — POST /conteo-semanal/batch', () => {
  test('lote válido: solo jugadores incluidos, $inc exacto', async () => {
    const [a, b, c] = await crearJugadores(3);
    const res = await ctx.cli.post('/conteo-semanal/batch', {
      semana: SEMANA,
      registros: [
        { usuarioId: a._id, dojos: 1, pendejos: 0.5 },
        { usuarioId: b._id, mimidos: 1 },
      ],
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.length, 2);
    assert.equal((await puntosDe(a._id)).dojos, 1);
    assert.equal((await puntosDe(b._id)).mimidos, 1);
    assert.equal((await puntosDe(c._id)).dojos, 0);
    await comprobarInvariantes();
  });

  test('T-CON-04 mismo usuarioId dos veces con dojos → 400 y cero escrituras', async () => {
    const [a, b] = await crearJugadores(2);
    const res = await sinCambios(() =>
      ctx.cli.post('/conteo-semanal/batch', {
        semana: SEMANA,
        registros: [
          { usuarioId: a._id, dojos: 1 },
          { usuarioId: b._id, dojos: 1 },
          { usuarioId: String(a._id), dojos: 1 },
        ],
      })
    );
    assert.equal(res.status, 400);
    await comprobarInvariantes();
  });

  test('T-CON-05 mismo usuarioId dos veces sin dojos → 400 (no duplica $inc)', async () => {
    const [a] = await crearJugadores(1);
    const res = await sinCambios(() =>
      ctx.cli.post('/conteo-semanal/batch', {
        semana: SEMANA,
        registros: [
          { usuarioId: a._id, pendejos: 1 },
          { usuarioId: a._id, pendejos: 1 },
        ],
      })
    );
    assert.equal(res.status, 400);
  });

  test('T-CON-06 lotes concurrentes con jugadores solapados → sin doble conteo (×3)', async () => {
    for (let ronda = 0; ronda < 3; ronda += 1) {
      const jugadores = [];
      for (let i = 0; i < 4; i += 1) jugadores.push(await crearJugador(`R${ronda}J${i}`));
      const [a, b, c, d] = jugadores;
      const semana = `2026-S${20 + ronda}`;
      const lotes = [
        [a, b],
        [b, c],
        [c, d],
        [a, d],
        [a, b, c, d],
      ].map((grupo) => ({ semana, registros: grupo.map((j) => ({ usuarioId: j._id, dojos: 1 })) }));
      const respuestas = await Promise.all(
        [...lotes, ...lotes].map((lote) => ctx.cli.post('/conteo-semanal/batch', lote))
      );
      for (const r of respuestas) assert.ok([201, 409].includes(r.status), `código ${r.status}`);
      assert.ok(respuestas.some((r) => r.status === 201), 'ningún lote se guardó');
      // Los lotes son "todo o nada": un jugador puede quedar en 0 si todos los lotes que lo
      // incluyen chocaron con otro jugador (409 sin escrituras). Nunca puede quedar en 2+.
      for (const j of jugadores) {
        const dojos = (await puntosDe(j._id)).dojos;
        assert.ok(dojos === 0 || dojos === 1, `${j.nombre} contado ${dojos} veces`);
      }
    }
    await comprobarInvariantes();
  });

  test('T-CON-07a fallo inyectado al aplicar los puntos del 2º jugador → 500 y sin escrituras parciales', async () => {
    const [a, b, c] = await crearJugadores(3);
    let llamadas = 0;
    restaurar = parchear(Usuario, 'updateOne', (original) =>
      function parcheado(filtro, update, ...resto) {
        if (update && (update.$inc || Array.isArray(update))) {
          llamadas += 1;
          if (llamadas === 2) return Promise.reject(new Error('fallo inyectado'));
        }
        return original.call(this, filtro, update, ...resto);
      }
    );
    const res = await sinCambios(() =>
      ctx.cli.post('/conteo-semanal/batch', {
        semana: SEMANA,
        registros: [a, b, c].map((j) => ({ usuarioId: j._id, dojos: 1, chescos: 1 })),
      })
    );
    assert.equal(res.status, 500);
    restaurar();
    restaurar = null;
    await comprobarInvariantes();
  });

  test('T-CON-07b fallo inyectado al insertar los registros → 500 y sin escrituras', async () => {
    const [a, b] = await crearJugadores(2);
    restaurar = parchear(RegistroSemanal, 'insertMany', () => () =>
      Promise.reject(new Error('fallo inyectado'))
    );
    const res = await sinCambios(() =>
      ctx.cli.post('/conteo-semanal/batch', {
        semana: SEMANA,
        registros: [a, b].map((j) => ({ usuarioId: j._id, dojos: 1 })),
      })
    );
    assert.equal(res.status, 500);
  });

  test('T-CON-18 lote vacío, no array o solo ceros → 400', async () => {
    const [a] = await crearJugadores(1);
    for (const registros of [[], undefined, 'x', [{ usuarioId: a._id, dojos: 0, pendejos: 0 }]]) {
      const res = await sinCambios(() =>
        ctx.cli.post('/conteo-semanal/batch', { semana: SEMANA, registros })
      );
      assert.equal(res.status, 400, `${JSON.stringify(registros)} → ${res.status}`);
    }
  });

  test('T-CON-19 jugador eliminado en el lote → 400 y cero escrituras', async () => {
    const [a] = await crearJugadores(1);
    const eliminado = await crearJugador('Borrado', {}, { activo: false });
    const res = await sinCambios(() =>
      ctx.cli.post('/conteo-semanal/batch', {
        semana: SEMANA,
        registros: [{ usuarioId: a._id, dojos: 1 }, { usuarioId: eliminado._id, dojos: 1 }],
      })
    );
    assert.equal(res.status, 400);
  });

  test('T-CON-20 lote sin token → 401', async () => {
    const [a] = await crearJugadores(1);
    const res = await sinCambios(() =>
      api('POST', '/conteo-semanal/batch', {
        body: { semana: SEMANA, registros: [{ usuarioId: a._id, dojos: 1 }] },
      })
    );
    assert.equal(res.status, 401);
  });
});

describe('Conteo semanal — PUT /conteo-semanal/:id (edición histórica)', () => {
  const crearConteo = async (jugador, valores, semana = SEMANA) => {
    const res = await ctx.cli.post('/conteo-semanal', { usuarioId: jugador._id, semana, ...valores });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    return res.body;
  };

  test('T-CON-12 Δ positivo y negativo ajustan al usuario y dejan una auditoría por edición', async () => {
    const j = await crearJugador('Ana', { dojos: 5, pendejos: 5 });
    const reg = await crearConteo(j, { dojos: 1, pendejos: 2 });

    let res = await ctx.cli.put(`/conteo-semanal/${reg._id}`, { dojos: 3 });
    assert.equal(res.status, 200);
    let u = await puntosDe(j._id);
    assert.equal(u.dojos, 8);
    assert.equal(u.pendejos, 7);

    res = await ctx.cli.put(`/conteo-semanal/${reg._id}`, { dojos: 0.5, pendejos: 0 });
    assert.equal(res.status, 200);
    u = await puntosDe(j._id);
    assert.equal(u.dojos, 5.5);
    assert.equal(u.pendejos, 5);

    const guardado = await RegistroSemanal.findById(reg._id).lean();
    assert.equal(guardado.historialModificaciones.length, 2);
    assert.equal(guardado.historialModificaciones[0].valoresAnteriores.dojos, 1);
    assert.equal(guardado.historialModificaciones[0].valoresNuevos.dojos, 3);
    assert.equal(guardado.historialModificaciones[1].valoresNuevos.pendejos, 0);
    await comprobarInvariantes();
  });

  test('T-CON-08 subir dojos > 0 en un registro cuando ya hay otro conteo con dojos esa semana → 409', async () => {
    const j = await crearJugador('Ana');
    await crearConteo(j, { dojos: 1 });
    const sinDojos = await crearConteo(j, { pendejos: 1 });
    const res = await sinCambios(() => ctx.cli.put(`/conteo-semanal/${sinDojos._id}`, { dojos: 2 }));
    assert.equal(res.status, 409);
    await comprobarInvariantes();
  });

  test('T-CON-09 diez PUT concurrentes sobre el mismo registro → Δ aplicado una vez por edición exitosa (×3)', async () => {
    for (let ronda = 0; ronda < 3; ronda += 1) {
      const j = await crearJugador(`Edit${ronda}`);
      const reg = await crearConteo(j, { dojos: 1 }, `2026-S${30 + ronda}`);
      const respuestas = await Promise.all(
        Array.from({ length: 10 }, (_, i) => ctx.cli.put(`/conteo-semanal/${reg._id}`, { dojos: i + 2 }))
      );
      for (const r of respuestas) assert.ok([200, 409].includes(r.status), `código ${r.status}`);
      const exitosas = respuestas.filter((r) => r.status === 200).length;
      const guardado = await RegistroSemanal.findById(reg._id).lean();
      assert.equal(guardado.historialModificaciones.length, exitosas);
      assert.equal((await puntosDe(j._id)).dojos, guardado.dojos, 'usuario y registro divergen');
    }
    await comprobarInvariantes();
  });

  test('T-CON-10 editar un registro de un jugador eliminado → 400 sin ajustar puntos', async () => {
    const j = await crearJugador('Ana');
    const reg = await crearConteo(j, { dojos: 1 });
    await Usuario.updateOne({ _id: j._id }, { $set: { activo: false } });
    const res = await sinCambios(() => ctx.cli.put(`/conteo-semanal/${reg._id}`, { dojos: 3 }));
    assert.equal(res.status, 400);
  });

  test('T-CON-11 un registro de apuesta no es editable → 400', async () => {
    const j = await crearJugador('Ana');
    const reg = await RegistroSemanal.create({ usuario: j._id, semana: SEMANA, origen: 'apuesta', dojos: 0 });
    const res = await sinCambios(() => ctx.cli.put(`/conteo-semanal/${reg._id}`, { dojos: 1 }));
    assert.equal(res.status, 400);
  });

  test('T-CON-12b una edición que dejaría al jugador en negativo → 409 sin cambios', async () => {
    const [a, b] = await crearJugadores(2);
    const reg = await crearConteo(a, { dojos: 1 });
    await crearConteo(b, { dojos: 1 });
    // a apuesta y pierde su único dojo
    const apuesta = await ctx.cli.post('/apuestas', { participantes: [a._id, b._id], tipoPunto: 'dojos', cantidad: 1 });
    await ctx.cli.post(`/apuestas/${apuesta.body._id}/resolver`, { ganadorId: b._id });
    assert.equal((await puntosDe(a._id)).dojos, 0);
    const res = await sinCambios(() => ctx.cli.put(`/conteo-semanal/${reg._id}`, { dojos: 0 }));
    assert.equal(res.status, 409);
    await comprobarInvariantes();
  });

  test('PUT con id inválido / inexistente / valores inválidos / sin token', async () => {
    const j = await crearJugador('Ana');
    const reg = await crearConteo(j, { dojos: 1 });
    assert.equal((await ctx.cli.put('/conteo-semanal/abc', { dojos: 1 })).status, 400);
    assert.equal((await ctx.cli.put('/conteo-semanal/0123456789abcdef01234567', { dojos: 1 })).status, 404);
    assert.equal((await ctx.cli.put(`/conteo-semanal/${reg._id}`, { dojos: -1 })).status, 400);
    assert.equal((await ctx.cli.put(`/conteo-semanal/${reg._id}`, { dojos: 'x' })).status, 400);
    const sinToken = await sinCambios(() => api('PUT', `/conteo-semanal/${reg._id}`, { body: { dojos: 9 } }));
    assert.equal(sinToken.status, 401);
  });
});

describe('Semanas (semanaService) y listados', () => {
  const { etiquetaSemana, ultimasDosSemanas } = semanaService;
  const local = (a, m, d, h = 12) => new Date(a, m - 1, d, h);

  test('T-CON-14 fronteras de año, bisiesto y DST', () => {
    // 2026: 1 ene es jueves; primer lunes = 5 ene.
    assert.equal(etiquetaSemana(local(2026, 1, 1)), '2025-S52');
    assert.equal(etiquetaSemana(local(2026, 1, 4)), '2025-S52');
    assert.equal(etiquetaSemana(local(2026, 1, 5)), '2026-S1');
    assert.equal(etiquetaSemana(local(2026, 12, 31)), '2026-S52');
    // 2024: 1 ene es lunes → semana 1; 30 dic 2024 (lunes) → S53, y 1–5 ene 2025 siguen en 2024-S53.
    assert.equal(etiquetaSemana(local(2024, 1, 1)), '2024-S1');
    assert.equal(etiquetaSemana(local(2024, 12, 30)), '2024-S53');
    assert.equal(etiquetaSemana(local(2025, 1, 5)), '2024-S53');
    assert.equal(etiquetaSemana(local(2025, 1, 6)), '2025-S1');
    // Bisiesto: 29 feb 2028 (martes) y el domingo siguiente comparten semana.
    assert.equal(etiquetaSemana(local(2028, 2, 29)), etiquetaSemana(local(2028, 3, 5)));
    // DST (EE. UU. 8 mar 2026): lunes 9 mar 00:30 y domingo 15 mar 23:30 en la misma semana.
    assert.equal(etiquetaSemana(local(2026, 3, 9, 0)), etiquetaSemana(local(2026, 3, 15, 23)));
    assert.notEqual(etiquetaSemana(local(2026, 3, 8, 23)), etiquetaSemana(local(2026, 3, 9, 0)));
  });

  test('T-CON-14b servidor y cliente (mobile/utils/semana.ts) coinciden día a día 2020–2032', (t) => {
    let cliente;
    try {
      cliente = require('../../mobile/utils/semana.ts');
    } catch (err) {
      // Node < 22.6 no ejecuta TypeScript; se documenta como no verificado.
      t.skip(`no se pudo cargar semana.ts: ${err.message}`);
      return;
    }
    for (let t = new Date(2020, 0, 1, 12); t < new Date(2033, 0, 1); t = new Date(t.getTime() + 86400000)) {
      assert.equal(cliente.etiquetaSemana(t), etiquetaSemana(t), t.toISOString());
    }
  });

  test('T-CON-15 zona horaria: la semana del servidor se calcula en la zona del Dojo', () => {
    // Domingo 6 dic 2026 22:30 en Ciudad de México = lunes 7 dic 04:30 UTC.
    const instante = new Date('2026-12-07T04:30:00Z');
    assert.equal(semanaService.etiquetaSemanaDojo(instante), etiquetaSemana(new Date(2026, 11, 6, 12)));
    // Lunes 7 dic 00:30 en CDMX = 06:30 UTC → ya es la semana siguiente.
    assert.equal(semanaService.etiquetaSemanaDojo(new Date('2026-12-07T06:30:00Z')), etiquetaSemana(new Date(2026, 11, 7, 12)));
  });

  test('T-CON-16 ultimas-dos-semanas en cambio de año', () => {
    assert.deepEqual(ultimasDosSemanas(local(2026, 1, 6)), ['2025-S52', '2026-S1']);
    assert.deepEqual(ultimasDosSemanas(local(2026, 1, 2)), ['2025-S51', '2025-S52']);
  });

  test('T-CON-16b GET ultimas-dos-semanas solo devuelve esas semanas', async () => {
    const j = await crearJugador('Ana');
    const [anterior, actual] = semanaService.ultimasDosSemanas(new Date());
    await RegistroSemanal.create([
      { usuario: j._id, semana: actual, pendejos: 0 },
      { usuario: j._id, semana: anterior, pendejos: 0 },
      { usuario: j._id, semana: '2019-S1', pendejos: 0 },
    ]);
    const res = await api('GET', '/conteo-semanal/ultimas-dos-semanas');
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.map((r) => r.semana).sort(), [actual, anterior].sort());
  });
});
