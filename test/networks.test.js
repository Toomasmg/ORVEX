import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newHouse, addWall, houseToFileText, houseFromFileText, THICK } from '../app/house/model.js';
import { analyzeLevel } from '../app/house/rooms.js';
import { INSTALLATIONS, NETWORKS } from '../app/installations/registry.js';
import { setRoof } from '../app/roof/model.js';
import { buildHouseDrawing } from '../app/house/export.js';
import { buildEstimate } from '../app/estimate/model.js';
import { listSheets, buildSheet } from '../app/documents/sheets.js';
import { toPdf } from '../app/export/pdf.js';
import { toDxf } from '../app/export/dxf.js';
import { moveItems, deleteItems, cloneItems } from '../app/house/edit.js';
import { renderHouse } from '../app/house/render.js';

const { gas: GAS, pluvial: PLUVIAL, heating: HEATING } = NETWORKS;
function house() {
  const h = newHouse(); const l = h.levels[0];
  for (const [x1, y1, x2, y2] of [[0, 0, 800, 0], [800, 0, 800, 600], [0, 600, 800, 600], [0, 0, 0, 600], [400, 0, 400, 600]]) addWall(h, l, { x1, y1, x2, y2, thick: x1 === 400 ? THICK.interior : THICK.exterior });
  l.labels.push({ id: 't1', x: 200, y: 300, text: 'Cocina' }, { id: 't2', x: 600, y: 300, text: 'Baño' });
  return { h, l, a: () => [analyzeLevel(l)] };
}

test('las tres capas nuevas se registran como capas editables del editor', () => {
  for (const k of ['gas', 'pluvial', 'heating']) {
    const api = INSTALLATIONS[k];
    assert.ok(api.points && api.add && api.move && api.remove && api.snap && api.overlay && api.icon, k);
    assert.ok(Object.keys(api.toolKeys).every((t) => Object.hasOwn(api.types, api.toolKeys[t])), `${k}: teclas`);
    assert.ok(Object.keys(api.types).every((t) => api.hints[t]), `${k}: ayudas`);
  }
});

test('gas: los puntos se apoyan en el muro, el medidor es único y el recorrido llega a cada artefacto', () => {
  const { h, l } = house();
  const m1 = GAS.add(h, l, { type: 'medidor', x: 300, y: -3 });
  const m2 = GAS.add(h, l, { type: 'medidor', x: 500, y: -3 });
  assert.equal(l.gas.points.filter((p) => p.type === 'medidor').length, 1);
  assert.notEqual(m1.id, m2.id);
  assert.equal(m2.y, -15, 'pegado a la cara exterior del muro norte');
  GAS.add(h, l, { type: 'cocina', x: 200, y: 20 });
  GAS.add(h, l, { type: 'calefon', x: 10, y: 300 });
  const c = GAS.compute(h);
  assert.equal(c.counts.cocina, 1);
  assert.ok(c.pipes.length && c.pipes.every((p) => p.m > 0 && [19, 25].includes(p.diameter)));
  assert.deepEqual(c.unrouted, []);
});

test('gas: avisa un calefón de tiro natural en el baño, la cocina fuera de la cocina y la falta de medidor', () => {
  const { h, l, a } = house();
  GAS.add(h, l, { type: 'calefon', x: 600, y: 300 }); // dentro del Baño
  GAS.add(h, l, { type: 'cocina', x: 600, y: 200 });
  const texts = GAS.check(h, a()).map((c) => c.text).join('\n');
  assert.match(texts, /calefón de tiro natural no puede ir en baño/);
  assert.match(texts, /debería estar en un ambiente llamado Cocina/);
  assert.match(texts, /Falta el medidor/);
  assert.match(texts, /gasista matriculado|ventilación/);
});

test('pluvial: sugiere bajadas según el techo y pide la cámara', () => {
  const { h, l, a } = house();
  setRoof(h, { type: 'gable', pitch: 30 });
  assert.match(PLUVIAL.check(h, a())[0].text, /al menos \d+ bajadas?/);
  PLUVIAL.add(h, l, { type: 'bajada', x: 0, y: 10 });
  const t = PLUVIAL.check(h, a()).map((c) => c.text).join('\n');
  assert.match(t, /Falta la cámara/);
  PLUVIAL.add(h, l, { type: 'camara', x: -100, y: 10 });
  PLUVIAL.add(h, l, { type: 'bajada', x: 800, y: 10 });
  PLUVIAL.add(h, l, { type: 'bajada', x: 800, y: 590 });
  PLUVIAL.add(h, l, { type: 'bajada', x: 0, y: 590 });
  const after = PLUVIAL.check(h, a()).map((c) => c.text).join('\n');
  assert.ok(!/Falta la cámara|para .* de cubierta/.test(after), after);
  assert.ok(PLUVIAL.compute(h).pipes.some((p) => p.diameter === 100));
});

