import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  newHouse, addWall, removeWall, moveWall, setWallLength, placeOpening, slideOpening, sanitizeHouse,
  houseToFileText, houseFromFileText, wallLength, THICK,
} from '../app/house/model.js';
import { analyzeLevel } from '../app/house/rooms.js';

// Casa de 8 × 6 m (ejes), muros exteriores de 30 cm y un tabique interior de 15 cm a los 5 m.
function sampleHouse() {
  const h = newHouse();
  const l = h.levels[0];
  const ext = THICK.exterior;
  addWall(h, l, { x1: 0, y1: 0, x2: 800, y2: 0, thick: ext });
  addWall(h, l, { x1: 0, y1: 600, x2: 800, y2: 600, thick: ext });
  addWall(h, l, { x1: 0, y1: 0, x2: 0, y2: 600, thick: ext });
  addWall(h, l, { x1: 800, y1: 0, x2: 800, y2: 600, thick: ext });
  addWall(h, l, { x1: 500, y1: 0, x2: 500, y2: 600, thick: THICK.interior });
  return { h, l };
}

test('los muros solo pueden ser rectos y no se duplican', () => {
  const h = newHouse();
  const l = h.levels[0];
  assert.equal(addWall(h, l, { x1: 0, y1: 0, x2: 100, y2: 50, thick: 15 }), null);
  assert.equal(addWall(h, l, { x1: 0, y1: 0, x2: 5, y2: 0, thick: 15 }), null);
  assert.ok(addWall(h, l, { x1: 300, y1: 0, x2: 100, y2: 0, thick: 15 }));
  assert.equal(l.walls[0].x1, 100); // se normaliza
  assert.equal(addWall(h, l, { x1: 100, y1: 0, x2: 300, y2: 0, thick: 15 }), null);
});

test('una casa cerrada con un tabique tiene dos ambientes con la superficie descontando muros', () => {
  const { l } = sampleHouse();
  const a = analyzeLevel(l);
  assert.equal(a.rooms.length, 2);
  const [big, small] = a.rooms.sort((p, q) => q.area - p.area);
  // grande: de 15 a 492,5 (477,5) por 15 a 585 (570) → 27,22 m²; chico: 507,5 a 785 (277,5) → 15,82 m²
  assert.ok(Math.abs(big.area - 27.22) < 0.1, `grande ${big.area}`);
  assert.ok(Math.abs(small.area - 15.82) < 0.1, `chico ${small.area}`);
  assert.ok(big.rect && small.rect);
  assert.ok(Math.abs(big.bbox.w - 477.5) <= 2.5 && Math.abs(big.bbox.h - 570) <= 2.5);
  // cubierta total = 8,30 × 6,30 = 52,29 m² (con los muros)
  assert.ok(Math.abs(a.coveredM2 - 52.29) < 0.15, `cubierta ${a.coveredM2}`);
  const footprint = a.footprint.map((r) => (r.w * r.h) / 10000).reduce((s, v) => s + v, 0);
  assert.ok(Math.abs(footprint - a.coveredM2) < 0.01);
});

test('un muro abierto no forma ambiente y las puertas no juntan ambientes', () => {
  const { h, l } = sampleHouse();
  removeWall(l, l.walls[3].id); // se abre el costado derecho
  assert.equal(analyzeLevel(l).rooms.length, 1); // solo queda cerrado el de la izquierda
  const { h: h2, l: l2 } = sampleHouse();
  placeOpening(h2, l2, l2.walls[4].id, 300, 'door');
  assert.equal(analyzeLevel(l2).rooms.length, 2);
  void h;
});

test('los rótulos nombran el ambiente que los contiene', () => {
  const { l } = sampleHouse();
  l.labels.push({ id: 't1', x: 650, y: 300, text: 'Cocina' }, { id: 't2', x: 200, y: 300, text: 'Living' });
  const names = analyzeLevel(l).rooms.map((r) => r.name).sort();
  assert.deepEqual(names, ['Cocina', 'Living']);
});

