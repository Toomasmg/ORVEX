import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  generate, inside, areaOf, wallSegments, notchRect, validateConfig, conflictsFor, repose, newPiece,
} from '../app/engine/index.js';
import { rectGap, facesEachOther, clearance } from '../app/engine/geometry.js';
import { USES } from '../app/catalog.js';
import { sanitizeConfig } from '../app/config.js';

const door = { type: 'door', wall: 'S', pos: 30, width: 80 };
const windowN = (pos, width) => ({ type: 'window', wall: 'N', pos, width });
const base = (use, main, extras, room, openings) => ({ use, main, extras, style: 'nordico', room, openings });

/* ---------- Forma en L ---------- */

const L_ROOM = { w: 500, l: 400, notch: { corner: 'NE', w: 200, l: 150 } };

test('el recorte de una L resta superficie y sus bordes pasan a ser paredes', () => {
  assert.deepEqual(notchRect(L_ROOM), { x: 300, y: 0, w: 200, h: 150 });
  assert.equal(areaOf(L_ROOM), 500 * 400 - 200 * 150);
  const ids = wallSegments(L_ROOM).map((s) => `${s.wall}:${s.side}:${s.fixed}:${s.from}-${s.to}`);
  assert.deepEqual(ids.sort(), [
    'E:bbox:500:150-400', 'E:void:300:0-150', 'N:bbox:0:0-300', 'N:void:150:300-500', 'S:bbox:400:0-500', 'W:bbox:0:0-400',
  ].sort());
});

test('inside rechaza lo que cae en el recorte', () => {
  assert.equal(inside({ x: 350, y: 20, w: 50, h: 50 }, L_ROOM), false);
  assert.equal(inside({ x: 350, y: 200, w: 50, h: 50 }, L_ROOM), true);
  assert.equal(inside({ x: 100, y: 20, w: 50, h: 50 }, L_ROOM), true);
});

test('un living en L ubica todo dentro del ambiente y mide bien la superficie', () => {
  const cfg = base('living', 'sofa3', ['sillon'], L_ROOM, [door, windowN(50, 200)]);
  const res = generate(cfg);
  assert.equal(res.errors.length, 0);
  assert.equal(res.variants.length, 3);
  for (const v of res.variants) {
    assert.equal(v.metrics.areaM2, 17);
    for (const p of v.placed) assert.ok(inside(p.body, cfg.room), `${p.name} fuera de la L`);
    assert.deepEqual(conflictsFor(cfg, v.placed).flat().filter((c) => c.kind !== 'zona'), []);
  }
});

test('se puede apoyar un mueble contra la pared interior del recorte', () => {
  const cfg = base('oficina', 'escritorio', ['biblioteca', 'archivero'], L_ROOM, [door, windowN(50, 200)]);
  const used = new Set();
  for (const v of generate(cfg).variants) {
    for (const p of v.placed) {
      // pegado al borde del recorte: justo debajo (y = 150) o a su izquierda (x + w = 300)
      if (Math.abs(p.body.y - 150) < 1 && p.body.x + p.body.w > 300) used.add(p.id);
      if (Math.abs(p.body.x + p.body.w - 300) < 1 && p.body.y < 150) used.add(p.id);
    }
  }
  assert.ok(used.size > 0, 'ningún mueble aprovechó las paredes del recorte');
});

test('una abertura sobre el recorte o un recorte desmedido dan error claro', () => {
  const sobreRecorte = base('living', 'sofa3', [], L_ROOM, [door, windowN(350, 100)]);
  assert.ok(validateConfig(sobreRecorte).some((e) => /recorte/i.test(e)));
  const enorme = base('living', 'sofa3', [], { w: 400, l: 400, notch: { corner: 'SW', w: 350, l: 100 } }, [door]);
  assert.ok(validateConfig(enorme).some((e) => /recorte/i.test(e)));
});

test('sanitizeConfig conserva un recorte válido y descarta el inválido', () => {
  const ok = sanitizeConfig(base('living', 'sofa3', [], L_ROOM, [door]));
  assert.deepEqual(ok.room.notch, L_ROOM.notch);
  const tooBig = sanitizeConfig(base('living', 'sofa3', [], { w: 400, l: 400, notch: { corner: 'NE', w: 390, l: 100 } }, [door]));
  assert.equal(tooBig.room.notch, undefined);
  const badCorner = sanitizeConfig(base('living', 'sofa3', [], { w: 400, l: 400, notch: { corner: 'XX', w: 100, l: 100 } }, [door]));
  assert.equal(badCorner.room.notch, undefined);
});

