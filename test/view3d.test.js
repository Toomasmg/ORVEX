import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newHouse, newLevel, addWall, placeOpening } from '../app/house/model.js';
import { viewVectors, projectScene, clampPitch, PITCH_MAX, PITCH_MIN } from '../app/house/view3d.js';

function room() {
  const h = newHouse();
  const l = h.levels[0];
  for (const [x1, y1, x2, y2] of [[0, 0, 400, 0], [400, 0, 400, 300], [0, 300, 400, 300], [0, 0, 0, 300]]) addWall(h, l, { x1, y1, x2, y2, thick: 15 });
  return { h, l };
}

test('ejes de la cámara: ortonormales y apuntando hacia arriba en pantalla', () => {
  for (const [yaw, pitch] of [[0, 0.5], [1.2, 0.9], [-2, 0.2]]) {
    const { c, r, u } = viewVectors(yaw, pitch);
    const d = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    for (const v of [c, r, u]) assert.ok(Math.abs(d(v, v) - 1) < 1e-9);
    assert.ok(Math.abs(d(c, r)) < 1e-9 && Math.abs(d(c, u)) < 1e-9 && Math.abs(d(r, u)) < 1e-9);
    assert.ok(u[2] > 0, 'el arriba del mundo queda arriba en la pantalla');
  }
});

test('el cabeceo se limita para no pasar por debajo del piso ni dar vuelta', () => {
  assert.equal(clampPitch(5), PITCH_MAX);
  assert.equal(clampPitch(-5), PITCH_MIN);
});

test('una casa vacía no genera caras', () => {
  assert.deepEqual(projectScene(newHouse(), null, {}).faces, []);
});

test('de cerca no se ven las caras traseras y cambia al girar', () => {
  const { h } = room();
  const a = projectScene(h, null, { yaw: 0.6, pitch: 0.7 });
  const b = projectScene(h, null, { yaw: 0.6 + Math.PI, pitch: 0.7 });
  assert.ok(a.faces.length > 0);
  assert.notDeepEqual(a.faces.map((f) => f.color), b.faces.map((f) => f.color));
  for (const f of a.faces) for (const p of f.pts) assert.ok(Number.isFinite(p[0]) && Number.isFinite(p[1]));
  assert.ok(a.radius > 250);
});

test('cortar los muros del frente baja la altura de lo que se dibuja', () => {
  const { h } = room();
  const top = (cut) => Math.max(...projectScene(h, null, { yaw: 0.6, pitch: 0.3, cut }).faces.flatMap((f) => f.pts.map((p) => p[1])));
  assert.ok(top(true) <= top(false));
});

test('un segundo nivel suma caras, y las aberturas parten los muros', () => {
  const { h, l } = room();
  const one = projectScene(h, null, { yaw: 1, pitch: 0.8 }).faces.length;
  placeOpening(h, l, l.walls[0].id, 200, 'door');
  const withDoor = projectScene(h, null, { yaw: 1, pitch: 0.8 }).faces.length;
  assert.ok(withDoor > one);
  const up = newLevel(h, 'Planta alta');
  h.levels.push(up);
  for (const [x1, y1, x2, y2] of [[0, 0, 400, 0], [400, 0, 400, 300], [0, 300, 400, 300], [0, 0, 0, 300]]) addWall(h, up, { x1, y1, x2, y2, thick: 15 });
  assert.ok(projectScene(h, null, { yaw: 1, pitch: 0.8 }).faces.length > withDoor);
});
