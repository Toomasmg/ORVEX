import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newHouse, addWall, houseToFileText, houseFromFileText, THICK } from '../app/house/model.js';
import { addFreeWall, patchFreeWall, sanitizeFreeWall } from '../app/freewalls/model.js';
import { centerline, lengthOf, outline, quads, radiusOf, boundsOf, pieces } from '../app/freewalls/geometry.js';
import { analyzeLevel, levelBounds } from '../app/house/rooms.js';
import { computeQuantities } from '../app/house/quantities.js';
import { buildHouseDrawing } from '../app/house/export.js';
import { houseBoxes, renderHouseIso } from '../app/house/iso.js';
import { moveItems, deleteItems, cloneItems } from '../app/house/edit.js';
import { renderHouse } from '../app/house/render.js';
import { buildElevation } from '../app/documents/elevations.js';
import { buildWalkWorld } from '../app/house/walk.js';
import { toPdf } from '../app/export/pdf.js';
import { toDxf } from '../app/export/dxf.js';

const near = (a, b, tol = 1) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);

test('geometría: el arco pasa por sus extremos y por la flecha, y mide lo que corresponde', () => {
  const w = { x1: 0, y1: 0, x2: 400, y2: 0, thick: 20, sag: 100 };
  const c = centerline(w);
  assert.deepEqual([c[0].x, c[0].y, c.at(-1).x, c.at(-1).y], [0, 0, 400, 0]);
  near(radiusOf(w), 250);
  near(Math.min(...c.map((p) => p.y)), -100, 1.5); // sag > 0 curva a la izquierda de la marcha (y hacia arriba en pantalla)
  near(lengthOf(w), 463.6, 0.5);
  near(Math.max(...centerline({ ...w, sag: -100 }).map((p) => p.y)), 100, 1.5);
  near(lengthOf({ ...w, sag: 200 }), Math.PI * 200, 0.5); // media circunferencia
  assert.equal(centerline({ ...w, sag: 0 }).length, 2);
  assert.ok(c.every((p) => Math.abs(Math.hypot(p.nx, p.ny) - 1) < 1e-6), 'normales unitarias');
});

test('un muro recto en diagonal tiene el largo y el espesor correctos', () => {
  const w = { x1: 0, y1: 0, x2: 300, y2: 400, thick: 20, sag: 0 };
  near(lengthOf(w), 500);
  const q = quads(w)[0];
  near(Math.hypot(q[0][0] - q[3][0], q[0][1] - q[3][1]), 20);
  const o = outline(w); assert.equal(o.length, 4);
  assert.ok(pieces(w, 40).length >= 13);
  assert.ok(pieces(w, 40).every((p) => Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]) <= 40.01));
  const b = boundsOf(w);
  assert.ok(b.w > 300 && b.h > 400);
});

test('se valida: largo mínimo, espesor y flecha máxima de media circunferencia', () => {
  assert.equal(sanitizeFreeWall({ x1: 0, y1: 0, x2: 10, y2: 0, thick: 20 }, 'f1'), null);
  assert.equal(sanitizeFreeWall({ x1: 0, y1: 0, x2: 300, y2: 0, thick: 2 }, 'f1'), null);
  assert.equal(sanitizeFreeWall({ x1: 0, y1: 0, x2: 300, y2: 0, thick: 20, sag: 9999 }, 'f1').sag, 150);
  assert.equal(sanitizeFreeWall({ x1: 0, y1: 0, x2: 300, y2: 0, thick: 20, sag: 'x' }, 'f1').sag, 0);
});

// Un ambiente cerrado por un tramo recto y dos arcos: un óvalo de 6 m × 4 m.
function ovalHouse() {
  const h = newHouse(); const l = h.levels[0];
  addFreeWall(h, l, { x1: 0, y1: 0, x2: 600, y2: 0, thick: 20, sag: 300 }); // sube
  addFreeWall(h, l, { x1: 600, y1: 0, x2: 0, y2: 0, thick: 20, sag: 300 }); // baja (la marcha va al revés)
  return { h, l };
}

