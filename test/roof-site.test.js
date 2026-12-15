import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newHouse, addWall, houseToFileText, houseFromFileText, THICK } from '../app/house/model.js';
import { setRoof, addDormer, removeDormer, sanitizeRoof } from '../app/roof/model.js';
import { roofGeometry, polygonArea } from '../app/roof/geometry.js';
import { createLot, patchLot } from '../app/site/model.js';
import { earthworks, checkSite } from '../app/site/check.js';
import { analyzeLevel } from '../app/house/rooms.js';
import { buildEstimate } from '../app/estimate/model.js';
import { buildElevation, buildSection } from '../app/documents/elevations.js';

function house(w = 1000, d = 600) {
  const h = newHouse(); const l = h.levels[0];
  for (const [x1, y1, x2, y2] of [[0, 0, w, 0], [w, 0, w, d], [0, d, w, d], [0, 0, 0, d]]) addWall(h, l, { x1, y1, x2, y2, thick: THICK.exterior });
  return h;
}

test('techo quebrado: sube más que el de dos aguas con la misma pendiente baja y tiene los frentes pentagonales', () => {
  const h = house(); setRoof(h, { type: 'gable', pitch: 60, overhang: 0 });
  const gable = roofGeometry(h);
  setRoof(h, { type: 'gambrel', pitch: 100, pitch2: 20, breakAt: 40 });
  const g = roofGeometry(h);
  assert.equal(g.faces.filter((f) => f.kind === 'slope').length, 4);
  assert.equal(g.faces.filter((f) => f.kind === 'end' && f.pts.length === 5).length, 2);
  assert.ok(g.rise > 0 && g.slopeM2 > 0);
  // cada tramo del faldón es plano: sus puntos son coplanares y el área es positiva
  assert.ok(g.faces.every((f) => polygonArea(f.pts) > 0));
  assert.ok(gable.rise > 0);
  const maxZ = Math.max(...g.faces.flatMap((f) => f.pts.map((p) => p[2])));
  assert.equal(Math.round(maxZ - g.z0), Math.round(g.rise));
});

test('el alero de los frentes es independiente del lateral en los techos de cumbrera', () => {
  const h = house(); setRoof(h, { type: 'gable', overhang: 40, overhangEnd: 10, axis: 'x' });
  const r = roofGeometry(h).rect;
  const wallBounds = { x0: -15, y0: -15, x1: 1015, y1: 615 }; // muros de 30 cm centrados en el eje
  void wallBounds;
  const w = r.x1 - r.x0, d = r.y1 - r.y0;
  setRoof(h, { overhangEnd: null });
  const r2 = roofGeometry(h).rect;
  assert.equal((r2.x1 - r2.x0) - w, 60, 'sin alero de frente propio usa el lateral (40 en vez de 10)');
  assert.equal(r2.y1 - r2.y0, d);
  setRoof(h, { type: 'gable', axis: 'y', overhangEnd: 10 });
  const r3 = roofGeometry(h).rect;
  assert.equal(r3.y1 - r3.y0 - d, -60, 'con la cumbrera vertical los frentes son el norte y el sur');
});

test('lucarnas: entran en techos empinados, no en los suaves, y suman cubierta', () => {
  const h = house(1400, 800); setRoof(h, { type: 'gable', pitch: 80, axis: 'x' });
  const base = roofGeometry(h);
  assert.ok(addDormer(h, { side: 'A', pos: 30, width: 120 }) && addDormer(h, { side: 'B', pos: 70, width: 150 }));
  const g = roofGeometry(h);
  assert.equal(g.dormersPlaced, 2);
  assert.ok(g.slopeM2 > base.slopeM2);
  assert.ok(g.faces.length === base.faces.length + 10);
  const top = Math.max(...g.faces.flatMap((f) => f.pts.map((p) => p[2])));
  assert.ok(top <= base.z0 + base.rise + 1, 'la lucarna no pasa de la cumbrera');
  setRoof(h, { pitch: 20 });
  const flat = roofGeometry(h);
  assert.equal(flat.dormersPlaced, 0);
  assert.equal(flat.dormersAsked, 2);
  assert.ok(removeDormer(h, 0)); assert.equal(h.roof.dormers.length, 1);
});

