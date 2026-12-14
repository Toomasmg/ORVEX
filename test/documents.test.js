import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newHouse, newLevel, addWall, placeOpening, houseToFileText, houseFromFileText } from '../app/house/model.js';
import { analyzeLevel } from '../app/house/rooms.js';
import { setRoof } from '../app/roof/model.js';
import { createLot } from '../app/site/model.js';
import { setProject, addCut, removeCut, setCut, effectiveCuts } from '../app/documents/project.js';
import { buildElevation, buildSection, unionOutline, cutMarks } from '../app/documents/elevations.js';
import { openingSchedule, scheduleToCsv } from '../app/documents/schedule.js';
import { listSheets, buildSheet, buildDocument } from '../app/documents/sheets.js';
import { toPdfDocument, toPdf } from '../app/export/pdf.js';
import { toDxf } from '../app/export/dxf.js';
import { drawingToSvg } from '../app/export/svg.js';

const box = (h, l, x0 = 0, y0 = 0, w = 600, d = 400) => {
  for (const [x1, y1, x2, y2] of [[x0, y0, x0 + w, y0], [x0 + w, y0, x0 + w, y0 + d], [x0, y0 + d, x0 + w, y0 + d], [x0, y0, x0, y0 + d]]) addWall(h, l, { x1, y1, x2, y2, thick: 30 });
};
function house({ roof = 'gable', two = false } = {}) {
  const h = newHouse();
  box(h, h.levels[0]);
  placeOpening(h, h.levels[0], h.levels[0].walls[2].id, 200, 'door'); // muro sur
  placeOpening(h, h.levels[0], h.levels[0].walls[0].id, 250, 'window'); // muro norte
  if (two) { const up = newLevel(h, 'Planta alta'); h.levels.push(up); box(h, up); }
  if (roof) setRoof(h, { type: roof, pitch: 30, overhang: 40 });
  return h;
}
const analyses = (h) => h.levels.map(analyzeLevel);
const polys = (d, layer) => d.entities.filter((e) => e.kind === 'poly' && e.layer === layer);
const texts = (d) => d.entities.filter((e) => e.kind === 'text').map((e) => e.text);

test('unionOutline devuelve el contorno de una L sin tramos partidos', () => {
  const segs = unionOutline([{ u0: 0, u1: 200, z0: 0, z1: 100 }, { u0: 0, u1: 100, z0: 100, z1: 200 }, { u0: 100, u1: 200, z0: 0, z1: 100 }]);
  assert.equal(segs.length, 6, 'una L tiene 6 lados');
  const length = segs.reduce((s, [a, b]) => s + Math.hypot(b[0] - a[0], b[1] - a[1]), 0);
  assert.equal(length, 200 + 100 + 100 + 100 + 100 + 200); // perímetro 800
});

test('la fachada sur tiene la silueta con las medidas del plano, la puerta y los niveles', () => {
  const h = house();
  const d = buildElevation(h, analyses(h), 'S');
  const outline = polys(d, 'PAREDES').filter((p) => !p.fillOnly);
  const xs = outline.flatMap((p) => p.pts.map((q) => q[0]));
  assert.ok(Math.abs(Math.max(...xs) - Math.min(...xs) - 630) < 1, 'ancho 6,30 m con los muros de 30');
  assert.ok(polys(d, 'ABERTURAS').length >= 2, 'puerta de la fachada sur');
  assert.ok(texts(d).some((t) => t === '+0,00'));
  assert.ok(texts(d).some((t) => /cumbrera/.test(t)), 'altura de cumbrera');
  // el muro de 2,60 m, menos 20 cm de losa, y el techo a dos aguas de 30 %
  assert.ok(texts(d).some((t) => t === '2,60 m'));
});

test('la ventana del muro norte no aparece en la fachada sur y sí en la norte', () => {
  const h = house();
  const south = polys(buildElevation(h, analyses(h), 'S'), 'ABERTURAS').length;
  const north = polys(buildElevation(h, analyses(h), 'N'), 'ABERTURAS').length;
  assert.equal(south, 2); // el marco de la puerta y su relleno... solo hay una abertura
  assert.ok(north >= 3, 'ventana: marco + travesaño');
});