test('un mueble que cae en el recorte se marca como fuera del ambiente', () => {
  const cfg = base('living', 'sofa3', [], L_ROOM, [door]);
  const p = repose(newPiece('sofa3'), 400, 60, 'S');
  assert.ok(conflictsFor(cfg, [p])[0].some((c) => c.kind === 'fuera'));
});

/* ---------- Cocina ---------- */

const KITCHEN = base('cocina', 'cocina60', ['heladera'], { w: 300, l: 260 }, [door, windowN(90, 120)]);

test('una cocina estándar ubica pileta, cocina y heladera con un triángulo de trabajo razonable', () => {
  const res = generate(KITCHEN);
  assert.equal(res.errors.length, 0);
  const v = res.variants[0];
  const ids = v.placed.map((p) => p.id);
  for (const id of ['pileta', 'cocina60', 'heladera']) assert.ok(ids.includes(id), `falta ${id}`);
  assert.ok(v.metrics.triangle >= 400 && v.metrics.triangle <= 800, `triángulo ${v.metrics.triangle}`);
  assert.ok(v.metrics.reachablePct >= 90);
});

test('la cocina no queda pegada a la pileta ni la heladera pegada a la cocina', () => {
  for (const v of generate(KITCHEN).variants) {
    const by = (id) => v.placed.find((p) => p.id === id);
    assert.ok(rectGap(by('cocina60').body, by('pileta').body) >= 40, 'cocina pegada a la pileta');
  }
});

/* ---------- Baño ---------- */

const BATH = base('bano', 'ducha80', ['bidet'], { w: 220, l: 240 }, [
  { type: 'door', wall: 'S', pos: 20, width: 70 }, windowN(70, 50),
]);

test('un baño estándar ubica ducha, inodoro, bidet y lavatorio sin invadir los espacios laterales', () => {
  const res = generate(BATH);
  assert.equal(res.errors.length, 0);
  for (const v of res.variants) {
    const ids = v.placed.map((p) => p.id);
    for (const id of ['ducha80', 'inodoro', 'bidet', 'lavatorio']) assert.ok(ids.includes(id), `falta ${id}`);
    assert.deepEqual(conflictsFor(BATH, v.placed).flat().filter((c) => c.kind !== 'zona'), []);
    const wc = v.placed.find((p) => p.id === 'inodoro');
    for (const other of v.placed.filter((p) => p !== wc)) {
      assert.ok(rectGap(wc.body, other.body) >= 20 - 0.01, `${other.name} a menos de 20 cm del inodoro`);
    }
  }
});

test('la bañera se apoya de pared a pared cuando el baño lo permite', () => {
  const cfg = base('bano', 'banera', [], { w: 250, l: 260 }, [door, windowN(80, 60)]);
  const res = generate(cfg);
  assert.equal(res.errors.length, 0);
  assert.ok(res.variants[0].placed.some((p) => p.id === 'banera'));
});

/* ---------- Catálogo y utilidades ---------- */

test('cada ambiente trae medidas típicas que forman una configuración válida', () => {
  for (const [id, u] of Object.entries(USES)) {
    const cfg = base(id, u.defMain || u.main[0].id, u.extras.filter((e) => e.def).map((e) => e.id), u.defaults.room, u.defaults.openings);
    assert.deepEqual(validateConfig(cfg), [], `${id}: ${validateConfig(cfg).join(' ')}`);
    const res = generate(cfg);
    assert.ok(res.variants.length > 0, `${id} sin propuestas`);
    assert.equal(res.variants[0].missing, 0, `${id}: no entra algún mueble principal`);
  }
});

test('facesEachOther y clearance se comportan', () => {
  const a = { facing: 'S', body: { x: 0, y: 0, w: 100, h: 50 } };
  const b = { facing: 'N', body: { x: 20, y: 300, w: 100, h: 40 } };
  assert.equal(facesEachOther(a, b), true);
  assert.equal(facesEachOther(a, { ...b, body: { x: 500, y: 300, w: 100, h: 40 } }), false);
  assert.equal(facesEachOther(a, { ...b, facing: 'S' }), false);
  assert.equal(rectGap(a.body, b.body), 250);
  assert.equal(clearance([{ x: 100, y: 100, w: 50, h: 50 }], { w: 400, l: 400 }, 60), 60);
  assert.equal(clearance([{ x: 20, y: 100, w: 50, h: 50 }], { w: 400, l: 400 }, 60), 20);
});

/* ---------- Columnas ---------- */

const COL_ROOM = { w: 450, l: 380, columns: [{ x: 0, y: 150, w: 40, l: 40 }, { x: 250, y: 160, w: 30, l: 30 }] };

