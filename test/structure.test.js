import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newHouse, addWall, houseToFileText, houseFromFileText, THICK } from '../app/house/model.js';
import { analyzeLevel } from '../app/house/rooms.js';
import { INSTALLATIONS, LAYERS } from '../app/installations/registry.js';
import { suggestColumns, applySuggestedColumns, setStructure, sanitizeStructure } from '../app/structure/model.js';
import { computeStructure, footingSide, REBAR } from '../app/structure/compute.js';
import { setRoof } from '../app/roof/model.js';
import { buildHouseDrawing } from '../app/house/export.js';
import { buildEstimate } from '../app/estimate/model.js';
import { listSheets } from '../app/documents/sheets.js';
import { toPdf } from '../app/export/pdf.js';
import { toDxf } from '../app/export/dxf.js';

const { structure: ST } = LAYERS;
function house(w = 800, d = 600) {
  const h = newHouse(); const l = h.levels[0];
  for (const [x1, y1, x2, y2] of [[0, 0, w, 0], [w, 0, w, d], [0, d, w, d], [0, 0, 0, d]]) addWall(h, l, { x1, y1, x2, y2, thick: THICK.exterior });
  return { h, l, an: () => h.levels.map(analyzeLevel) };
}

test('se registra como capa del editor con sus tres tipos de columna', () => {
  const api = INSTALLATIONS.structure;
  assert.deepEqual(Object.keys(api.types), ['col20', 'col25', 'col30']);
  assert.ok(api.points && api.add && api.overlay && api.icon);
});

test('la sugerencia pone columnas en las esquinas, en los cruces y cada 4 m como máximo', () => {
  const { h, l } = house(800, 600);
  addWall(h, l, { x1: 400, y1: 0, x2: 400, y2: 600, thick: THICK.interior });
  const pts = suggestColumns(l);
  const has = (x, y) => pts.some((p) => Math.abs(p.x - x) < 10 && Math.abs(p.y - y) < 10);
  assert.ok(has(0, 0) && has(800, 0) && has(0, 600) && has(800, 600), 'esquinas');
  assert.ok(has(400, 0) && has(400, 600), 'cruces del tabique con los muros');
  assert.ok(has(0, 300) || has(400, 300) === false, 'el muro de 6 m del costado lleva una intermedia');
  assert.ok(has(0, 300) && has(800, 300) && has(400, 300), 'tramos de 6 m se parten en dos');
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) assert.ok(Math.abs(pts[i].x - pts[j].x) > 5 || Math.abs(pts[i].y - pts[j].y) > 5, 'sin duplicados');
  assert.equal(applySuggestedColumns(h, l), pts.length);
  assert.ok(l.structure.points.every((p) => p.type === 'col20' && /^c\d+$/.test(p.id)));
});

test('cómputo: hormigón por elemento, acero, cemento y zapatas según el suelo', () => {
  const { h, l, an } = house(800, 600);
  applySuggestedColumns(h, l);
  const c = computeStructure(h, an());
  // 4 muros + columnas de 20 × 20 × altura del nivel
  const cols = l.structure.points.length * 0.2 * 0.2 * (l.height / 100);
  assert.ok(Math.abs(c.m3.columns - cols) < 1e-9);
  assert.ok(Math.abs(c.m3.beams - 0.2 * 0.2 * 28) < 1e-9, 'encadenado: 28 m de muro');
  assert.ok(c.m3.slabs > 0, 'sin techo la planta lleva losa');
  assert.ok(c.concreteM3 > c.m3.columns + c.m3.beams);
  assert.ok(c.steelKg > c.m3.columns * REBAR.columns);
  assert.ok(c.cementBags > 0 && c.sandM3 > 0 && c.gravelM3 > 0);
  assert.equal(c.footing.count, l.structure.points.length);
  const blando = c.footing.side;
  setStructure(h, { soil: 3 });
  assert.ok(computeStructure(h, an()).footing.side < blando, 'suelo más firme → zapata más chica');
  assert.equal(footingSide(100, 5), 60, 'mínimo 60');
});

test('un techo inclinado saca la losa del último nivel; la platea reemplaza cimientos y zapatas', () => {
  const { h, l, an } = house();
  const flat = computeStructure(h, an());
  setRoof(h, { type: 'gable' });
  const roofed = computeStructure(h, an());
  assert.ok(flat.m3.slabs > 0 && roofed.m3.slabs === 0);
  applySuggestedColumns(h, l);
  setStructure(h, { foundation: 'platea' });
  const p = computeStructure(h, an());
  assert.equal(p.footing, null);
  assert.ok(Math.abs(p.m3.footings - (an()[0].coveredM2 * 20) / 100) < 1e-9);
});

