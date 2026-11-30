import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generate } from '../app/engine/index.js';
import { buildDrawing, ascii, LAYERS } from '../app/export/drawing.js';
import { toDxf } from '../app/export/dxf.js';
import { toPdf, choosePage } from '../app/export/pdf.js';
import { interpretRequest } from '../app/intent.js';
import { validateConfig } from '../app/engine/index.js';

const cfg = {
  use: 'dormitorio', main: 'cama2', extras: ['mesaLuz', 'placard'], style: 'nordico',
  room: { w: 420, l: 360, columns: [{ x: 0, y: 150, w: 40, l: 40 }] },
  openings: [{ type: 'door', wall: 'S', pos: 30, width: 80 }, { type: 'window', wall: 'N', pos: 130, width: 160 }],
};
const variant = generate(cfg).variants[0];
const drawing = buildDrawing({ room: cfg.room, openings: cfg.openings, variant });

test('el dibujo trae paredes, aberturas, muebles y cotas en capas conocidas', () => {
  const layers = new Set(drawing.entities.map((e) => e.layer));
  for (const l of ['PAREDES', 'COLUMNAS', 'ABERTURAS', 'MUEBLES', 'COTAS', 'TEXTOS']) assert.ok(layers.has(l), l);
  for (const l of layers) assert.ok(LAYERS[l], `capa sin estilo: ${l}`);
  assert.equal(drawing.entities.filter((e) => e.layer === 'MUEBLES' && e.fill).length, variant.placed.length);
});

test('ascii() quita tildes y símbolos', () => {
  assert.equal(ascii('Sofá 3 cuerpos · 2×1 m² ñandú'), 'Sofa 3 cuerpos - 2x1 m2 nandu');
});

test('DXF: secciones balanceadas, capas declaradas y solo ASCII', () => {
  const dxf = toDxf(drawing);
  assert.match(dxf, /^999\r\n/);
  assert.ok(dxf.endsWith('0\r\nEOF\r\n'));
  assert.equal((dxf.match(/\r\nSECTION\r\n/g) || []).length, (dxf.match(/\r\nENDSEC\r\n/g) || []).length);
  const polylines = (dxf.match(/\r\nPOLYLINE\r\n/g) || []).length;
  assert.equal(polylines, (dxf.match(/\r\nSEQEND\r\n/g) || []).length);
  assert.equal(polylines, drawing.entities.filter((e) => e.kind === 'poly').length);
  for (const name of Object.keys(LAYERS)) assert.ok(dxf.includes(`\r\n2\r\n${name}\r\n70\r\n0\r\n`), `capa ${name}`);
  assert.doesNotMatch(dxf, /[^\x20-\x7e\r\n]/);
  // la pared de arriba (y = 0) y la de abajo (y = -360 con el eje hacia arriba)
  assert.ok(dxf.includes('20\r\n-360.000\r\n'));
});

test('PDF: estructura válida, xref exacta y la escala elegida entra en la hoja', () => {
  const pdf = toPdf(drawing);
  assert.ok(pdf.startsWith('%PDF-1.4\n') && pdf.endsWith('%%EOF\n'));
  assert.doesNotMatch(pdf, /[^\x20-\x7e\r\n]/);
  const start = Number(pdf.match(/startxref\n(\d+)\n/)[1]);
  assert.equal(pdf.slice(start, start + 4), 'xref');
  const offsets = [...pdf.slice(start).matchAll(/(\d{10}) 00000 n /g)].map((m) => Number(m[1]));
  assert.equal(offsets.length, 6);
  offsets.forEach((o, i) => assert.equal(pdf.slice(o, o + `${i + 1} 0 obj`.length), `${i + 1} 0 obj`));
  const len = Number(pdf.match(/<<\/Length (\d+)>>/)[1]);
  const body = pdf.slice(pdf.indexOf('stream\n') + 7, pdf.indexOf('endstream'));
  assert.equal(body.length, len);
  assert.match(pdf, /Escala 1:\d+/);
});

test('choosePage da la escala más grande que entra y cambia de papel cuando hace falta', () => {
  const small = choosePage(drawing.bounds);
  assert.equal(small.paper, 'A4');
  assert.ok(small.scale <= 50);
  const wCm = drawing.bounds.maxX - drawing.bounds.minX;
  assert.ok(wCm * small.k <= small.pw);
  const big = choosePage({ minX: -80, minY: -80, maxX: 1220, maxY: 1220 });
  assert.notEqual(`${big.paper}${big.scale}`, `${small.paper}${small.scale}`);
  assert.ok((1300) * big.k <= Math.max(big.pw, big.ph));
});

/* ---------- Pedido en texto ---------- */

test('interpretRequest entiende ambiente, medidas, mueble principal y extras', () => {
  const r = interpretRequest('Quiero un dormitorio de 3,5 x 3 con cama de 2 plazas, placard corredizo y cuna');
  assert.equal(r.cfg.use, 'dormitorio');
  assert.deepEqual(r.cfg.room, { w: 350, l: 300 });
  assert.equal(r.cfg.main, 'cama2');
  assert.ok(r.cfg.extras.includes('cuna') && r.cfg.extras.includes('placardCorredizo'));
  assert.ok(!r.cfg.extras.includes('placard'));
  assert.equal(validateConfig(r.cfg).length, 0);
});

test('interpretRequest: superficie, "sin", comedor por personas y forma de L', () => {
  const area = interpretRequest('living de 20 m2 con sofá en L y biblioteca');
  assert.equal(area.cfg.main, 'sofaL');
  assert.ok(area.cfg.extras.includes('biblioteca'));
  assert.ok(Math.abs(area.cfg.room.w * area.cfg.room.l / 10000 - 20) < 1);

  const sin = interpretRequest('dormitorio 4x3 sin placard y sin mesas de luz');
  assert.ok(!sin.cfg.extras.includes('placard') && !sin.cfg.extras.includes('mesaLuz'));

  assert.equal(interpretRequest('comedor de 4 x 3 para 8 personas').cfg.main, 'mesa8');
  assert.equal(interpretRequest('comedor de 4 x 3').cfg.main, 'mesa4');

  const l = interpretRequest('living en forma de L de 5 x 4');
  assert.ok(l.cfg.room.notch);
  assert.equal(validateConfig(l.cfg).length, 0);
});

test('interpretRequest pide aclarar cuando no entiende', () => {
  assert.equal(interpretRequest('hola').cfg, null);
  assert.equal(interpretRequest('').cfg, null);
  const sinMedidas = interpretRequest('un baño con bañera y bidet');
  assert.equal(sinMedidas.cfg.main, 'banera');
  assert.ok(sinMedidas.notes.some((n) => /medidas/.test(n)));
});