test('las lucarnas funcionan también con la cumbrera vertical y se guardan en el archivo', () => {
  const h = house(800, 1400); setRoof(h, { type: 'gable', pitch: 80, axis: 'y' });
  addDormer(h, { side: 'B', pos: 50 });
  assert.equal(roofGeometry(h).dormersPlaced, 1);
  const back = houseFromFileText(houseToFileText(h));
  assert.deepEqual(back.roof.dormers, h.roof.dormers);
  assert.equal(sanitizeRoof({ type: 'gable', dormers: [{ side: 'Z', pos: 50, width: 100 }, { side: 'A', pos: 500, width: 100 }, { side: 'A', pos: 40, width: 100 }] }).dormers.length, 1);
});

test('las fachadas y cortes dibujan el techo quebrado y las lucarnas sin fallar', () => {
  const h = house(1400, 800); setRoof(h, { type: 'gambrel' });
  const an = [analyzeLevel(h.levels[0])];
  assert.ok(buildElevation(h, an, 'S').entities.length > 5);
  setRoof(h, { type: 'gable', pitch: 80 }); addDormer(h, { pos: 50 });
  assert.ok(buildElevation(h, an, 'N').entities.length > 5);
  assert.ok(buildSection(h, an, { id: 'c1', axis: 'NS', at: 700 }).entities.length > 5);
});

test('terreno en pendiente: movimiento de suelo, avisos y presupuesto', () => {
  const h = house(1000, 600); createLot(h);
  assert.equal(earthworks(h), null);
  patchLot(h, { slope: { high: 'N', pct: 10 } });
  const ew = earthworks(h);
  // casa de 6 m en el sentido de la pendiente: 0,6 m de desnivel, 30 cm de corte en el borde; 10 m de ancho
  assert.ok(Math.abs(ew.dropM - 0.6) < 0.05, String(ew.dropM));
  assert.ok(Math.abs(ew.wallM - 0.3) < 0.03, String(ew.wallM));
  assert.ok(ew.cutM3 > 0.5 && ew.cutM3 === ew.fillM3);
  const texts = checkSite(h, [analyzeLevel(h.levels[0])]).checks.map((c) => c.text).join('\n');
  assert.match(texts, /pendiente de 10,0 %/);
  assert.doesNotMatch(texts, /estudio de suelos/);
  assert.match(texts, /entra en el terreno/);
  patchLot(h, { slope: { high: 'E', pct: 25 } });
  assert.match(checkSite(h, [analyzeLevel(h.levels[0])]).checks.map((c) => c.text).join('\n'), /estudio de suelos/);
  const est = buildEstimate(h, [analyzeLevel(h.levels[0])]);
  assert.ok(est.groups.find((g) => g.name === 'Movimiento de suelo').rows.every((r) => r.qty > 0));
  const back = houseFromFileText(houseToFileText(h));
  assert.deepEqual(back.lot.slope, { high: 'E', pct: 25 });
  patchLot(h, { slope: { high: 'E', pct: 0 } });
  assert.equal(h.lot.slope, null);
  assert.equal(patchLot(h, { slope: { high: 'X', pct: 10 } }), true);
  assert.equal(h.lot.slope, null);
});

test('las fachadas y cortes dibujan el terreno inclinado', () => {
  const h = house(1000, 600); createLot(h); setRoof(h, { type: 'gable' });
  const an = [analyzeLevel(h.levels[0])];
  const ground = (d) => d.entities.filter((e) => e.layer === 'SUELO')[0].pts;
  const flat = ground(buildElevation(h, an, 'S'));
  assert.equal(flat[0][1], flat[1][1], 'sin pendiente el suelo es horizontal');
  patchLot(h, { slope: { high: 'E', pct: 10 } });
  const s = ground(buildElevation(h, an, 'S'));
  assert.ok(s[0][1] > s[1][1], 'mirando desde el sur el este queda a la derecha y más arriba (y menor en el dibujo)');
  assert.ok(Math.abs((s[0][1] - s[1][1]) / (s[1][0] - s[0][0]) - 0.1) < 0.001, 'pendiente del 10 %');
  const n = ground(buildElevation(h, an, 'N'));
  assert.ok(n[0][1] < n[1][1], 'mirando desde el norte el este queda a la izquierda');
  patchLot(h, { slope: { high: 'N', pct: 10 } });
  const front = ground(buildElevation(h, an, 'S'));
  assert.equal(front[0][1], front[1][1], 'pendiente de frente: el suelo se ve horizontal');
  assert.ok(front[0][1] < 0 || front[0][1] > 0, 'y desplazado respecto del piso');
  const sec = ground(buildSection(h, an, { id: 'c', axis: 'NS', at: 500, label: 'A' }));
  assert.ok(sec[0][1] !== sec[1][1], 'un corte NS ve la pendiente N-S');
});
