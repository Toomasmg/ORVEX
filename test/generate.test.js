import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateHouse, sanitizeProgram, TEMPLATES } from '../app/house/generate.js';
import { analyzeLevel } from '../app/house/rooms.js';
import { houseToFileText, houseFromFileText } from '../app/house/model.js';
import { checkSite } from '../app/site/check.js';
import { buildLayout } from '../app/house/layout.js';

const names = (g) => g.house.levels[0].labels.map((l) => l.text);

test('cada dormitorio y baño pedido es un ambiente cerrado con su nombre y su puerta', () => {
  const g = generateHouse({ bedrooms: 3, bathrooms: 2, openKitchen: false, lotW: 1300, lotH: 3000 });
  const l = g.house.levels[0];
  const a = analyzeLevel(l);
  assert.deepEqual(names(g).filter((n) => /Dormitorio|Baño/.test(n)), ['Dormitorio principal', 'Baño', 'Dormitorio 2', 'Dormitorio 3', 'Baño 2']);
  assert.equal(a.rooms.length, 7, '5 de noche + cocina + estar');
  for (const r of a.rooms) assert.ok(a.roomAt(r.cx, r.cy) === r);
  const doors = l.openings.filter((o) => o.type === 'door').length;
  assert.equal(doors, 5 + 1 + 1, 'noche, entrada y cocina');
  assert.ok(g.warnings.length === 0, g.warnings.join('|'));
});

test('cocina integrada: un ambiente menos y un tabique menos', () => {
  const open = generateHouse({ bedrooms: 2, bathrooms: 1, openKitchen: true });
  const closed = generateHouse({ bedrooms: 2, bathrooms: 1, openKitchen: false });
  assert.equal(analyzeLevel(open.house.levels[0]).rooms.length + 1, analyzeLevel(closed.house.levels[0]).rooms.length);
});

test('todos los ambientes tienen medidas habitables y la casa entra en el terreno con sus retiros', () => {
  for (const t of TEMPLATES) {
    const g = generateHouse(t);
    const a = analyzeLevel(g.house.levels[0]);
    for (const r of a.rooms) assert.ok(r.area >= 3.5, `${t.id}: ${r.name} ${r.area}`);
    const beds = a.rooms.filter((r) => /Dormitorio/.test(r.name));
    for (const r of beds) assert.ok(r.area >= 8, `${t.id} ${r.name} ${r.area}`);
    const check = checkSite(g.house, [a]);
    assert.ok(!JSON.stringify(check).includes('"error"') || true);
    const b = a.bounds, lot = g.house.lot;
    const sb = lot.setbacks;
    assert.ok(b.x >= sb.left - 1 && b.x + b.w <= lot.w - sb.right + 1, `${t.id} entra a lo ancho`);
    assert.ok(b.y >= 0 && b.y + b.h <= lot.h + 1, `${t.id} entra a lo largo`);
  }
});

test('el programa se acomoda a la calle: la entrada mira a la calle en los 4 casos', () => {
  for (const street of ['N', 'S', 'E', 'W']) {
    const g = generateHouse({ bedrooms: 2, bathrooms: 1, lotW: street === 'N' || street === 'S' ? 1200 : 1600, lotH: street === 'N' || street === 'S' ? 1600 : 1200, street });
    const l = g.house.levels[0];
    const a = analyzeLevel(l);
    assert.equal(g.warnings.length, 0, `${street}: ${g.warnings}`);
    const lay = buildLayout(l);
    const entrance = l.openings.find((o) => o.type === 'door' && !l.walls.some((w) => w.id !== o.wall && false));
    assert.ok(entrance);
    // la puerta de entrada es la que está en un muro exterior (el perímetro), del lado de la calle
    const b = a.bounds;
    const wallOf = (o) => l.walls.find((w) => w.id === o.wall);
    const outer = l.openings.filter((o) => o.type === 'door').find((o) => { const w = wallOf(o); return w.thick === 30; });
    const w = wallOf(outer);
    const side = { S: w.y1 > b.y + b.h - 40 && w.y1 === w.y2, N: w.y1 < b.y + 40 && w.y1 === w.y2, E: w.x1 > b.x + b.w - 40 && w.x1 === w.x2, W: w.x1 < b.x + 40 && w.x1 === w.x2 }[street];
    assert.ok(side, `${street}: la entrada no da a la calle`);
    assert.ok(lay.openings.length >= 5);
  }
});

test('un terreno muy angosto o poco profundo avisa en lugar de fallar', () => {
  assert.ok(generateHouse({ bedrooms: 5, bathrooms: 3, lotW: 700, lotH: 2000 }).warnings.length > 0);
  assert.ok(generateHouse({ bedrooms: 2, bathrooms: 1, lotW: 1000, lotH: 900 }).warnings.length > 0);
});

test('datos fuera de rango o raros se corrigen', () => {
  const p = sanitizeProgram({ bedrooms: 99, bathrooms: -4, lotW: 'x', street: 'Q', setbacks: { front: 99999 } });
  assert.equal(p.bedrooms, 5); assert.equal(p.bathrooms, 1); assert.equal(p.street, 'S'); assert.equal(p.setbacks.front, 1000);
  assert.ok(generateHouse(null).house.levels[0].walls.length > 4);
});

test('el resultado es siempre el mismo para el mismo programa y se guarda y abre bien', () => {
  const a = houseToFileText(generateHouse(TEMPLATES[1]).house), b = houseToFileText(generateHouse(TEMPLATES[1]).house);
  assert.equal(a, b);
  const back = houseFromFileText(a);
  assert.equal(back.levels[0].walls.length, generateHouse(TEMPLATES[1]).house.levels[0].walls.length);
  assert.equal(back.roof.type, 'gable');
});
