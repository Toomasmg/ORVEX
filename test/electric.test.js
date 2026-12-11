import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  newHouse, addWall, placeOpening, addStair, rotateStair, sanitizeHouse, houseToFileText, houseFromFileText, THICK,
} from '../app/house/model.js';
import { analyzeLevel } from '../app/house/rooms.js';
import { addPoint, removePoint, movePoint, assignCircuit, snapToWall } from '../app/installations/electric/model.js';
import { routeLevel } from '../app/installations/electric/route.js';
import { computeElectric } from '../app/installations/electric/compute.js';
import { checkElectric, gradeFor } from '../app/installations/electric/check.js';
import { electricSvg } from '../app/installations/electric/render.js';
import { buildHouseDrawing } from '../app/house/export.js';
import { renderHouseIso } from '../app/house/iso.js';
import { toPdf } from '../app/export/pdf.js';
import { toDxf } from '../app/export/dxf.js';

// Casa de 8 × 6 m con un tabique a los 5 m (dos ambientes: 'Living' a la izquierda, 'Cocina' a la derecha).
function house() {
  const h = newHouse();
  const l = h.levels[0];
  for (const w of [[0, 0, 800, 0], [0, 600, 800, 600], [0, 0, 0, 600], [800, 0, 800, 600]]) addWall(h, l, { x1: w[0], y1: w[1], x2: w[2], y2: w[3], thick: THICK.exterior });
  addWall(h, l, { x1: 500, y1: 0, x2: 500, y2: 600, thick: THICK.interior });
  l.labels.push({ id: 't1', x: 250, y: 300, text: 'Living' }, { id: 't2', x: 650, y: 300, text: 'Cocina' });
  return { h, l };
}

test('las escaleras se crean, giran y sobreviven a guardar y abrir', () => {
  const { h, l } = house();
  const s = addStair(h, l, { x: 100, y: 100 });
  assert.deepEqual([s.w, s.h, s.dir], [90, 270, 'N']);
  rotateStair(l, s.id);
  assert.deepEqual([s.w, s.h, s.dir], [270, 90, 'E']);
  const back = houseFromFileText(houseToFileText(h));
  assert.equal(back.levels[0].stairs.length, 1);
  assert.equal(sanitizeHouse({ levels: [{ stairs: [{ x: 'x', y: 1, w: 1, h: 1 }] }] }).levels[0].stairs.length, 0);
});

test('los puntos eléctricos arman circuitos solos y respetan el máximo por circuito', () => {
  const { h, l } = house();
  for (let i = 0; i < 16; i++) addPoint(h, l, { type: 'luz', x: 100 + i * 10, y: 300 });
  const e = l.electric;
  assert.equal(e.circuits.filter((c) => c.kind === 'iluminacion').length, 2); // 15 + 1
  addPoint(h, l, { type: 'toma20', x: 100, y: 300 });
  addPoint(h, l, { type: 'toma20', x: 200, y: 300 });
  assert.equal(e.circuits.filter((c) => c.kind === 'especial').length, 2); // uno por toma de uso especial
  const t1 = addPoint(h, l, { type: 'tablero', x: 100, y: 10 });
  const t2 = addPoint(h, l, { type: 'tablero', x: 200, y: 10 });
  assert.equal(e.points.filter((p) => p.type === 'tablero').length, 1);
  assert.ok(t1 && t2.id !== t1.id);
  const last = e.points.find((p) => p.type === 'luz' && p.x === 100);
  assert.ok(assignCircuit(h, l, last.id, null)); // a un circuito nuevo
  assert.equal(e.circuits.filter((c) => c.kind === 'iluminacion').length, 3);
  assert.equal(assignCircuit(h, l, last.id, e.circuits.find((c) => c.kind === 'tomas')?.id ?? 'x'), false);
  for (const p of [...e.points]) removePoint(l, p.id);
  assert.equal(e.circuits.length, 0); // sin puntos no quedan circuitos
});

test('los tomas y llaves se pegan a la cara del muro más cercano', () => {
  const { l } = house();
  assert.deepEqual(snapToWall(l, 250, 22), { x: 250, y: 15 }); // muro N: eje 0, cara interior en y=15
  assert.deepEqual(snapToWall(l, 250, 575), { x: 250, y: 585 });
  assert.deepEqual(snapToWall(l, 492, 300), { x: 492.5, y: 300 }); // tabique de 15 cm en x=500
  assert.deepEqual(snapToWall(l, 400, 300), { x: 400, y: 300 }); // lejos de todo: solo grilla
});

test('el recorrido y el cómputo salen del tablero y no inventan cable si falta el tablero', () => {
  const { h, l } = house();
  addPoint(h, l, { type: 'luz', x: 300, y: 300 });
  addPoint(h, l, { type: 'toma', x: 100, y: 15 });
  let c = computeElectric(h);
  assert.equal(c.conduitM, 0);
  assert.ok(c.circuits.every((x) => !x.routed));
  addPoint(h, l, { type: 'tablero', x: 100, y: 15 });
  const routes = routeLevel(l);
  assert.equal(routes.length, 2);
  for (const r of routes) for (const path of r.paths) for (let i = 1; i < path.length; i++) assert.ok(path[i][0] === path[i - 1][0] || path[i][1] === path[i - 1][1], 'tramos rectos');
  c = computeElectric(h);
  assert.ok(c.conduitM > 0 && c.cable.length === 2);
  assert.deepEqual(c.cable.map((x) => x.section), [1.5, 2.5]);
  assert.equal(c.counts.luz, 1);
});

