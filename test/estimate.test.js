import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newHouse, addWall, placeOpening, sanitizeHouse } from '../app/house/model.js';
import { analyzeLevel } from '../app/house/rooms.js';
import { setFinish, finishOf, floorColors } from '../app/finishes/model.js';
import { computeFinishes } from '../app/finishes/compute.js';
import { buildEstimate, estimateLines, sanitizeEstimateSettings, estimateToCsv } from '../app/estimate/model.js';
import { setRoof } from '../app/roof/model.js';
import { projectScene } from '../app/house/view3d.js';

function house() {
  const h = newHouse();
  const l = h.levels[0];
  for (const [x1, y1, x2, y2, t] of [[0, 0, 600, 0, 15], [600, 0, 600, 400, 15], [0, 400, 600, 400, 15], [0, 0, 0, 400, 15], [300, 0, 300, 400, 15]]) addWall(h, l, { x1, y1, x2, y2, thick: t });
  placeOpening(h, l, l.walls[2].id, 100, 'door');
  placeOpening(h, l, l.walls[0].id, 100, 'window');
  return h;
}
const per = (h) => h.levels.map(analyzeLevel);

test('ambientes: rects, perímetro y superficie coherentes', () => {
  const h = house();
  const room = analyzeLevel(h.levels[0]).rooms[0];
  assert.ok(Math.abs(room.rects.reduce((s, r) => s + r.w * r.h, 0) / 1e4 - room.area) < 0.01);
  assert.ok(Math.abs(room.perimeter - 2 * (room.bbox.w + room.bbox.h)) < 1);
});

test('acabados: se asignan al ambiente, se guardan y se pueden quitar', () => {
  const h = house();
  const l = h.levels[0];
  const an = analyzeLevel(l);
  const [a, b] = an.rooms;
  assert.ok(setFinish(h, l, an, a, { floor: 'ceramico', wall: 'pintura' }));
  assert.ok(setFinish(h, l, an, a, { floor: 'porcelanato' }));
  assert.equal(l.finishes.length, 1);
  assert.deepEqual(finishOf(l, an, a), { floor: 'porcelanato', wall: 'pintura' });
  assert.deepEqual(finishOf(l, an, b), { floor: null, wall: null });
  assert.equal(setFinish(h, l, an, b, { floor: 'inventado' }), false);
  const back = sanitizeHouse(JSON.parse(JSON.stringify(h)));
  const anBack = analyzeLevel(back.levels[0]);
  assert.deepEqual(finishOf(back.levels[0], anBack, anBack.rooms[0]), { floor: 'porcelanato', wall: 'pintura' });
  setFinish(h, l, an, a, { floor: null, wall: null });
  assert.equal(l.finishes.length, 0);
});

test('acabados: superficies de piso y de paredes (con las aberturas descontadas)', () => {
  const h = house();
  const l = h.levels[0];
  const an = analyzeLevel(l);
  for (const r of an.rooms) setFinish(h, l, an, r, { floor: 'ceramico', wall: 'pintura' });
  const fin = computeFinishes(h, per(h));
  assert.equal(fin.floors[0].key, 'ceramico');
  assert.ok(Math.abs(fin.floors[0].m2 - an.rooms.map((r) => r.area).reduce((s, v) => s + v, 0)) < 0.2);
  const gross = an.rooms.map((r) => (r.perimeter / 100) * 2.4).reduce((s, v) => s + v, 0);
  assert.ok(fin.walls[0].m2 < gross, 'las puertas y ventanas se descuentan');
  assert.ok(fin.walls[0].m2 > gross - 6);
  assert.deepEqual(fin.unassigned, { floorM2: 0, wallM2: 0 });
});

test('acabados: el piso elegido se pinta en el 3D', () => {
  const h = house();
  const l = h.levels[0];
  const an = analyzeLevel(l);
  const before = projectScene(h, null, { yaw: 1, pitch: 0.9, roof: false }).faces.length;
  setFinish(h, l, an, an.rooms[0], { floor: 'madera' });
  assert.equal(floorColors(l, an).length, 1);
  assert.ok(projectScene(h, null, { yaw: 1, pitch: 0.9, roof: false }).faces.length > before);
});

test('presupuesto: líneas por rubro, precios y porcentajes', () => {
  const h = house();
  const l = h.levels[0];
  const an = analyzeLevel(l);
  setFinish(h, l, an, an.rooms[0], { floor: 'ceramico' });
  setRoof(h, { type: 'gable' });
  const groups = estimateLines(h, per(h));
  const names = groups.map((g) => g.name);
  for (const n of ['Mampostería y revoques', 'Aberturas', 'Pisos y revestimientos', 'Techo y escaleras']) assert.ok(names.includes(n), n);
  const ids = groups.flatMap((g) => g.rows.map((r) => r.id));
  assert.equal(new Set(ids).size, ids.length, 'identificadores únicos');
  const none = buildEstimate(h, per(h));
  assert.equal(none.total, 0);
  assert.equal(none.pending, ids.length);
  const settings = sanitizeEstimateSettings({ currency: 'USD', labourPct: 50, contingencyPct: 10, prices: { plaster: 10, roof: 100, 'floor:ceramico': 20, hack: -1, 'no valido!': 5 } });
  assert.deepEqual(Object.keys(settings.prices).sort(), ['floor:ceramico', 'plaster', 'roof']);
  const est = buildEstimate(h, per(h), settings);
  assert.equal(est.materials, Math.round(est.groups.reduce((s, g) => s + g.subtotal, 0) * 100) / 100);
  assert.equal(est.labour, Math.round(est.materials * 0.5 * 100) / 100);
  assert.equal(est.total, Math.round((est.materials + est.labour + est.contingency) * 100) / 100);
  assert.equal(est.pending, ids.length - 3);
});

test('presupuesto: CSV con separador ; coma decimal y BOM', () => {
  const h = house();
  const settings = sanitizeEstimateSettings({ prices: { plaster: 12.5 } });
  const csv = estimateToCsv(buildEstimate(h, per(h), settings), settings);
  assert.ok(csv.startsWith('﻿"Rubro";"Concepto"'));
  assert.ok(csv.includes('12,5'));
  assert.ok(csv.trimEnd().endsWith(';'.repeat(5) + csv.trimEnd().split(';').at(-1)) || csv.includes('"Total"'));
});