test('un ambiente en L se detecta como no rectangular y su rótulo cae dentro', () => {
  const h = newHouse();
  const l = h.levels[0];
  const pts = [[0, 0], [600, 0], [600, 300], [300, 300], [300, 500], [0, 500]];
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length];
    addWall(h, l, { x1: p[0], y1: p[1], x2: q[0], y2: q[1], thick: 15 });
  });
  const a = analyzeLevel(l);
  assert.equal(a.rooms.length, 1);
  assert.equal(a.rooms[0].rect, false);
  assert.ok(a.footprint.length >= 2);
});

test('las aberturas no se pisan, respetan los bordes y se pueden deslizar', () => {
  const { h, l } = sampleHouse();
  const wall = l.walls[0];
  const d = placeOpening(h, l, wall.id, 200, 'door');
  assert.ok(d && d.pos >= 10 && d.width === 80);
  assert.equal(placeOpening(h, l, wall.id, 210, 'window'), null);
  const w = placeOpening(h, l, wall.id, 500, 'window');
  assert.ok(w);
  assert.equal(slideOpening(l, w.id, 210), false);
  assert.equal(slideOpening(l, w.id, 600), true);
  assert.equal(placeOpening(h, l, wall.id, 0, 'window').pos, 10); // pegada al borde, con margen
});

test('mover un muro arrastra a los perpendiculares que nacen en él', () => {
  const { l } = sampleHouse();
  const tabique = l.walls[4];
  assert.equal(moveWall(l, tabique.id, 100), true);
  assert.equal(tabique.x1, 600);
  assert.equal(tabique.x2, 600);
  // los muros de arriba y abajo no nacen en él: no cambian
  assert.equal(l.walls[0].x2, 800);
  // los costados sí: mover el muro exterior derecho acorta/alarga los horizontales
  const right = l.walls[3];
  moveWall(l, right.id, -100);
  assert.equal(l.walls[0].x2, 700);
  assert.equal(l.walls[1].x2, 700);
});

test('setWallLength respeta las aberturas', () => {
  const { h, l } = sampleHouse();
  const wall = l.walls[0];
  placeOpening(h, l, wall.id, 700, 'window');
  assert.equal(setWallLength(l, wall.id, 500), false);
  assert.equal(setWallLength(l, wall.id, 900), true);
  assert.equal(wallLength(wall), 900);
});

test('sanitizeHouse y el archivo descartan datos inválidos y mantienen los válidos', () => {
  const { h, l } = sampleHouse();
  placeOpening(h, l, l.walls[0].id, 200, 'door');
  l.labels.push({ id: 't9', x: 100, y: 100, text: 'Hall' });
  const back = houseFromFileText(houseToFileText(h));
  assert.equal(back.levels[0].walls.length, 5);
  assert.equal(back.levels[0].openings.length, 1);
  assert.equal(back.levels[0].labels[0].text, 'Hall');
  const dirty = sanitizeHouse({
    levels: [{
      walls: [{ x1: 0, y1: 0, x2: 300, y2: 40, thick: 15 }, { x1: 0, y1: 0, x2: 300, y2: 0, thick: 999 }, { x1: 0, y1: 0, x2: 300, y2: 0, thick: 15, id: 'w1' }],
      openings: [{ wall: 'w1', pos: 280, width: 80, type: 'door' }, { wall: 'nada', pos: 0, width: 80, type: 'door' }],
    }],
  });
  assert.equal(dirty.levels[0].walls.length, 1);
  assert.equal(dirty.levels[0].openings.length, 0);
  assert.equal(sanitizeHouse(null), null);
  assert.equal(houseFromFileText('{"format":"otra"}'), null);
  assert.equal(houseFromFileText('no es json'), null);
});