test('una casa de dos niveles muestra los dos niveles y la altura total', () => {
  const h = house({ two: true });
  const d = buildElevation(h, analyses(h), 'E');
  assert.ok(texts(d).includes('+2,60'));
  assert.ok(texts(d).filter((t) => t === '2,60 m').length === 2);
  assert.ok(d.bounds.minY < -520, 'entra toda la altura');
});

test('la fachada de una casa sin muros no falla', () => {
  const d = buildElevation(newHouse(), [analyzeLevel(newHouse().levels[0])], 'S');
  assert.equal(d.entities.length, 0);
  assert.match(d.lines[1], /Sin muros/);
});

test('el corte rellena lo cortado y mide la altura libre', () => {
  const h = house();
  const cut = { id: 'c1', label: 'A', axis: 'EW', at: 200 };
  const d = buildSection(h, analyses(h), cut);
  assert.ok(d.entities.some((e) => e.fillOnly && e.layer === 'PAREDES'), 'muros cortados rellenos');
  assert.ok(texts(d).includes('Libre 2,40 m'));
  assert.ok(texts(d).includes('CORTE A-A'));
  assert.ok(polys(d, 'TECHO').length >= 1, 'el techo se corta en una línea');
  const ns = buildSection(h, analyses(h), { id: 'c2', label: 'B', axis: 'NS', at: 300 });
  assert.ok(ns.entities.length > 5);
});

test('un corte que no toca ningún muro lo avisa', () => {
  const h = house();
  const d = buildSection(h, analyses(h), { id: 'c', label: 'A', axis: 'EW', at: 3000 });
  assert.equal(d.entities.filter((e) => e.fillOnly && e.layer === 'PAREDES').length, 0);
});

test('los cortes se guardan en el archivo y sus letras se reacomodan al borrar', () => {
  const h = house();
  const a = addCut(h, { axis: 'EW', at: 100 }), b = addCut(h, { axis: 'NS', at: 300 });
  assert.deepEqual(h.cuts.map((c) => c.label), ['A', 'B']);
  removeCut(h, a.id);
  assert.deepEqual(h.cuts.map((c) => c.label), ['A']);
  assert.equal(h.cuts[0].id, b.id);
  setCut(h, b.id, { at: 250.4 });
  assert.equal(h.cuts[0].at, 250);
  for (let i = 0; i < 6; i++) addCut(h, { axis: 'EW', at: i });
  assert.equal(h.cuts.length, 4, 'máximo 4');
  setProject(h, { name: 'Casa Pérez', owner: 'A\nB', license: '1234' });
  const back = houseFromFileText(houseToFileText(h));
  assert.equal(back.project.name, 'Casa Pérez');
  assert.equal(back.project.owner, 'A B');
  assert.equal(back.cuts.length, 4);
  assert.equal(effectiveCuts(newHouse()).length, 0, 'sin muros no hay corte por defecto');
  assert.equal(effectiveCuts(house()).length, 1, 'con muros hay un corte A-A por defecto');
});

test('las marcas de corte aparecen en la planta del primer nivel', () => {
  const h = house();
  const d = buildSheet(h, analyses(h), 'plan:0');
  assert.ok(polys(d, 'CORTE').length >= 3);
  assert.ok(texts(d).includes('A'));
  assert.equal(cutMarks([], { x: 0, y: 0, w: 1, h: 1 }).length, 0);
});

test('la planilla de aberturas agrupa por medida y exporta a CSV', () => {
  const h = house();
  placeOpening(h, h.levels[0], h.levels[0].walls[1].id, 100, 'window');
  const s = openingSchedule(h);
  assert.equal(s.rows.length, 3);
  const win = s.summary.find((g) => g.type === 'window');
  assert.equal(win.count, 2);
  assert.deepEqual(win.tags, ['V1', 'V2']);
  const csv = scheduleToCsv(s);
  assert.match(csv, /Marca/);
  assert.equal(csv.trim().split('\r\n').length, 4);
});

