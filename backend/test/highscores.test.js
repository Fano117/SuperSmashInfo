const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const { preparar, api } = require('./helpers/contexto');
const { crearJugador, crearJugadores } = require('./helpers/seed');
const { comprobarInvariantes, sinCambios } = require('./helpers/invariants');
const { Highscore } = require('../src/models');

const ctx = preparar();
const guardar = (juego, jugador, puntuacion) =>
  ctx.cli.post('/highscores', { juego, usuarioId: jugador._id ?? jugador, puntuacion });

describe('Highscores', () => {
  test('T-HSC-01 solo sube: mayor actualiza, menor o igual no', async () => {
    const j = await crearJugador('Ana');
    assert.equal((await guardar('snake', j, 10)).status, 200);
    assert.equal((await guardar('snake', j, 5)).body.puntuacion, 10);
    assert.equal((await guardar('snake', j, 10)).body.puntuacion, 10);
    assert.equal((await guardar('snake', j, 15)).body.puntuacion, 15);
    assert.equal(await Highscore.countDocuments(), 1);
    await comprobarInvariantes();
  });

  test('T-HSC-02 veinte POST concurrentes del primer récord → un registro, sin 500, queda el máximo (×3)', async () => {
    for (let ronda = 0; ronda < 3; ronda += 1) {
      const j = await crearJugador(`Ana${ronda}`);
      const respuestas = await Promise.all(Array.from({ length: 20 }, (_, i) => guardar('tetris', j, i * 10)));
      for (const r of respuestas) assert.equal(r.status, 200, JSON.stringify(r.body));
      const docs = await Highscore.find({ juego: 'tetris', usuario: j._id }).lean();
      assert.equal(docs.length, 1);
      assert.equal(docs[0].puntuacion, 190);
    }
    await comprobarInvariantes();
  });

  test('T-HSC-03 juego inválido → 400 en POST, GET /:juego, /:juego/global y /:juego/usuario/:id', async () => {
    const j = await crearJugador('Ana');
    assert.equal((await sinCambios(() => guardar('doom', j, 10))).status, 400);
    assert.equal((await api('GET', '/highscores/doom')).status, 400);
    assert.equal((await api('GET', '/highscores/doom/global')).status, 400);
    assert.equal((await api('GET', `/highscores/doom/usuario/${j._id}`)).status, 400);
  });

  test('T-HSC-04 usuario inválido → 400; inexistente o eliminado → 404 (no 500)', async () => {
    const eliminado = await crearJugador('Borrado', {}, { activo: false });
    assert.equal((await sinCambios(() => guardar('snake', 'abc', 10))).status, 400);
    assert.equal((await sinCambios(() => guardar('snake', '0123456789abcdef01234567', 10))).status, 404);
    assert.equal((await sinCambios(() => guardar('snake', eliminado, 10))).status, 404);
    assert.equal((await api('GET', '/highscores/snake/usuario/abc')).status, 400);
  });

  test('T-HSC-05 puntuación negativa, NaN, string, decimal, ausente → 400 (no 500)', async () => {
    const j = await crearJugador('Ana');
    for (const puntuacion of [-1, 'abc', '10', 1.5, undefined, null, {}, 1e12]) {
      const res = await sinCambios(() => ctx.cli.post('/highscores', { juego: 'snake', usuarioId: j._id, puntuacion }));
      assert.equal(res.status, 400, `${JSON.stringify(puntuacion)} → ${res.status}`);
    }
  });

  test('T-HSC-06 top 10 descendente y resumen por juego', async () => {
    const jugadores = await crearJugadores(12);
    for (const [i, j] of jugadores.entries()) await guardar('pacman', j, (i + 1) * 100);
    const top = await api('GET', '/highscores/pacman');
    assert.equal(top.status, 200);
    assert.equal(top.body.length, 10);
    assert.deepEqual(top.body.map((h) => h.puntuacion), [1200, 1100, 1000, 900, 800, 700, 600, 500, 400, 300]);
    const global = await api('GET', '/highscores/pacman/global');
    assert.equal(global.body.puntuacion, 1200);
    const resumen = await api('GET', '/highscores');
    assert.equal(resumen.body.pacman.puntuacion, 1200);
    assert.equal(resumen.body.snake.puntuacion, 0);
  });

  test('T-HSC-07 POST sin token → 401', async () => {
    const j = await crearJugador('Ana');
    const res = await sinCambios(() =>
      api('POST', '/highscores', { body: { juego: 'snake', usuarioId: j._id, puntuacion: 10 } })
    );
    assert.equal(res.status, 401);
  });
});
