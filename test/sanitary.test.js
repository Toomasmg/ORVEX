import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newHouse, addWall, newLevel, sanitizeHouse, houseToFileText, houseFromFileText, THICK } from '../app/house/model.js';
import { analyzeLevel } from '../app/house/rooms.js';
import { addPoint, removePoint, movePoint, snapPosition, wallFaceNormal } from '../app/installations/sanitary/model.js';
import { routeNet } from '../app/installations/sanitary/route.js';
import { computeSanitary } from '../app/installations/sanitary/compute.js';
import { checkSanitary } from '../app/installations/sanitary/check.js';
import { sanitarySvg } from '../app/installations/sanitary/render.js';
import { buildHouseDrawing } from '../app/house/export.js';
import { toPdf } from '../app/export/pdf.js';
import { toDxf } from '../app/export/dxf.js';

// Casa de 8 × 6 m: 'Baño' (izquierda, 3 m) y 'Cocina' (derecha).
function house() {
  const h = newHouse();
  const l = h.levels[0];
  for (const w of [[0, 0, 800, 0], [0, 600, 800, 600], [0, 0, 0, 600], [800, 0, 800, 600]]) addWall(h, l, { x1: w[0], y1: w[1], x2: w[2], y2: w[3], thick: THICK.exterior });
  addWall(h, l, { x1: 300, y1: 0, x2: 300, y2: 600, thick: THICK.interior });
  l.labels.push({ id: 't1', x: 150, y: 300, text: 'Baño' }, { id: 't2', x: 550, y: 300, text: 'Cocina' });
  return { h, l };
}
const analyses = (h) => h.levels.map((l) => analyzeLevel(l));

test('los artefactos de pared se apoyan en el muro y los únicos se reemplazan', () => {
  const { h, l } = house();
  assert.deepEqual(snapPosition(l, 'inodoro', 100, 40), { x: 100, y: 15 });
  assert.deepEqual(snapPosition(l, 'ducha', 100, 40), { x: 100, y: 40 }); // la ducha queda donde se puso
  assert.deepEqual(wallFaceNormal(l, { x: 100, y: 15 }), [0, 1]);
  assert.equal(wallFaceNormal(l, { x: 100, y: 200 }), null);
  addPoint(h, l, { type: 'camara', x: 100, y: 300 });
  addPoint(h, l, { type: 'camara', x: 200, y: 300 });
  assert.equal(l.sanitary.points.filter((p) => p.type === 'camara').length, 1);
  const w = addPoint(h, l, { type: 'lavatorio', x: 100, y: 40 });
  movePoint(l, w.id, 250, 590);
  assert.deepEqual([w.x, w.y], [250, 585]);
  removePoint(l, w.id);
  assert.equal(l.sanitary.points.length, 1);
});

test('cada red sale de su fuente: agua fría de la entrada, caliente del calefón, cloaca hacia la cámara', () => {
  const { h, l } = house();
  const add = (type, x, y) => addPoint(h, l, { type, x, y });
  add('entrada', 15, 100); add('calentador', 100, 15); add('camara', 15, 500);
  add('inodoro', 60, 15); add('lavatorio', 200, 15); add('ducha', 250, 100);
  const fria = routeNet(l, 'fria'), caliente = routeNet(l, 'caliente'), cloaca = routeNet(l, 'cloaca');
  assert.equal(fria.segments.length, 4); // inodoro, lavatorio, ducha y calefón
  assert.equal(caliente.segments.length, 2); // lavatorio y ducha
  assert.equal(cloaca.segments.length, 3);
  assert.ok(cloaca.segments.every((s) => s.run >= s.length));
  for (const r of [fria, caliente, cloaca]) for (const s of r.segments) for (let i = 1; i < s.path.length; i++) assert.ok(s.path[i][0] === s.path[i - 1][0] || s.path[i][1] === s.path[i - 1][1]);
  const c = computeSanitary(h);
  assert.equal(c.counts.inodoro, 1);
  assert.ok(c.pipes.some((p) => p.net === 'cloaca' && p.diameter === 110));
  assert.ok(c.pipes.some((p) => p.net === 'fria') && c.pipes.some((p) => p.net === 'caliente'));
  assert.ok(c.elbows > 0 && c.unrouted.length === 0);
});

test('sin fuente no se inventan cañerías, y se avisa', () => {
  const { h, l } = house();
  addPoint(h, l, { type: 'lavatorio', x: 100, y: 15 });
  const c = computeSanitary(h);
  assert.equal(c.pipes.length, 0);
  assert.deepEqual(c.unrouted.sort(), ['caliente', 'cloaca', 'fria']);
  const msgs = checkSanitary(h, analyses(h)).map((m) => m.text);
  assert.ok(msgs.some((t) => /Falta la entrada de agua/.test(t)));
  assert.ok(msgs.some((t) => /no hay calefón/.test(t)));
  assert.ok(msgs.some((t) => /Falta la cámara/.test(t)));
});

