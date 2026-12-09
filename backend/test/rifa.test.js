const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const { preparar, api } = require('./helpers/contexto');
const { sinCambios } = require('./helpers/invariants');
const { DojoRifa } = require('../src/models');

const ctx = preparar();
const RESULTADOS = [
  { cosa: 'Control', jugador: 'Ana' },
  { cosa: 'Pizza', jugador: 'Beto' },
];

describe('Dojo Rifa', () => {
  test('T-RIF-01 guardar rifa válida → 201 y totalCosas correcto', async () => {
    const res = await ctx.cli.post('/dojo-rifa', { nombre: 'Rifa 1', resultados: RESULTADOS });
    assert.equal(res.status, 201);
    assert.equal(res.body.rifa.totalCosas, 2);
  });

  test('T-RIF-02 sin resultados o con resultados mal formados → 400', async () => {
    for (const resultados of [undefined, [], 'x', [{ cosa: '', jugador: 'Ana' }], [{ cosa: 'A' }], [null], [{ cosa: {}, jugador: 'x' }]]) {
      const res = await sinCambios(() => ctx.cli.post('/dojo-rifa', { resultados }));
      assert.equal(res.status, 400, `${JSON.stringify(resultados)} → ${res.status}`);
    }
  });

  test('T-RIF-02b una cosa asignada dos veces en la misma rifa → 400', async () => {
    const res = await sinCambios(() =>
      ctx.cli.post('/dojo-rifa', { resultados: [...RESULTADOS, { cosa: 'Pizza', jugador: 'Ana' }] })
    );
    assert.equal(res.status, 400);
  });

  test('T-RIF-03 doble envío de "Dojo terminado" con la misma clave → una sola rifa', async () => {
    const body = { nombre: 'Rifa', resultados: RESULTADOS, clave: 'rifa-123' };
    const respuestas = await Promise.all(Array.from({ length: 5 }, () => ctx.cli.post('/dojo-rifa', body)));
    for (const r of respuestas) assert.ok([200, 201].includes(r.status), String(r.status));
    assert.equal(await DojoRifa.countDocuments(), 1);
  });

  test('T-RIF-04 última, historial (máx. 10) y eliminar', async () => {
    assert.equal((await api('GET', '/dojo-rifa/ultima')).status, 404);
    for (let i = 0; i < 12; i += 1) {
      await ctx.cli.post('/dojo-rifa', { nombre: `Rifa ${i}`, resultados: RESULTADOS });
    }
    const ultima = await api('GET', '/dojo-rifa/ultima');
    assert.equal(ultima.body.nombre, 'Rifa 11');
    const historial = await api('GET', '/dojo-rifa');
    assert.equal(historial.body.length, 10);
    assert.equal((await ctx.cli.del(`/dojo-rifa/${ultima.body._id}`)).status, 200);
    assert.equal((await ctx.cli.del(`/dojo-rifa/${ultima.body._id}`)).status, 404);
    assert.equal((await ctx.cli.del('/dojo-rifa/abc')).status, 400);
  });

  test('T-RIF-05 POST/DELETE sin token → 401', async () => {
    const rifa = await DojoRifa.create({ resultados: RESULTADOS, totalCosas: 2 });
    assert.equal((await sinCambios(() => api('POST', '/dojo-rifa', { body: { resultados: RESULTADOS } }))).status, 401);
    assert.equal((await sinCambios(() => api('DELETE', `/dojo-rifa/${rifa._id}`))).status, 401);
  });
});
