const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const { preparar, api } = require('./helpers/contexto');
const { getBaseUrl } = require('./helpers/auth');
const { crearJugador, crearJugadores, asignarDeuda, crearApuestaPendiente } = require('./helpers/seed');
const { comprobarInvariantes, sinCambios } = require('./helpers/invariants');
const { Usuario } = require('../src/models');
const authService = require('../src/services/authService');

const ctx = preparar();
const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64'
);

const subirFoto = async (id, { buffer = PNG_1X1, nombre = 'foto.png', tipo = 'image/png', token = ctx.token } = {}) => {
  const form = new FormData();
  form.append('foto', new Blob([buffer], { type: tipo }), nombre);
  const res = await fetch(`${getBaseUrl()}/api/usuarios/${id}/foto`, {
    method: 'POST',
    body: form,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  return { status: res.status, body: await res.json().catch(() => null) };
};

describe('Usuarios', () => {
  test('T-USU-01 nombre duplicado activo → 400', async () => {
    await crearJugador('Ana');
    const res = await sinCambios(() => ctx.cli.post('/usuarios', { nombre: ' Ana ' }));
    assert.equal(res.status, 400);
  });

  test('T-USU-02 nombre de jugador eliminado → se reactiva con puntos y deuda a cero', async () => {
    const j = await crearJugador('Ana', {}, { activo: false });
    await Usuario.updateOne({ _id: j._id }, { $set: { deuda: 0 } });
    const res = await ctx.cli.post('/usuarios', { nombre: 'Ana', avatar: 'link' });
    assert.equal(res.status, 201);
    assert.equal(String(res.body._id), String(j._id));
    assert.equal(res.body.activo, true);
    assert.equal(res.body.avatar, 'link');
  });

  test('T-USU-03 POST /usuarios ignora puntos, deuda y activo del body', async () => {
    const res = await ctx.cli.post('/usuarios', {
      nombre: 'Tramposo', dojos: 999, deuda: -50, chescos: 3, activo: false, fotoUrl: 'http://x',
    });
    assert.equal(res.status, 201);
    const u = await Usuario.findById(res.body._id).lean();
    assert.deepEqual(
      [u.dojos, u.pendejos, u.mimidos, u.castitontos, u.chescos, u.deuda, u.activo, u.fotoUrl],
      [0, 0, 0, 0, 0, 0, true, null]
    );
    await comprobarInvariantes();
  });

  test('T-USU-04 PUT /usuarios/:id no cambia puntos ni deuda', async () => {
    const j = await crearJugador('Ana', { dojos: 2 });
    const res = await ctx.cli.put(`/usuarios/${j._id}`, { nombre: 'Ana2', dojos: 100, deuda: 9 });
    assert.equal(res.status, 200);
    const u = await Usuario.findById(j._id).lean();
    assert.equal(u.nombre, 'Ana2');
    assert.equal(u.dojos, 2);
    assert.equal(u.deuda, 0);
    // Solo campos de puntos → 400
    assert.equal((await sinCambios(() => ctx.cli.put(`/usuarios/${j._id}`, { dojos: 5 }))).status, 400);
    await comprobarInvariantes();
  });

  test('T-USU-05 PUT /puntos: delta válido $inc exacto / no numérico 400 / vacío 400 / negativo que deja saldo < 0 → 409', async () => {
    const j = await crearJugador('Ana', { dojos: 1 });
    const ok = await ctx.cli.put(`/usuarios/${j._id}/puntos`, { dojos: 0.5, pendejos: 1 });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.dojos, 1.5);
    assert.equal((await sinCambios(() => ctx.cli.put(`/usuarios/${j._id}/puntos`, { dojos: 'x' }))).status, 400);
    assert.equal((await sinCambios(() => ctx.cli.put(`/usuarios/${j._id}/puntos`, {}))).status, 400);
    assert.equal((await sinCambios(() => ctx.cli.put(`/usuarios/${j._id}/puntos`, { dojos: -5 }))).status, 409);
    const eliminado = await crearJugador('Borrado', {}, { activo: false });
    assert.equal((await sinCambios(() => ctx.cli.put(`/usuarios/${eliminado._id}/puntos`, { dojos: 1 }))).status, 404);
  });

  test('T-USU-06 eliminar con deuda o con apuesta pendiente → 409 con motivo', async () => {
    const [a, b] = await crearJugadores(2, { dojos: 1 });
    await asignarDeuda(a, 10);
    let res = await sinCambios(() => ctx.cli.del(`/usuarios/${a._id}`));
    assert.equal(res.status, 409);
    assert.match(res.body.message, /deuda/i);
    await crearApuestaPendiente([b, a]);
    res = await sinCambios(() => ctx.cli.del(`/usuarios/${b._id}`));
    assert.equal(res.status, 409);
    assert.match(res.body.message, /apuesta/i);
  });

  test('T-USU-07 eliminar sin deuda ni apuestas → soft delete; desaparece de listas y conserva historial', async () => {
    const j = await crearJugador('Ana', { dojos: 1 });
    assert.equal((await ctx.cli.del(`/usuarios/${j._id}`)).status, 200);
    assert.equal((await Usuario.findById(j._id).lean()).activo, false);
    for (const ruta of ['/usuarios', '/tabla-global', '/banco/usuarios']) {
      const lista = await api('GET', ruta);
      assert.ok(!lista.body.some((u) => String(u._id) === String(j._id)), ruta);
    }
    const historial = await api('GET', '/conteo-semanal/historial');
    assert.equal(historial.body[0].registros[0].usuario.nombre, 'Ana');
    assert.equal((await ctx.cli.del(`/usuarios/${j._id}`)).status, 409);
  });

  test('T-USU-08 conteo y apuesta con jugador eliminado → 400 sin escribir', async () => {
    const a = await crearJugador('Ana', { dojos: 2 });
    const b = await crearJugador('Borrado', { dojos: 2 }, { activo: false });
    assert.equal((await sinCambios(() => ctx.cli.post('/conteo-semanal', { usuarioId: b._id, semana: '2026-S5', dojos: 1 }))).status, 400);
    assert.equal((await sinCambios(() => ctx.cli.post('/apuestas', { participantes: [a._id, b._id], tipoPunto: 'dojos', cantidad: 1 }))).status, 400);
  });

  test('T-USU-09 todas las mutaciones sin token, con token manipulado o caducado → 401; GET público', async () => {
    const j = await crearJugador('Ana', { dojos: 1 });
    const caducado = (() => {
      const original = Date.now;
      Date.now = () => original() - authService.TOKEN_TTL_MS - 1000;
      try {
        return authService.createToken().token;
      } finally {
        Date.now = original;
      }
    })();
    const id = j._id;
    const mutaciones = [
      ['POST', '/usuarios', { nombre: 'X' }],
      ['PUT', `/usuarios/${id}`, { nombre: 'X' }],
      ['PUT', `/usuarios/${id}/puntos`, { dojos: 1 }],
      ['DELETE', `/usuarios/${id}`],
      ['DELETE', `/usuarios/${id}/foto`],
      ['POST', '/conteo-semanal', { usuarioId: id, semana: '2026-S5', dojos: 1 }],
      ['POST', '/conteo-semanal/batch', { semana: '2026-S5', registros: [{ usuarioId: id, dojos: 1 }] }],
      ['PUT', `/conteo-semanal/${id}`, { dojos: 1 }],
      ['POST', '/banco/pago', { usuarioId: id, monto: 1 }],
      ['POST', '/banco/gasto', { usuarioId: id, monto: 1, descripcion: 'x' }],
      ['POST', '/apuestas', { participantes: [id, id], tipoPunto: 'dojos', cantidad: 1 }],
      ['POST', `/apuestas/${id}/resolver`, { ganadorId: id }],
      ['DELETE', `/apuestas/${id}`],
      ['POST', '/highscores', { juego: 'snake', usuarioId: id, puntuacion: 1 }],
      ['POST', '/dojo-rifa', { resultados: [{ cosa: 'a', jugador: 'b' }] }],
      ['DELETE', `/dojo-rifa/${id}`],
    ];
    for (const token of [null, 'abc.def', `${ctx.token.slice(0, -2)}xx`, caducado]) {
      for (const [metodo, ruta, body] of mutaciones) {
        const res = await sinCambios(() => api(metodo, ruta, { body, token }));
        assert.equal(res.status, 401, `${metodo} ${ruta} token=${token && token.slice(0, 8)} → ${res.status}`);
      }
    }
    assert.equal((await subirFoto(id, { token: null })).status, 401);
    for (const ruta of ['/usuarios', `/usuarios/${id}`, '/tabla-global', '/tabla-global/resumen', '/banco', '/apuestas', '/highscores', '/conteo-semanal/historial']) {
      assert.equal((await api('GET', ruta)).status, 200, ruta);
    }
  });

  test('T-USU-11 foto: tipo inválido 400, > 5 MB 413, reemplazo, lectura y borrado', async () => {
    const j = await crearJugador('Ana');
    assert.equal((await subirFoto(j._id, { nombre: 'x.svg', tipo: 'image/svg+xml' })).status, 400);
    assert.equal((await subirFoto(j._id, { nombre: 'x.txt', tipo: 'text/plain' })).status, 400);
    assert.equal((await subirFoto(j._id, { buffer: Buffer.alloc(5 * 1024 * 1024 + 1) })).status, 413);
    const ok = await subirFoto(j._id);
    assert.equal(ok.status, 200);
    const foto = await fetch(`${getBaseUrl()}${ok.body.fotoUrl}`);
    assert.equal(foto.status, 200);
    assert.equal(foto.headers.get('content-type'), 'image/png');
    const segunda = await subirFoto(j._id);
    assert.notEqual(segunda.body.fotoUrl, undefined);
    assert.equal((await ctx.cli.del(`/usuarios/${j._id}/foto`)).status, 200);
    assert.equal((await fetch(`${getBaseUrl()}/api/usuarios/${j._id}/foto`)).status, 404);
  });

  test('T-USU-12 avatar fuera del catálogo → 400 en crear y editar', async () => {
    assert.equal((await sinCambios(() => ctx.cli.post('/usuarios', { nombre: 'Ana', avatar: 'sonic' }))).status, 400);
    const j = await crearJugador('Beto');
    assert.equal((await sinCambios(() => ctx.cli.put(`/usuarios/${j._id}`, { avatar: 'sonic' }))).status, 400);
  });

  test('T-USU-10 seis intentos fallidos de login → 429 con espera (al final: bloquea la IP de pruebas)', async () => {
    const codigos = [];
    for (let i = 0; i < 6; i += 1) {
      codigos.push((await api('POST', '/auth/login', { body: { password: `mala-${i}` } })).status);
    }
    assert.deepEqual(codigos, [401, 401, 401, 401, 401, 429]);
    const bloqueado = await api('POST', '/auth/login', { body: { password: process.env.APP_PASSWORD } });
    assert.equal(bloqueado.status, 429);
    assert.match(bloqueado.body.message, /min/);
  });
});