test('dos arcos cierran un ambiente redondo cuya superficie es la del círculo', () => {
  const { l } = ovalHouse();
  const an = analyzeLevel(l);
  assert.equal(an.rooms.length, 1);
  const r = 300 - 10; // radio hasta la cara interior
  near(an.rooms[0].area, (Math.PI * r * r) / 1e4, 0.4);
  assert.equal(an.rooms[0].rect, false);
  assert.ok(an.coveredM2 > an.rooms[0].area);
  assert.ok(an.rooms[0].rects.length > 5 && an.rooms[0].perimeter > 1700);
  assert.deepEqual(an.roomAt(300, 0)?.zone, an.rooms[0].zone);
  const b = levelBounds(l);
  near(b.w, 620, 25); near(b.h, 620, 25);
});

test('una diagonal cierra un triángulo con dos muros rectos', () => {
  const h = newHouse(); const l = h.levels[0];
  addWall(h, l, { x1: 0, y1: 0, x2: 400, y2: 0, thick: THICK.exterior });
  addWall(h, l, { x1: 0, y1: 0, x2: 0, y2: 300, thick: THICK.exterior });
  addFreeWall(h, l, { x1: 0, y1: 300, x2: 400, y2: 0, thick: 30 });
  const an = analyzeLevel(l);
  assert.equal(an.rooms.length, 1);
  assert.ok(an.rooms[0].area > 4 && an.rooms[0].area < 6, String(an.rooms[0].area)); // medio rectángulo de 12 m² menos los muros
});

test('cómputo: el largo por el eje y los ladrillos entran en el total', () => {
  const { h, l } = ovalHouse();
  const q = computeQuantities(h);
  near(q.totals.wallLengthM, (2 * lengthOf(l.freewalls[0])) / 100, 0.2);
  assert.ok(q.totals.bricks > 0 && q.masonry.length === 1);
});

test('se dibuja en el editor y se exporta a PDF y DXF', () => {
  const { h, l } = ovalHouse();
  const an = analyzeLevel(l);
  const svg = renderHouse({ level: l, below: null, analysis: an, view: { x: -400, y: -400, w: 1400, h: 800 }, px: 1 });
  assert.match(svg, /data-k="fwall"/);
  assert.ok(!/NaN|undefined/.test(svg));
  const d = buildHouseDrawing({ level: l, analysis: an, mode: 'plano', house: h });
  assert.ok(d.entities.filter((e) => e.layer === 'PAREDES').length >= 2);
  assert.match(toPdf(d), /^%PDF/); assert.match(toDxf(d), /PAREDES/);
});

test('se ve en 3D (cajas, vistas) y en la fachada', () => {
  const { h, l } = ovalHouse();
  const an = [analyzeLevel(l)];
  const boxes = houseBoxes(h, an);
  const free = boxes.filter((b) => b.free);
  assert.ok(free.length > 20 && free.every((b) => b.free.length === 4 && b.z1 > b.z0));
  assert.ok(renderHouseIso({ house: h, rot: 1 }).length > 500);
  assert.ok(buildElevation(h, an, 'S').entities.length > 10);
  const world = buildWalkWorld(h, an);
  assert.ok(world);
});

test('se elige, mueve, copia, gira y borra como cualquier elemento', () => {
  const { h, l } = ovalHouse();
  const id = l.freewalls[0].id;
  moveItems(l, [{ type: 'fwall', id }], 50, 20, null);
  assert.deepEqual([l.freewalls[0].x1, l.freewalls[0].y1], [50, 20]);
  const made = cloneItems(h, l, l, [{ type: 'fwall', id }], 100, 0, null);
  assert.equal(made.length, 1); assert.equal(l.freewalls.length, 3);
  assert.notEqual(made[0].id, id);
  deleteItems(l, made, null);
  assert.equal(l.freewalls.length, 2);
  assert.ok(patchFreeWall(l, id, { sag: -120, thick: 25 }));
  assert.deepEqual([l.freewalls[0].sag, l.freewalls[0].thick], [-120, 25]);
  assert.equal(patchFreeWall(l, id, { x2: l.freewalls[0].x1 + 5 }), false);
});