test('rendimiento: una casa de 30 × 20 m con 20 ambientes se analiza en una fracción de segundo', () => {
  const h = newHouse();
  const l = h.levels[0];
  const W = 3000, H = 2000;
  addWall(h, l, { x1: 0, y1: 0, x2: W, y2: 0, thick: 30 });
  addWall(h, l, { x1: 0, y1: H, x2: W, y2: H, thick: 30 });
  addWall(h, l, { x1: 0, y1: 0, x2: 0, y2: H, thick: 30 });
  addWall(h, l, { x1: W, y1: 0, x2: W, y2: H, thick: 30 });
  for (let i = 1; i < 5; i++) addWall(h, l, { x1: i * 600, y1: 0, x2: i * 600, y2: H, thick: 15 });
  for (let j = 1; j < 4; j++) addWall(h, l, { x1: 0, y1: j * 500, x2: W, y2: j * 500, thick: 15 });
  const t0 = performance.now();
  const a = analyzeLevel(l);
  const ms = performance.now() - t0;
  assert.equal(a.rooms.length, 20);
  console.log(`   análisis de 30×20 m con 20 ambientes: ${ms.toFixed(0)} ms`);
  assert.ok(ms < 800, `tardó ${ms} ms`);
});

/* ---------- 3D y exportación de la casa ---------- */

import { renderHouseIso } from '../app/house/iso.js';
import { buildHouseDrawing } from '../app/house/export.js';
import { toPdf } from '../app/export/pdf.js';
import { toDxf } from '../app/export/dxf.js';
import { newLevel, elevationOf } from '../app/house/model.js';

test('la vista 3D de una casa con dos niveles se genera en las 4 orientaciones', () => {
  const { h, l } = sampleHouse();
  placeOpening(h, l, l.walls[0].id, 200, 'door');
  placeOpening(h, l, l.walls[1].id, 400, 'window');
  const up = newLevel(h, 'Planta alta');
  h.levels.push(up);
  addWall(h, up, { x1: 0, y1: 0, x2: 800, y2: 0, thick: 30 });
  addWall(h, up, { x1: 0, y1: 0, x2: 0, y2: 300, thick: 30 });
  assert.equal(elevationOf(h, 1), 260);
  for (let rot = 0; rot < 4; rot++) {
    const svg = renderHouseIso({ house: h, rot });
    assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'));
    assert.ok(!svg.includes('NaN') && !svg.includes('Infinity'), `vista ${rot}`);
    assert.ok((svg.match(/<polygon/g) || []).length > 30);
  }
  assert.equal(renderHouseIso({ house: newHouse() }), '');
});

test('el plano de la casa se exporta a PDF y DXF válidos, con muros, aberturas y ambientes', () => {
  const { h, l } = sampleHouse();
  placeOpening(h, l, l.walls[0].id, 200, 'door');
  placeOpening(h, l, l.walls[1].id, 400, 'window');
  l.labels.push({ id: 't1', x: 200, y: 300, text: 'Estar' });
  const a = analyzeLevel(l);
  const d = buildHouseDrawing({ level: l, analysis: a });
  assert.equal(d.entities.filter((e) => e.layer === 'PAREDES').length, 5);
  assert.ok(d.entities.some((e) => e.kind === 'text' && e.text === 'Estar'));
  assert.ok(d.entities.some((e) => e.layer === 'ABERTURAS'));
  const pdf = toPdf(d);
  assert.ok(pdf.startsWith('%PDF-1.4') && pdf.endsWith('%%EOF\n'));
  assert.doesNotMatch(pdf, /[^\x20-\x7e\r\n]/);
  const start = Number(pdf.match(/startxref\n(\d+)\n/)[1]);
  const offsets = [...pdf.slice(start).matchAll(/(\d{10}) 00000 n /g)].map((m) => Number(m[1]));
  offsets.forEach((o, i) => assert.equal(pdf.slice(o, o + `${i + 1} 0 obj`.length), `${i + 1} 0 obj`));
  assert.match(pdf, /Escala 1:\d+/);
  const dxf = toDxf(d);
  assert.equal((dxf.match(/\r\nPOLYLINE\r\n/g) || []).length, (dxf.match(/\r\nSEQEND\r\n/g) || []).length);
  assert.doesNotMatch(dxf, /[^\x20-\x7e\r\n]/);
});