test('la lista de hojas cambia con la casa', () => {
  const h = house({ two: true });
  let ids = listSheets(h).map((s) => s.id);
  assert.ok(['plan:0', 'plan:1', 'layout:0', 'elev:N', 'elev:S', 'elev:E', 'elev:W', 'cut:auto', 'schedule', 'quantities', 'estimate'].every((i) => ids.includes(i)));
  assert.ok(!ids.includes('site') && !ids.includes('electric:0'));
  createLot(h);
  assert.ok(listSheets(h).some((s) => s.id === 'site'));
});

test('el documento completo trae carátula con índice y se convierte en PDF de varias hojas', () => {
  const h = house({ two: true });
  createLot(h);
  setProject(h, { name: 'Casa de prueba', owner: 'Ana', author: 'Arq. Gómez', license: '999', address: 'Calle 1' });
  const doc = buildDocument(h, analyses(h), { date: new Date(2026, 0, 5) });
  assert.equal(doc.sheets[0].kind, 'cover');
  assert.equal(doc.project.date, '05/01/2026');
  assert.ok(doc.sheets[0].index.length === doc.sheets.length - 1);
  const pdf = toPdfDocument(doc.sheets, doc.project);
  assert.match(pdf, /^%PDF-1\.4/);
  const pages = (pdf.match(/\/Type\/Page\//g) || []).length;
  assert.ok(pages >= doc.sheets.length, `páginas ${pages}`);
  assert.match(pdf, /Casa de prueba/);
  assert.match(pdf, /Hoja 2 de /);
  // la tabla xref apunta bien: cada offset cae sobre "N 0 obj"
  const xref = Number(pdf.match(/startxref\n(\d+)/)[1]);
  const entries = pdf.slice(xref).split('\n').filter((l) => /^\d{10} 00000 n/.test(l));
  entries.forEach((e, i) => assert.ok(pdf.startsWith(`${i + 1} 0 obj`, Number(e.slice(0, 10))), `objeto ${i + 1}`));
  assert.match(pdf, /startxref/);
});

test('una tabla larga sigue en otra hoja y el PDF de un solo plano sigue funcionando', () => {
  const rows = Array.from({ length: 120 }, (_, i) => [`Concepto ${i}`, i]);
  const pdf = toPdfDocument([{ kind: 'text', title: 'Tabla', sections: [{ heading: 'Lista', columns: [{ title: 'Nombre' }, { title: 'Valor', align: 'r' }], rows }] }], {});
  assert.ok((pdf.match(/\/Type\/Page\//g) || []).length >= 3);
  assert.match(pdf, /continuacion/);
  const h = house();
  assert.match(toPdf(buildSheet(h, analyses(h), 'plan:0')), /^%PDF-1\.4/);
});

test('el DXF y el SVG de una fachada no incluyen basura y respetan los rellenos', () => {
  const h = house();
  const d = buildSheet(h, analyses(h), 'elev:S');
  const dxf = toDxf(d);
  assert.ok(dxf.includes('POLYLINE') && dxf.endsWith('EOF\r\n'));
  const fills = d.entities.filter((e) => e.fillOnly).length;
  assert.ok(fills > 0);
  assert.equal((dxf.match(/POLYLINE/g) || []).length, d.entities.filter((e) => e.kind === 'poly' && !e.fillOnly).length, 'los rellenos no van al DXF');
  const svg = drawingToSvg(d, { width: 300 });
  assert.match(svg, /^<svg /);
  assert.ok(!/NaN|undefined/.test(svg));
});

test('el cómputo, el presupuesto y la planilla salen como tablas sin valores raros', () => {
  const h = house({ two: true });
  for (const id of ['schedule', 'quantities', 'estimate']) {
    const s = buildSheet(h, analyses(h), id);
    assert.equal(s.kind, 'text');
    const flat = JSON.stringify(s);
    assert.ok(!/NaN|undefined|null/.test(flat), `${id}: ${flat.slice(0, 200)}`);
  }
});