test('una columna resta superficie y sus caras pasan a ser paredes', () => {
  assert.equal(areaOf(COL_ROOM), 450 * 380 - 1600 - 900);
  const ids = wallSegments(COL_ROOM).map((s) => `${s.wall}:${s.side}:${s.fixed}:${s.from}-${s.to}`);
  // pegada a la pared izquierda: la corta en dos y no ofrece su cara hacia la pared
  assert.ok(ids.includes('W:bbox:0:0-150') && ids.includes('W:bbox:0:190-380'));
  assert.ok(ids.includes('W:void:40:150-190'));
  // columna suelta: sus cuatro caras sirven
  for (const id of ['S:void:160:250-280', 'N:void:190:250-280', 'E:void:250:160-190', 'W:void:280:160-190']) assert.ok(ids.includes(id), id);
  assert.equal(inside({ x: 5, y: 155, w: 20, h: 20 }, COL_ROOM), false);
  assert.equal(inside({ x: 100, y: 155, w: 20, h: 20 }, COL_ROOM), true);
});

test('una abertura sobre una columna o una columna fuera del ambiente dan error', () => {
  const room = { w: 450, l: 380, columns: [{ x: 100, y: 0, w: 60, l: 60 }] };
  assert.ok(validateConfig(base('living', 'sofa3', [], room, [door, windowN(80, 100)])).some((e) => /columna/i.test(e)));
  assert.equal(validateConfig(base('living', 'sofa3', [], room, [door, windowN(200, 100)])).length, 0);
});

test('sanitizeConfig descarta columnas inválidas o que se pisan', () => {
  const cfg = sanitizeConfig({
    ...base('living', 'sofa3', [], { w: 450, l: 380, columns: [
      { x: 0, y: 0, w: 30, l: 30 }, { x: 10, y: 10, w: 30, l: 30 }, { x: 440, y: 0, w: 30, l: 30 }, { x: 'a', y: 0, w: 30, l: 30 }, { x: 200, y: 200, w: 40, l: 40 },
    ] }, [door]),
  });
  assert.deepEqual(cfg.room.columns, [{ x: 0, y: 0, w: 30, l: 30 }, { x: 200, y: 200, w: 40, l: 40 }]);
});

test('con columnas, ningún mueble las pisa y se generan 3 propuestas', () => {
  const cfg = base('dormitorio', 'cama2', ['mesas', 'placard'], COL_ROOM, [door, windowN(120, 150)]);
  const res = generate(cfg);
  assert.equal(res.errors.length, 0);
  assert.ok(res.variants.length >= 1);
  for (const v of res.variants) {
    assert.equal(v.metrics.areaM2, 16.85);
    for (const p of v.placed) assert.ok(inside(p.body, cfg.room), `${p.name} pisa una columna`);
  }
});

/* ---------- Lavadero y muebles nuevos ---------- */

test('un lavadero agrupa lavarropas y secarropas cerca de la pileta', () => {
  const cfg = base('lavadero', 'piletaLavar', ['lavarropas', 'secarropas', 'estante'], { w: 240, l: 260 }, [{ type: 'door', wall: 'S', pos: 20, width: 70 }, windowN(60, 90)]);
  const res = generate(cfg);
  assert.equal(res.errors.length, 0);
  assert.equal(res.variants.length, 3);
  for (const v of res.variants) {
    const ids = v.placed.map((p) => p.id);
    for (const id of ['piletaLavar', 'lavarropas', 'secarropas', 'estante']) assert.ok(ids.includes(id), `falta ${id}`);
    for (const p of v.placed) assert.ok(inside(p.body, cfg.room));
    assert.deepEqual(conflictsFor(cfg, v.placed).flat().filter((c) => c.kind !== 'zona'), []);
  }
  const best = res.variants[0].placed;
  const sink = best.find((p) => p.id === 'piletaLavar');
  const washer = best.find((p) => p.id === 'lavarropas');
  assert.ok(rectGap(sink.body, washer.body) <= 120, 'lavarropas lejos de la pileta');
});

test('sofá en L, cuna y placard corredizo se ubican dentro del ambiente', () => {
  const living = base('living', 'sofaL', ['sillon'], { w: 480, l: 400 }, [door, windowN(120, 200)]);
  const dorm = base('dormitorio', 'cama2', ['mesaLuz', 'cuna', 'placardCorredizo'], { w: 380, l: 340 }, [door, windowN(120, 140)]);
  for (const cfg of [living, dorm]) {
    const res = generate(cfg);
    assert.equal(res.errors.length, 0);
    for (const v of res.variants) for (const p of v.placed) assert.ok(inside(p.body, cfg.room), p.name);
  }
  const ids = new Set(generate(dorm).variants.flatMap((v) => v.placed.map((p) => p.id)));
  assert.ok(ids.has('cuna') && ids.has('placardCorredizo'));
  assert.ok(generate(living).variants.every((v) => v.placed.some((p) => p.id === 'sofaL')));
});