test('verificaciones: columnas sin apoyo abajo, tramos largos y losa justa', () => {
  const { h, l, an } = house(1200, 700);
  assert.match(ST.check(h, an())[0].text, /Todavía no hay columnas/);
  applySuggestedColumns(h, l);
  assert.ok(!ST.check(h, an()).some((c) => /sin columna/.test(c.text)));
  l.structure.points = l.structure.points.filter((p) => p.y !== 0 || p.x === 0 || p.x === 1200);
  assert.ok(ST.check(h, an()).some((c) => /sin columna/.test(c.text)), 'quitamos las intermedias del muro norte: 12 m libres');
  assert.ok(ST.check(h, an()).some((c) => /losa de 12 cm queda justa/.test(c.text)), 'luz de ~7 m con 12 cm');
  setStructure(h, { slabCm: 20 });
  assert.ok(!ST.check(h, an()).some((c) => /losa de .* cm queda justa/.test(c.text)));
  // segundo nivel con una columna que no continúa
  h.levels.push(structuredClone({ ...l, id: 'n2', name: 'Planta alta', structure: { points: [{ id: 'c99', type: 'col20', x: 333, y: 333 }] } }));
  assert.ok(ST.check(h, h.levels.map(analyzeLevel)).some((c) => /no tiene otra debajo/.test(c.text)));
});

test('se exporta (PDF y DXF), entra a la lista de hojas y al presupuesto, y se guarda en el archivo', () => {
  const { h, l, an } = house();
  applySuggestedColumns(h, l); setStructure(h, { foundation: 'platea', slabCm: 15, soil: 1.5 });
  const d = buildHouseDrawing({ level: l, analysis: an()[0], mode: 'structure', house: h });
  assert.ok(d.entities.some((e) => e.layer === 'EST_COLUMNAS') && d.entities.some((e) => e.layer === 'EST_VIGAS'));
  assert.match(toPdf(d), /^%PDF/); assert.match(toDxf(d), /EST_COLUMNAS/);
  assert.ok(listSheets(h).some((s) => s.id === 'structure:0'));
  const g = buildEstimate(h, an()).groups.find((x) => x.name === 'Estructura de hormigón');
  assert.ok(g && g.rows.every((r) => r.qty > 0), JSON.stringify(g));
  const back = houseFromFileText(houseToFileText(h));
  assert.equal(back.levels[0].structure.points.length, l.structure.points.length);
  assert.deepEqual(back.structure, { foundation: 'platea', slabCm: 15, soil: 1.5 });
  assert.deepEqual(sanitizeStructure({ foundation: 'x', slabCm: 999, soil: -1 }), { foundation: 'corrido', slabCm: 12, soil: 1 });
});

test('vigas dibujadas a mano: alto sugerido por la luz, cómputo, aviso y plano', async () => {
  const { addBeam, setBeamSize, snapToColumn, suggestedSize, beamLength } = await import('../app/structure/beams.js');
  const { computeStructure } = await import('../app/structure/compute.js');
  const { LAYERS } = await import('../app/installations/registry.js');
  const { allItems, moveItems, deleteItems } = await import('../app/house/edit.js');
  const { INSTALLATIONS } = await import('../app/installations/registry.js');
  const { newHouse, addWall, houseToFileText, houseFromFileText } = await import('../app/house/model.js');
  const { analyzeLevel } = await import('../app/house/rooms.js');
  const h = newHouse(); const l = h.levels[0];
  addWall(h, l, { x1: 0, y1: 0, x2: 600, y2: 0, thick: 20 });
  LAYERS.structure.add(h, l, { type: 'col20', x: 0, y: 0 });
  LAYERS.structure.add(h, l, { type: 'col20', x: 600, y: 0 });
  assert.equal(suggestedSize(300), 'v2030');
  assert.equal(suggestedSize(600), 'v2050'); // 600 / 12 = 50
  const a = snapToColumn(l, 12, 9), b = snapToColumn(l, 590, -5);
  assert.ok(a.column && b.column);
  const v = addBeam(h, l, { x1: a.x, y1: a.y, x2: b.x, y2: b.y });
  assert.equal(v.size, 'v2050');
  assert.equal(beamLength(v), 600);
  const before = computeStructure(h).m3.beams;
  assert.ok(computeStructure(h).lines.some((s) => s.includes('Vigas dibujadas: 1')));
  setBeamSize(l, v.id, 'v2030');
  assert.ok(computeStructure(h).m3.beams < before, 'una viga más chica lleva menos hormigón');
  const warns = LAYERS.structure.check(h, [analyzeLevel(l)]).map((x) => x.text).join(' | ');
  assert.match(warns, /pide 50 cm/);
  const ents = LAYERS.structure.entities(l);
  assert.ok(ents.some((e) => e.kind === 'text' && /V1 20x30/.test(e.text)));
  // se elige y se edita solo en la capa Estructura
  assert.ok(allItems(l, INSTALLATIONS.structure).some((i) => i.type === 'beam'));
  assert.ok(!allItems(l, null).some((i) => i.type === 'beam'), 'en el plano no se elige');
  moveItems(l, [{ type: 'beam', id: v.id }], 0, 100);
  assert.equal(v.y1, 100);
  const back = houseFromFileText(houseToFileText(h));
  assert.equal(back.levels[0].beams.length, 1);
  deleteItems(l, [{ type: 'beam', id: v.id }]);
  assert.equal(l.beams.length, 0);
});