test('se guarda en el archivo y los muros inválidos se descartan', () => {
  const { h, l } = ovalHouse();
  const back = houseFromFileText(houseToFileText(h));
  assert.deepEqual(back.levels[0].freewalls, l.freewalls);
  const raw = JSON.parse(houseToFileText(h));
  raw.house.levels[0].freewalls.push({ x1: 0, y1: 0, x2: 1, y2: 1, thick: 20 }, 'basura', { x1: 'a' });
  assert.equal(houseFromFileText(JSON.stringify(raw)).levels[0].freewalls.length, 2);
});

test('puertas y ventanas en muros libres: se ponen, se dibujan, hacen hueco y viajan con el muro', async () => {
  const { placeOpening, openingGeometry, slideOpening } = await import('../app/house/model.js');
  const { pointAt, project, wallPieces } = await import('../app/freewalls/geometry.js');
  const { openingSchedule } = await import('../app/documents/schedule.js');
  const h = newHouse(); const l = h.levels[0];
  const diag = addFreeWall(h, l, { x1: 0, y1: 0, x2: 300, y2: 400, thick: 20 }); // 500 cm
  const arc = addFreeWall(h, l, { x1: 600, y1: 0, x2: 1000, y2: 0, thick: 20, sag: 120 });
  // proyectar y ubicar sobre el eje
  const pr = project(diag, 150, 200);
  near(pr.along, 250); near(pr.across, 0);
  const d = placeOpening(h, l, diag.id, 250, 'door');
  assert.ok(d, 'entra una puerta en el muro en diagonal');
  near(d.pos + d.width / 2, 250, 5);
  const g = openingGeometry(diag, d);
  near(Math.hypot(g.b[0] - g.a[0], g.b[1] - g.a[1]), 80);
  near(Math.hypot(...g.n), 1, 0.01);
  const v = placeOpening(h, l, arc.id, lengthOf(arc) / 2, 'window');
  assert.ok(v, 'entra una ventana en el muro curvo');
  const ga = openingGeometry(arc, v);
  const mid = pointAt(arc, v.pos + v.width / 2);
  assert.ok(Math.hypot(...ga.a.map((c, i) => c - mid[i])) < 70, 'la ventana queda sobre el arco');
  assert.equal(placeOpening(h, l, arc.id, lengthOf(arc) / 2, 'door'), null, 'no se pisa con otra');
  assert.ok(slideOpening(l, v.id, v.pos + v.width / 2 + 30));
  // hueco en 3D: el muro se parte y el tramo de la puerta solo tiene dintel
  const parts = wallPieces(diag, l.openings, 245);
  assert.ok(parts.some((p) => p.z0 > 200), 'hay dintel sobre la puerta');
  const len = (p) => Math.hypot(p.poly[1][0] - p.poly[0][0], p.poly[1][1] - p.poly[0][1]);
  const full = parts.filter((p) => p.z0 === 0).reduce((s, p) => s + len(p), 0);
  near(full, 500 - 80 + 20, 2); // largo menos la puerta, más las puntas prolongadas
  assert.ok(houseBoxes(h, [analyzeLevel(l)]).some((b) => b.free && b.z0 > 150), 'el 3D tiene el dintel');
  // plano, cuadro, cómputo, archivo
  const svg = renderHouse({ level: l, below: null, analysis: analyzeLevel(l), view: { x: -100, y: -100, w: 1300, h: 700 }, px: 1 });
  assert.match(svg, new RegExp(`data-o="${d.id}"`));
  assert.match(svg, /rotate\(/);
  const sched = openingSchedule(h);
  assert.ok(JSON.stringify(sched).includes('muro en diagonal'), JSON.stringify(sched).slice(0, 200));
  const q = computeQuantities(h);
  assert.equal(q.totals.doors, 1); assert.equal(q.totals.windows, 1);
  const back = houseFromFileText(houseToFileText(h));
  assert.equal(back.levels[0].openings.length, 2, 'las aberturas de muros libres sobreviven al guardado');
  assert.ok(back.levels[0].openings.every((o) => o.wall.startsWith('f')));
  // copiar el muro copia sus aberturas; borrarlo las borra; acortarlo saca las que no entran
  const made = cloneItems(h, l, l, [{ type: 'fwall', id: diag.id }], 500, 0);
  assert.equal(made.filter((m) => m.type === 'opening').length, 1);
  deleteItems(l, [{ type: 'fwall', id: diag.id }]);
  assert.ok(!l.openings.some((o) => o.wall === diag.id));
  patchFreeWall(l, arc.id, { x2: 700, sag: 0 });
  assert.ok(!l.openings.some((o) => o.wall === arc.id), 'si ya no entra, se quita');
  // mover el muro: la abertura conserva su lugar sobre el muro
  const copy = l.freewalls.find((w) => w.id === made[0].id);
  const op = l.openings.find((o) => o.wall === copy.id);
  const before = op.pos;
  moveItems(l, [{ type: 'fwall', id: copy.id }, { type: 'opening', id: op.id }], 50, 50);
  assert.equal(op.pos, before);
  // un dxf y un pdf salen sin error
  const dr = buildHouseDrawing({ level: l, analysis: analyzeLevel(l) });
  assert.ok(toDxf(dr).includes('ABERTURAS'));
});

test('el replanteo da las puntas de los muros libres', () => {
  const h = newHouse(); const l = h.levels[0];
  addWall(h, l, { x1: 0, y1: 0, x2: 600, y2: 0, thick: THICK.exterior });
  addWall(h, l, { x1: 0, y1: 0, x2: 0, y2: 400, thick: THICK.exterior });
  addFreeWall(h, l, { x1: 0, y1: 400, x2: 600, y2: 0, thick: 20, sag: 80 });
  const d = buildHouseDrawing({ level: l, analysis: analyzeLevel(l), mode: 'replanteo' });
  const texts = d.entities.filter((e) => e.kind === 'text').map((e) => e.text).join('|');
  assert.match(texts, /M1 {2}de \(0,00 m ; 4,00 m\) a \(6,00 m ; 0,00 m\)/);
  assert.match(texts, /curvo: flecha 0,80 m/);
});

test('las instalaciones se apoyan en la cara de un muro libre', async () => {
  const { nearestFace, faceNormal } = await import('../app/installations/walls.js');
  const { INSTALLATIONS } = await import('../app/installations/registry.js');
  const h = newHouse(); const l = h.levels[0];
  addFreeWall(h, l, { x1: 0, y1: 0, x2: 400, y2: 400, thick: 20 });
  const f = nearestFace(l, 230, 170, 60);
  assert.ok(f, 'encuentra la cara');
  near(Math.abs(f.x - f.y) / Math.SQRT2, 10, 1.5); // a medio espesor del eje y = x
  const n = faceNormal(l, f);
  assert.ok(n && n[0] > 0.6 && n[1] < -0.6, `normal hacia el punto: ${n}`);
  for (const key of ['electric', 'sanitary', 'gas']) {
    const api = INSTALLATIONS[key];
    const wallType = api.types ? Object.keys(api.types).find((t) => api.snap(l, t, 230, 170).x !== 230) : null;
    assert.ok(wallType, `${key}: algún tipo se apoya en el muro libre`);
  }
});