test('calefacción: pide un radiador por ambiente y estima la potencia', () => {
  const { h, l, a } = house();
  l.labels.push({ id: 't3', x: 200, y: 100, text: 'Estar' });
  HEATING.add(h, l, { type: 'caldera', x: 10, y: 590 });
  const t = HEATING.check(h, a()).map((c) => c.text).join('\n');
  assert.match(t, /no tiene radiador: necesita unos \d+ W/);
  HEATING.add(h, l, { type: 'radiador', x: 200, y: 10 });
  HEATING.add(h, l, { type: 'radiador', x: 10, y: 300 });
  const c = HEATING.compute(h);
  assert.ok(c.pipes.some((p) => p.net === 'ida') && c.pipes.some((p) => p.net === 'retorno'));
  assert.match(HEATING.check(h, a()).map((x) => x.text).join('\n'), /radiadores? para unos/);
});

test('se pueden elegir, mover, copiar y borrar como cualquier punto de instalación', () => {
  const { h, l } = house();
  const p = GAS.add(h, l, { type: 'cocina', x: 200, y: 300 });
  const sel = [{ type: 'point', id: p.id }];
  moveItems(l, sel, 100, 0, INSTALLATIONS.gas);
  assert.equal(l.gas.points[0].x, 300);
  const made = cloneItems(h, l, l, sel, 20, 20, INSTALLATIONS.gas);
  assert.equal(made.length, 1); assert.equal(l.gas.points.length, 2);
  deleteItems(l, made, INSTALLATIONS.gas);
  assert.equal(l.gas.points.length, 1);
});

test('se dibujan en el editor, se exportan a PDF/DXF y entran al documento y al presupuesto', () => {
  const { h, l, a } = house();
  GAS.add(h, l, { type: 'medidor', x: 300, y: 3 }); GAS.add(h, l, { type: 'cocina', x: 200, y: 20 });
  PLUVIAL.add(h, l, { type: 'camara', x: -100, y: 10 }); PLUVIAL.add(h, l, { type: 'bajada', x: 0, y: 10 });
  HEATING.add(h, l, { type: 'caldera', x: 10, y: 590 }); HEATING.add(h, l, { type: 'radiador', x: 200, y: 10 });
  const svg = INSTALLATIONS.gas.overlay({ level: l, px: 1, sel: new Set([l.gas.points[0].id]) });
  assert.match(svg, /data-e="g\d+"/);
  assert.ok(!/NaN|undefined/.test(svg));
  assert.ok(renderHouse({ level: l, below: null, analysis: a()[0], view: { x: -200, y: -200, w: 1200, h: 900 }, px: 1, ui: { overlay: svg } }).length > 500);
  for (const mode of ['gas', 'pluvial', 'heating']) {
    const d = buildHouseDrawing({ level: l, analysis: a()[0], mode, house: h });
    assert.ok(d.entities.some((e) => /^(GAS|PLU|CAL)_/.test(e.layer)), mode);
    assert.match(d.lines[1], /Referencias/);
    assert.match(toPdf(d), /^%PDF/);
    assert.match(toDxf(d), /GAS_|PLU_|CAL_/);
  }
  const ids = listSheets(h).map((s) => s.id);
  assert.ok(['gas:0', 'pluvial:0', 'heating:0'].every((i) => ids.includes(i)), ids.join());
  assert.equal(buildSheet(h, a(), 'gas:0').kind, 'drawing');
  const est = buildEstimate(h, a());
  assert.ok(est.groups.some((g) => g.name === 'Instalación de gas'));
  assert.ok(est.groups.some((g) => g.name === 'Instalación de calefacción'));
});

test('se guardan en el archivo y los datos inválidos se descartan', () => {
  const { h, l } = house();
  GAS.add(h, l, { type: 'cocina', x: 200, y: 20 });
  const back = houseFromFileText(houseToFileText(h));
  assert.equal(back.levels[0].gas.points.length, 1);
  const raw = JSON.parse(houseToFileText(h));
  raw.house.levels[0].gas.points.push({ type: 'hack', x: 1, y: 1 }, { type: 'cocina', x: 'a', y: 1 });
  raw.house.levels[0].pluvial = 'basura';
  const again = houseFromFileText(JSON.stringify(raw));
  assert.equal(again.levels[0].gas.points.length, 1);
  assert.deepEqual(again.levels[0].pluvial.points, []);
});