test('la revisión avisa de ambientes sin luz, sin tomas, sin llave y de circuitos faltantes', () => {
  const { h, l } = house();
  const analyses = () => h.levels.map((x) => analyzeLevel(x));
  assert.match(checkElectric(h, analyses())[0].text, /Todavía no hay puntos/);
  addPoint(h, l, { type: 'luz', x: 250, y: 300 });
  const msgs = () => checkElectric(h, analyses()).map((m) => m.text);
  assert.ok(msgs().some((t) => /Cocina.*no tiene boca de luz/.test(t)));
  assert.ok(msgs().some((t) => /Living.*no tiene tomacorrientes/.test(t)));
  assert.ok(msgs().some((t) => /Living.*ninguna llave/.test(t)));
  assert.ok(msgs().some((t) => /Falta el tablero/.test(t)));
  assert.ok(msgs().some((t) => /al menos 2 circuitos/.test(t))); // grado Mínimo (hasta 60 m²) pide 2: hay 1
  addPoint(h, l, { type: 'toma', x: 250, y: 15 }); // sobre la cara interior del muro norte, dentro del Living
  addPoint(h, l, { type: 'llave', x: 15, y: 100 });
  assert.ok(!msgs().some((t) => /Living.*(tomacorrientes|llave)/.test(t)));
  assert.ok(!msgs().some((t) => /al menos 2 circuitos/.test(t)));
  assert.equal(gradeFor(59).name, 'Mínimo');
  assert.equal(gradeFor(60.5).name, 'Medio');
  assert.equal(gradeFor(150).name, 'Elevado');
});

test('la capa eléctrica sobrevive a guardar y abrir, y los datos dañados se corrigen', () => {
  const { h, l } = house();
  addPoint(h, l, { type: 'luz', x: 250, y: 300 });
  addPoint(h, l, { type: 'tablero', x: 15, y: 100 });
  const back = houseFromFileText(houseToFileText(h));
  assert.equal(back.levels[0].electric.points.length, 2);
  assert.equal(back.levels[0].electric.circuits.length, 1);
  const bad = sanitizeHouse({ levels: [{ electric: { points: [{ type: 'luz', x: 1, y: 2, circuit: 'nope' }, { type: 'rayo', x: 1, y: 1 }, { type: 'tablero', x: 1, y: 1 }, { type: 'tablero', x: 2, y: 2 }], circuits: [{ kind: 'x' }] } }] });
  const e = bad.levels[0].electric;
  assert.equal(e.points.filter((p) => p.type === 'tablero').length, 1);
  assert.equal(e.points.length, 2);
  assert.ok(e.points.find((p) => p.type === 'luz').circuit); // se le asignó un circuito válido
  assert.ok(houseFromFileText(houseToFileText({ seq: 0, levels: [{ id: 'n1', name: 'Vieja', height: 260, walls: [], openings: [], labels: [] }] })).levels[0].electric);
});

test('el plano eléctrico y el de arquitectura se exportan a PDF y DXF válidos', () => {
  const { h, l } = house();
  placeOpening(h, l, l.walls[0].id, 300, 'door');
  addStair(h, l, { x: 100, y: 100 });
  addPoint(h, l, { type: 'tablero', x: 15, y: 100 });
  addPoint(h, l, { type: 'luz', x: 250, y: 300 });
  addPoint(h, l, { type: 'toma20', x: 250, y: 15 });
  const a = analyzeLevel(l);
  for (const mode of ['plano', 'electrico']) {
    const d = buildHouseDrawing({ level: l, analysis: a, mode, house: h });
    assert.ok(d.entities.some((e) => e.layer === 'ESCALERAS'));
    assert.equal(d.entities.some((e) => e.layer === 'ELEC_PUNTOS'), mode === 'electrico');
    assert.equal(d.entities.some((e) => e.layer === 'COTAS' && e.kind === 'text' && /^\d,\d\d m$/.test(e.text)), true);
    const pdf = toPdf(d), dxf = toDxf(d);
    assert.ok(pdf.startsWith('%PDF-1.4') && pdf.endsWith('%%EOF\n'));
    assert.doesNotMatch(pdf, /[^\x20-\x7e\r\n]/);
    assert.doesNotMatch(dxf, /[^\x20-\x7e\r\n]|NaN/);
    assert.doesNotMatch(pdf, /NaN/);
  }
  const svg = electricSvg({ level: l, px: 1 });
  assert.ok(svg.includes('data-e=') && !svg.includes('NaN'));
});

test('la escalera aparece en el 3D con sus escalones', () => {
  const { h, l } = house();
  const without = renderHouseIso({ house: h }).match(/<polygon/g).length;
  addStair(h, l, { x: 100, y: 100 });
  for (let rot = 0; rot < 4; rot++) assert.ok(!renderHouseIso({ house: h, rot }).includes('NaN'));
  assert.ok(renderHouseIso({ house: h }).match(/<polygon/g).length > without + 20);
});
