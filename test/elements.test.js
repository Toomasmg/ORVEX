import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newHouse, addWall, houseToFileText, houseFromFileText } from '../app/house/model.js';
import { analyzeLevel } from '../app/house/rooms.js';
import { moveItems, cloneItems, deleteItems, rotateStairs, allItems, boundsOf, itemsInRect } from '../app/house/edit.js';
import { renderHouse } from '../app/house/render.js';
import { houseBoxes } from '../app/house/iso.js';
import { buildHouseDrawing } from '../app/house/export.js';
import { addFurniture, furnitureRect } from '../app/furniture/model.js';
import { FURNITURE } from '../app/furniture/catalog.js';
import { addDim, dimGeometry, dimLength } from '../app/dims/model.js';
import { toPdf } from '../app/export/pdf.js';
import { toDxf } from '../app/export/dxf.js';

function house() {
  const h = newHouse(); const l = h.levels[0];
  for (const [x1, y1, x2, y2] of [[0, 0, 500, 0], [500, 0, 500, 400], [0, 400, 500, 400], [0, 0, 0, 400]]) addWall(h, l, { x1, y1, x2, y2, thick: 30 });
  return { h, l };
}
const view = { x: -100, y: -100, w: 800, h: 600 };

test('un mueble se coloca, se gira y su rectángulo cambia de orientación', () => {
  const { h, l } = house();
  const f = addFurniture(h, l, { type: 'cama2', x: 200, y: 200 });
  assert.deepEqual(furnitureRect(f), { x: 120, y: 100, w: 160, h: 200 });
  assert.equal(rotateStairs(l, [{ type: 'furn', id: f.id }]), 1);
  assert.equal(f.rot, 90);
  assert.deepEqual(furnitureRect(f), { x: 100, y: 120, w: 200, h: 160 });
  assert.equal(addFurniture(h, l, { type: 'noexiste', x: 0, y: 0 }), null);
});

test('muebles y cotas se eligen, mueven, copian y borran como cualquier elemento', () => {
  const { h, l } = house();
  const f = addFurniture(h, l, { type: 'mesa4', x: 250, y: 200 });
  const d = addDim(h, l, { x1: 0, y1: 0, x2: 300, y2: 400 });
  const items = [{ type: 'furn', id: f.id }, { type: 'dim', id: d.id }];
  assert.ok(allItems(l, null).length >= 6);
  assert.deepEqual(boundsOf(l, items[0], null), { x: 190, y: 160, w: 120, h: 80 });
  moveItems(l, items, 50, 20);
  assert.equal(f.x, 300); assert.equal(d.x1, 50); assert.equal(d.y2, 420);
  const made = cloneItems(h, l, l, items, 20, 20);
  assert.equal(made.length, 2);
  assert.equal(l.furniture.length, 2); assert.equal(l.dims.length, 2);
  assert.notEqual(l.furniture[1].id, f.id);
  assert.equal(l.furniture[1].x, 320);
  assert.equal(itemsInRect(l, null, { x: 100, y: 100, w: 400, h: 200 }, false).filter((i) => i.type === 'furn').length, 2);
  deleteItems(l, made);
  assert.equal(l.furniture.length, 1); assert.equal(l.dims.length, 1);
});

test('la cota mide en línea recta, tiene el texto legible y el mismo largo que se muestra', () => {
  const { h, l } = house();
  const d = addDim(h, l, { x1: 0, y1: 0, x2: 300, y2: 400 });
  assert.equal(dimLength(d), 500);
  const g = dimGeometry(d);
  assert.equal(g.label, '5,00 m');
  assert.ok(g.angle > -90 && g.angle <= 90, 'texto nunca cabeza abajo');
  assert.equal(addDim(h, l, { x1: 5, y1: 5, x2: 8, y2: 5 }), null, 'una cota de 3 cm no sirve');
  const back = dimGeometry({ x1: 300, y1: 400, x2: 0, y2: 0, off: 40 });
  assert.ok(back.angle > -90 && back.angle <= 90);
});

test('se dibujan en el editor con su marca para elegirlos y se guardan en el archivo', () => {
  const { h, l } = house();
  const f = addFurniture(h, l, { type: 'sofa3', x: 250, y: 300 });
  const d = addDim(h, l, { x1: 0, y1: 0, x2: 500, y2: 0 });
  const svg = renderHouse({ level: l, below: null, analysis: analyzeLevel(l), view, px: 1, ui: { sel: [{ type: 'furn', id: f.id }] } });
  assert.match(svg, new RegExp(`data-k="furn" data-i="${f.id}"`));
  assert.match(svg, new RegExp(`data-k="dim" data-i="${d.id}"`));
  assert.ok(!/NaN|undefined/.test(svg));
  const back = houseFromFileText(houseToFileText(h));
  assert.equal(back.levels[0].furniture.length, 1);
  assert.equal(back.levels[0].furniture[0].type, 'sofa3');
  assert.equal(back.levels[0].dims[0].x2, 500);
});

test('un archivo con muebles inválidos los descarta sin fallar', () => {
  const { h } = house();
  const raw = JSON.parse(houseToFileText(h));
  raw.house.levels[0].furniture = [{ type: 'hack', x: 1, y: 1 }, { type: 'cama1', x: 'a', y: 2 }, { type: 'cama1', x: 10, y: 20, rot: 45 }];
  raw.house.levels[0].dims = [{ x1: 0, y1: 0, x2: 1, y2: 0 }, null];
  const back = houseFromFileText(JSON.stringify(raw));
  assert.equal(back.levels[0].furniture.length, 1);
  assert.equal(back.levels[0].furniture[0].rot, 0);
  assert.equal(back.levels[0].dims.length, 0);
});

test('los muebles aparecen en el 3D (altura real) y en los planos exportados', () => {
  const { h, l } = house();
  addFurniture(h, l, { type: 'placard', x: 100, y: 50 });
  addDim(h, l, { x1: 0, y1: 100, x2: 500, y2: 100 });
  const furn = houseBoxes(h, [analyzeLevel(l)]).filter((b) => b.furn);
  assert.equal(furn.length, 1);
  assert.equal(furn[0].z1 - furn[0].z0, FURNITURE.placard.h);
  const d = buildHouseDrawing({ level: l, analysis: analyzeLevel(l), mode: 'plano', house: h });
  assert.ok(d.entities.some((e) => e.layer === 'MUEBLES' && e.kind === 'poly'));
  assert.ok(d.entities.some((e) => e.kind === 'text' && e.text === '5,00 m' && e.layer === 'COTAS' && e.angle === 0));
  assert.match(toPdf(d), /^%PDF/);
  assert.match(toDxf(d), /MUEBLES/);
  const rep = buildHouseDrawing({ level: l, analysis: analyzeLevel(l), mode: 'replanteo', house: h });
  assert.ok(!rep.entities.some((e) => e.layer === 'MUEBLES'), 'el replanteo no lleva muebles');
});
