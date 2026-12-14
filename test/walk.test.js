import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newHouse, newLevel, addWall, addStair, placeOpening } from '../app/house/model.js';
import { analyzeLevel } from '../app/house/rooms.js';
import { buildWalkWorld, spawnPoint, stairHeight, RADIUS } from '../app/house/walk.js';

function house() {
  const h = newHouse();
  const l = h.levels[0];
  for (const [x1, y1, x2, y2] of [[0, 0, 600, 0], [600, 0, 600, 400], [0, 400, 600, 400], [0, 0, 0, 400]]) addWall(h, l, { x1, y1, x2, y2, thick: 20 });
  return h;
}
const world = (h) => buildWalkWorld(h, h.levels.map(analyzeLevel));

test('no se atraviesan los muros pero se desliza a lo largo de ellos', () => {
  const w = world(house());
  const p = w.move({ x: 300, y: 200, z: 0 }, 0, -1000); // contra el muro norte
  assert.ok(p.y >= 10 + RADIUS - 1 && p.y < 100, `y=${p.y}`);
  const slide = w.move({ x: 300, y: 40, z: 0 }, 100, -50); // en diagonal contra el muro: avanza en x
  assert.ok(slide.x > 300);
});

test('por una puerta se pasa; por una ventana no', () => {
  const h = house();
  const l = h.levels[0];
  placeOpening(h, l, l.walls[2].id, 300, 'door'); // muro sur
  placeOpening(h, l, l.walls[0].id, 300, 'window'); // muro norte
  const w = world(h);
  const out = w.move({ x: 300, y: 380, z: 0 }, 0, 100);
  assert.ok(out.y > 400, `por la puerta: y=${out.y}`);
  const win = w.move({ x: 300, y: 40, z: 0 }, 0, -100);
  assert.ok(win.y > 10, 'la ventana tiene antepecho: no se pasa');
});

test('la escalera sube de a poco hasta el nivel de arriba y se puede bajar', () => {
  const h = house();
  const up = newLevel(h, 'Planta alta');
  h.levels.push(up);
  for (const [x1, y1, x2, y2] of [[0, 0, 600, 0], [600, 0, 600, 400], [0, 400, 600, 400], [0, 0, 0, 400]]) addWall(h, up, { x1, y1, x2, y2, thick: 20 });
  addStair(h, h.levels[0], { x: 100, y: 100, w: 90, h: 270, dir: 'S' });
  const w = world(h);
  assert.equal(stairHeight({ x: 100, y: 100, w: 90, h: 270, dir: 'S' }, 0, 260, 145, 100), 0);
  assert.equal(stairHeight({ x: 100, y: 100, w: 90, h: 270, dir: 'S' }, 0, 260, 145, 370), 260);
  let p = { x: 145, y: 95, z: 0 };
  let last = 0;
  for (let i = 0; i < 40; i++) {
    p = w.move(p, 0, 8);
    assert.ok(p.z >= last - 1e-9 && p.z - last <= 30, 'sube sin saltos');
    last = p.z;
  }
  assert.ok(p.z > 200, `llegó arriba: z=${p.z}`);
  for (let i = 0; i < 40; i++) p = w.move(p, 0, -8);
  assert.ok(p.z < 40, `bajó: z=${p.z}`);
});

test('el recorrido empieza en el ambiente más grande', () => {
  const h = house();
  const an = h.levels.map(analyzeLevel);
  const s = spawnPoint(an);
  assert.ok(Math.abs(s.x - 300) < 20 && Math.abs(s.y - 200) < 20);
  assert.deepEqual(spawnPoint([{ rooms: [] }], { x: 5, y: 6 }), { x: 5, y: 6, z: 0 });
});
