import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newHouse, addWall, placeOpening } from '../app/house/model.js';
import { buildLayout, alpha } from '../app/house/layout.js';
import { computeQuantities, BRICKS_PER_M2, WASTE } from '../app/house/quantities.js';
import { analyzeLevel } from '../app/house/rooms.js';
import { buildHouseDrawing } from '../app/house/export.js';
import { toPdf } from '../app/export/pdf.js';
import { toDxf } from '../app/export/dxf.js';

function sample() {
  const h = newHouse();
  const l = h.levels[0];
  for (const [x1, y1, x2, y2, thick] of [[0, 0, 800, 0, 30], [800, 0, 800, 600, 30], [0, 600, 800, 600, 30], [0, 0, 0, 600, 30], [400, 0, 400, 600, 15]]) addWall(h, l, { x1, y1, x2, y2, thick });
  return { h, l };
}

test('alpha: A, B… Z, AA', () => {
  assert.deepEqual([0, 1, 25, 26, 27].map(alpha), ['A', 'B', 'Z', 'AA', 'AB']);
});

test('ejes: letras de izquierda a derecha y números de arriba hacia abajo', () => {
  const { l } = sample();
  const lay = buildLayout(l);
  assert.deepEqual(lay.xs.map((a) => [a.label, a.pos]), [['A', 0], ['B', 400], ['C', 800]]);
  assert.deepEqual(lay.ys.map((a) => [a.label, a.pos]), [['1', 0], ['2', 600]]);
});

test('aberturas: etiqueta, eje del muro y distancia al eje más cercano', () => {
  const { h, l } = sample();
  const south = l.walls.find((w) => w.y1 === 600 && w.x2 === 800);
  const d = placeOpening(h, l, south.id, 600, 'door');
  const v = placeOpening(h, l, l.walls.find((w) => w.y1 === 0 && w.x2 === 800).id, 200, 'window');
  const lay = buildLayout(l);
  const door = lay.openings.find((o) => o.id === d.id);
  assert.equal(door.tag, 'P1');
  assert.equal(door.axis, '2');
  assert.equal(door.ref, 'B');
  assert.equal(door.fromRef, d.pos - 400);
  assert.equal(lay.openings.find((o) => o.id === v.id).tag, 'V1');
});

test('cómputo: el muro neto descuenta aberturas y los ladrillos suman desperdicio', () => {
  const { h, l } = sample();
  const base = computeQuantities(h);
  assert.equal(base.totals.wallLengthM, 8 + 6 + 8 + 6 + 6);
  placeOpening(h, l, l.walls[0].id, 400, 'window');
  const withWindow = computeQuantities(h);
  assert.ok(withWindow.totals.wallNetM2 < base.totals.wallNetM2);
  assert.equal(withWindow.totals.windows, 1);
  assert.ok(withWindow.masonry.every((m) => m.units > 0));
  assert.equal(withWindow.totals.plasterM2, Math.round(withWindow.totals.wallNetM2 * 2 * 10) / 10);
});

test('plano de replanteo: ejes, burbujas, cuadro de aberturas y exportación', () => {
  const { h, l } = sample();
  placeOpening(h, l, l.walls[0].id, 200, 'window');
  const d = buildHouseDrawing({ level: l, analysis: analyzeLevel(l), mode: 'replanteo', house: h });
  const texts = d.entities.filter((e) => e.kind === 'text').map((e) => e.text);
  for (const t of ['A', 'B', 'C', '1', '2', 'V1']) assert.ok(texts.includes(t), `falta ${t}`);
  assert.ok(d.entities.some((e) => e.layer === 'REPLANTEO'));
  assert.ok(d.lines[0].includes('replanteo'));
  assert.match(toPdf(d), /^%PDF-1\.4/);
  assert.match(toDxf(d), /REPLANTEO/);
});
