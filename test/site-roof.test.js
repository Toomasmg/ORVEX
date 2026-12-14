import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newHouse, addWall, newLevel, sanitizeHouse, houseToFileText, houseFromFileText } from '../app/house/model.js';
import { createLot, patchLot, sideSetbacks, buildableRect, sanitizeLot, removeLot } from '../app/site/model.js';
import { checkSite, siteDistances, unionArea } from '../app/site/check.js';
import { buildImplantacion } from '../app/site/export.js';
import { setRoof, sanitizeRoof } from '../app/roof/model.js';
import { roofGeometry, polygonArea } from '../app/roof/geometry.js';
import { analyzeLevel } from '../app/house/rooms.js';
import { projectScene } from '../app/house/view3d.js';
import { toPdf } from '../app/export/pdf.js';
import { toDxf } from '../app/export/dxf.js';

function house(w = 800, d = 600) {
  const h = newHouse();
  for (const [x1, y1, x2, y2] of [[0, 0, w, 0], [w, 0, w, d], [0, d, w, d], [0, 0, 0, d]]) addWall(h, h.levels[0], { x1, y1, x2, y2, thick: 30 });
  return h;
}
const per = (h) => h.levels.map(analyzeLevel);

test('unionArea: rectángulos que se pisan no se cuentan dos veces', () => {
  assert.equal(unionArea([{ x: 0, y: 0, w: 100, h: 100 }, { x: 50, y: 50, w: 100, h: 100 }]), (10000 + 10000 - 2500) / 1e4);
});

test('retiros: frente, fondo y laterales caen en el lado que corresponde según la calle', () => {
  const lot = { x: 0, y: 0, w: 1000, h: 2000, street: 'S', setbacks: { front: 300, back: 200, left: 50, right: 100 }, maxFos: null, maxFot: null };
  assert.deepEqual(sideSetbacks(lot), { S: 300, N: 200, W: 50, E: 100 });
  assert.deepEqual(buildableRect(lot), { x: 50, y: 200, w: 850, h: 1500 });
  assert.deepEqual(sideSetbacks({ ...lot, street: 'N' }), { N: 300, S: 200, E: 50, W: 100 });
});

test('terreno: datos externos inválidos se descartan', () => {
  assert.equal(sanitizeLot({ x: 0, y: 0, w: 5, h: 1000 }), null);
  assert.equal(sanitizeLot('x'), null);
  const l = sanitizeLot({ x: 0, y: 0, w: 1000, h: 2000, street: 'Q', setbacks: { front: -5, back: 99999 }, maxFos: 500 });
  assert.equal(l.street, 'S');
  assert.deepEqual(l.setbacks, { front: 0, back: 0, left: 0, right: 0 });
  assert.equal(l.maxFos, null);
});

test('createLot rodea la casa; el chequeo da ok y se guarda en el archivo', () => {
  const h = house();
  createLot(h);
  const res = checkSite(h, per(h));
  assert.equal(res.checks[0].severity, 'ok');
  const back = houseFromFileText(houseToFileText(h));
  assert.deepEqual(back.lot, h.lot);
  assert.ok(sanitizeHouse(JSON.parse(JSON.stringify(h))).lot);
});

test('chequeo: invade retiro, se sale del terreno y pasa el FOS', () => {
  const h = house();
  createLot(h);
  patchLot(h, { setbacks: { front: 900 } });
  assert.ok(checkSite(h, per(h)).checks.some((c) => c.severity === 'warn' && c.text.includes('sur')));
  patchLot(h, { x: 400, w: 1000 });
  assert.ok(checkSite(h, per(h)).checks.some((c) => c.severity === 'error'));
  const small = house();
  createLot(small);
  patchLot(small, { maxFos: 10 });
  assert.ok(checkSite(small, per(small)).checks.some((c) => c.text.includes('FOS')));
  assert.equal(siteDistances(newHouse()), null);
  removeLot(small);
  assert.equal(checkSite(small, per(small)), null);
});

test('plano de implantación: entidades del terreno y exportación a PDF y DXF', () => {
  const h = house();
  createLot(h);
  const d = buildImplantacion(h, per(h));
  assert.ok(d.entities.some((e) => e.layer === 'TERRENO') && d.entities.some((e) => e.layer === 'RETIRO'));
  assert.match(toPdf(d), /^%PDF/);
  assert.match(toDxf(d), /TERRENO/);
});

test('techo: el área inclinada es el área en planta por raíz(1 + pendiente²)', () => {
  const h = house();
  for (const type of ['gable', 'hip']) {
    setRoof(h, { type, pitch: 50, overhang: 0, axis: 'auto' });
    const g = roofGeometry(h);
    assert.ok(Math.abs(g.slopeM2 - g.planM2 * Math.sqrt(1.25)) < 0.01, type);
  }
});

test('techo a dos aguas: cumbrera según el lado largo y altura según la pendiente', () => {
  const h = house(800, 600);
  setRoof(h, { type: 'gable', pitch: 50, overhang: 0 });
  const g = roofGeometry(h);
  assert.equal(g.rise, 157.5); // mitad de 6,30 m (con el espesor de los muros) por 50 %
  assert.equal(g.ridgeM, 8.3);
  setRoof(h, { axis: 'y' });
  assert.equal(roofGeometry(h).ridgeM, 6.3);
});

test('techo a un agua y plano', () => {
  const h = house();
  setRoof(h, { type: 'shed', pitch: 10, overhang: 0, high: 'N' });
  const g = roofGeometry(h);
  assert.ok(Math.abs(g.rise - 63) < 1e-9);
  assert.ok(g.faces.some((f) => f.kind === 'end'));
  setRoof(h, { type: 'flat' });
  assert.equal(roofGeometry(h).slopeM2, roofGeometry(h).planM2);
});

test('techo: datos inválidos, polígono y vista 3D con techo', () => {
  assert.equal(sanitizeRoof({ type: 'cohete' }), null);
  assert.equal(sanitizeRoof({ type: 'gable', pitch: 9999 }).pitch, 30);
  assert.equal(polygonArea([[0, 0, 0], [100, 0, 0], [100, 100, 0], [0, 100, 0]]), 10000);
  const h = house();
  const without = projectScene(h, null, { yaw: 1, pitch: 0.8 }).faces.length;
  setRoof(h, { type: 'hip', pitch: 30, overhang: 40 });
  assert.ok(projectScene(h, null, { yaw: 1, pitch: 0.8, roof: true }).faces.length > without);
  assert.equal(projectScene(h, null, { yaw: 1, pitch: 0.8, roof: false }).faces.length, without);
  assert.equal(roofGeometry(newHouse()), null);
  assert.equal(newLevel(h).walls.length, 0);
});
