import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../app/vendor/three/three.module.js';
import { newHouse, addWall, placeOpening } from '../app/house/model.js';
import { analyzeLevel } from '../app/house/rooms.js';
import { createLot } from '../app/site/model.js';
import { setRoof } from '../app/roof/model.js';
import { setFinish } from '../app/finishes/model.js';
import { buildHouseScene, sunDirection } from '../app/house/scene3d.js';

function house() {
  const h = newHouse();
  const l = h.levels[0];
  for (const [x1, y1, x2, y2] of [[0, 0, 600, 0], [600, 0, 600, 400], [0, 400, 600, 400], [0, 0, 0, 400]]) addWall(h, l, { x1, y1, x2, y2, thick: 20 });
  placeOpening(h, l, l.walls[0].id, 200, 'window');
  return h;
}
const meshes = (root) => { const out = []; root.traverse((o) => { if (o.isMesh) out.push(o); }); return out; };

test('la escena trae muros que dan sombra, vidrio, suelo y una luz con sombras', () => {
  const s = buildHouseScene(house());
  const all = meshes(s.root);
  assert.ok(all.length > 8);
  assert.ok(all.some((m) => m.castShadow) && all.every((m) => m.receiveShadow || m.parent === s.roof || !m.receiveShadow));
  assert.ok(all.some((m) => m.material.transparent), 'vidrio de la ventana');
  assert.ok(s.sun.castShadow);
  assert.ok(s.radius > 3 && s.radius < 6);
  // el centro está sobre la casa: x 0–6 m, z 0–4 m
  assert.ok(Math.abs(s.center[0] - 3.1) < 0.3 && Math.abs(s.center[2] - 2.1) < 0.3);
});

test('el techo es un grupo aparte que se puede ocultar', () => {
  const h = house();
  assert.equal(meshes(buildHouseScene(h).roof).length, 1, 'sin techo queda solo el cielorraso');
  setRoof(h, { type: 'gable' });
  const s = buildHouseScene(h);
  assert.equal(meshes(s.roof).length, 3); // cielorraso, faldones y frentes
  assert.equal(meshes(buildHouseScene(h, null, { cut: true }).roof).length, 0, 'cortado no hay techo ni cielorraso');
  s.roof.visible = false;
  assert.equal(s.root.children.includes(s.roof), true);
});

test('el terreno suma el suelo del lote y la calle; los pisos suman baldosas', () => {
  const h = house();
  const base = meshes(buildHouseScene(h).root).length;
  createLot(h);
  assert.equal(meshes(buildHouseScene(h).root).length, base + 2);
  const an = analyzeLevel(h.levels[0]);
  setFinish(h, h.levels[0], an, an.rooms[0], { floor: 'madera' });
  assert.ok(meshes(buildHouseScene(h).root).length > base + 2);
});

test('el sol sale por el este, pasa por el norte y se pone por el oeste', () => {
  const a = sunDirection(0), n = sunDirection(0.5), p = sunDirection(1);
  assert.ok(a.x > 0.9 && p.x < -0.9);
  assert.ok(n.y > 0.7 && n.z < 0, 'al mediodía está alto y hacia el norte (-z)');
  assert.ok(Math.abs(a.length() - 1) < 1e-9);
  assert.ok(new THREE.Vector3(0, 1, 0).dot(n) > 0.5);
});

test('el revestimiento de pared agrega láminas en el borde del ambiente y deja libres las puertas', () => {
  const h = house();
  const l = h.levels[0];
  placeOpening(h, l, l.walls[2].id, 200, 'door');
  const base = meshes(buildHouseScene(h).root).length;
  const an = analyzeLevel(l);
  setFinish(h, l, an, an.rooms[0], { wall: 'ladrillo' });
  const withWall = meshes(buildHouseScene(h).root);
  const sheets = withWall.length - base;
  // perímetro 20 m en tramos de 20 cm: ~100 láminas menos las de la puerta (~5)
  assert.ok(sheets > 80 && sheets < 105, `láminas: ${sheets}`);
  assert.ok(withWall.some((m) => m.material.color.getHexString() === 'b4634a'));
});