test('la revisión pide lo que falta en baño y cocina, y avisa de recorridos largos', () => {
  const { h, l } = house();
  addPoint(h, l, { type: 'camara', x: 790, y: 590 });
  addPoint(h, l, { type: 'lavatorio', x: 100, y: 15 }); // en el baño
  const msgs = () => checkSanitary(h, analyses(h)).map((m) => m.text);
  assert.ok(msgs().some((t) => /Baño no tiene inodoro, ducha o bañera/.test(t)));
  assert.ok(msgs().some((t) => /Cocina no tiene pileta/.test(t)));
  assert.ok(msgs().some((t) => /Lavatorio.*de la cámara/.test(t))); // a más de 12 m
  addPoint(h, l, { type: 'inodoro', x: 60, y: 15 });
  addPoint(h, l, { type: 'ducha', x: 200, y: 100 });
  addPoint(h, l, { type: 'pileta', x: 550, y: 15 });
  assert.ok(!msgs().some((t) => /Baño no tiene|Cocina no tiene/.test(t)));
  assert.match(checkSanitary(newHouse(), [analyzeLevel(newLevel(newHouse()))])[0].text, /Todavía no hay artefactos/);
});

test('la capa sanitaria se guarda, se abre y se sanea', () => {
  const { h, l } = house();
  addPoint(h, l, { type: 'camara', x: 100, y: 100 });
  addPoint(h, l, { type: 'inodoro', x: 60, y: 15 });
  const back = houseFromFileText(houseToFileText(h));
  assert.equal(back.levels[0].sanitary.points.length, 2);
  const bad = sanitizeHouse({ levels: [{ sanitary: { points: [{ type: 'camara', x: 1, y: 1 }, { type: 'camara', x: 2, y: 2 }, { type: 'rayo', x: 1, y: 1 }, { type: 'ducha', x: 'a', y: 1 }] } }] });
  assert.equal(bad.levels[0].sanitary.points.length, 1);
  assert.ok(houseFromFileText(houseToFileText({ seq: 0, levels: [{ id: 'n1', name: 'Vieja', height: 260, walls: [], openings: [], labels: [] }] })).levels[0].sanitary);
});

test('el plano sanitario se dibuja y exporta a PDF y DXF válidos', () => {
  const { h, l } = house();
  for (const [type, x, y] of [['entrada', 15, 100], ['calentador', 100, 15], ['camara', 15, 500], ['inodoro', 60, 15], ['lavatorio', 200, 15], ['ducha', 250, 100], ['banera', 285, 400], ['pileta', 550, 15], ['lavarropas', 500, 585], ['lavadero', 700, 585], ['canilla', 785, 300], ['bidet', 150, 15]]) addPoint(h, l, { type, x, y });
  const svg = sanitarySvg({ level: l, px: 1, sel: new Set([l.sanitary.points[0].id]), ghost: { type: 'inodoro', x: 100, y: 15 } });
  assert.ok(svg.includes('data-e=') && !svg.includes('NaN'));
  const d = buildHouseDrawing({ level: l, analysis: analyzeLevel(l), mode: 'sanitario', house: h });
  for (const layer of ['SAN_ARTEFACTOS', 'SAN_AGUA_FRIA', 'SAN_AGUA_CALIENTE', 'SAN_CLOACA']) assert.ok(d.entities.some((e) => e.layer === layer), layer);
  const pdf = toPdf(d), dxf = toDxf(d);
  assert.ok(pdf.startsWith('%PDF-1.4') && pdf.endsWith('%%EOF\n'));
  assert.doesNotMatch(pdf, /[^\x20-\x7e\r\n]|NaN/);
  assert.doesNotMatch(dxf, /[^\x20-\x7e\r\n]|NaN/);
  assert.match(dxf, /SAN_CLOACA/);
});

test('el registro de instalaciones ofrece la misma interfaz en todas las capas', async () => {
  const { INSTALLATIONS } = await import('../app/installations/registry.js');
  const h = house().h;
  for (const [key, layer] of Object.entries(INSTALLATIONS)) {
    for (const fn of ['points', 'add', 'move', 'remove', 'snap', 'overlay', 'icon']) assert.equal(typeof layer[fn], 'function', `${key}.${fn}`);
    for (const tool of Object.values(layer.toolKeys)) assert.ok(layer.types[tool] || layer.extraTools.some((t) => t.tool === tool), `${key}: atajo a ${tool}`);
    for (const type of Object.keys(layer.types)) assert.ok(layer.hints[type], `${key}: falta la ayuda de ${type}`);
    const p = layer.add(h, h.levels[0], { type: Object.keys(layer.types)[0], x: 100, y: 100 });
    assert.ok(layer.points(h.levels[0]).some((q) => q.id === p.id));
    assert.equal(typeof layer.overlay({ level: h.levels[0], px: 1 }), 'string');
  }
});
