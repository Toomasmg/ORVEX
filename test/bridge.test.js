import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roomToConfig, variantPieces, furnishRoom, roomIntoHouse, useForName } from '../app/bridge/room-house.js';
import { generateHouse } from '../app/house/generate.js';
import { analyzeLevel } from '../app/house/rooms.js';
import { newHouse, houseToFileText, houseFromFileText } from '../app/house/model.js';
import { sanitizeConfig } from '../app/config.js';
import { generate } from '../app/engine/index.js';
import { furnitureRect } from '../app/furniture/model.js';
import { buildHouseDrawing } from '../app/house/export.js';
import { houseBoxes } from '../app/house/iso.js';

test('nombre del ambiente → uso del diseñador', () => {
  assert.equal(useForName('Dormitorio principal'), 'dormitorio');
  assert.equal(useForName('Baño 2'), 'bano');
  assert.equal(useForName('Estar - comedor - cocina'), 'living');
  assert.equal(useForName('Cocina'), 'cocina');
  assert.equal(useForName('Estudio'), 'oficina');
});

test('un dormitorio de la casa se amobla con el diseñador y los muebles quedan adentro', () => {
  const g = generateHouse({ bedrooms: 2, bathrooms: 1, lotW: 1200, lotH: 3000 });
  const level = g.house.levels[0];
  const an = analyzeLevel(level);
  const room = an.rooms.find((r) => r.name === 'Dormitorio principal');
  const r = roomToConfig(level, room);
  assert.ok(!('error' in r), 'error' in r ? r.error : '');
  const cfg = sanitizeConfig(r.cfg);
  assert.ok(cfg, 'la configuración es válida');
  assert.equal(cfg.use, 'dormitorio');
  assert.ok(cfg.openings.some((o) => o.type === 'door'), 'trae la puerta del ambiente');
  assert.ok(cfg.openings.some((o) => o.type === 'window'), 'y su ventana');
  const out = generate(cfg);
  assert.deepEqual(out.errors, []);
  const pieces = variantPieces(out.variants[0], cfg.style);
  assert.ok(pieces.some((p) => /Cama/.test(p.label)));
  const n = furnishRoom(g.house, level, r.target, pieces);
  assert.equal(n, pieces.length);
  for (const f of level.furniture) {
    const q = furnitureRect(f);
    assert.ok(q.x >= r.target.x - 1 && q.y >= r.target.y - 1 && q.x + q.w <= r.target.x + r.target.w + 1 && q.y + q.h <= r.target.y + r.target.l + 1, `${f.label} se sale del ambiente`);
  }
  // otra vez: reemplaza, no duplica
  furnishRoom(g.house, level, r.target, pieces);
  assert.equal(level.furniture.length, pieces.length);
  // se guardan, se exportan y se ven en 3D
  const back = houseFromFileText(houseToFileText(g.house));
  assert.equal(back.levels[0].furniture.length, pieces.length);
  assert.equal(back.levels[0].furniture[0].type, 'pieza');
  assert.ok(buildHouseDrawing({ level, analysis: analyzeLevel(level) }).entities.length > 0);
  assert.ok(houseBoxes(g.house, [analyzeLevel(level)]).some((b) => b.furn));
});

test('un ambiente diseñado aparte se dibuja en el plano, con su L, aberturas y muebles', () => {
  const h = newHouse(); const level = h.levels[0];
  const cfg = sanitizeConfig({ use: 'living', room: { w: 500, l: 400, notch: { corner: 'NE', w: 150, l: 120 } }, openings: [{ type: 'door', wall: 'S', pos: 40, width: 80 }, { type: 'window', wall: 'W', pos: 150, width: 120 }] });
  const out = generate(cfg);
  const res = roomIntoHouse(h, level, cfg, variantPieces(out.variants[0], cfg.style));
  assert.equal(res.walls, 6, 'una L tiene 6 muros');
  assert.equal(level.openings.length, 2);
  const an = analyzeLevel(level);
  assert.equal(an.rooms.length, 1);
  const area = an.rooms[0].area;
  assert.ok(Math.abs(area - (5 * 4 - 1.5 * 1.2)) < 0.3, `superficie ${area}`);
  assert.equal(an.rooms[0].name, 'Living');
  assert.ok(level.furniture.length >= 2);
  // un segundo ambiente va a la derecha del primero, sin pisarlo
  const res2 = roomIntoHouse(h, level, cfg, []);
  assert.ok(res2.target.x > res.target.x + 500);
});

test('las medidas que van al diseñador son múltiplos de 5 cm (lo que acepta su formulario)', () => {
  const g = generateHouse({ bedrooms: 2, bathrooms: 1, lotW: 1200, lotH: 3000 });
  const level = g.house.levels[0];
  for (const room of analyzeLevel(level).rooms.filter((r) => r.rect)) {
    const r = roomToConfig(level, room);
    if ('error' in r) continue;
    const { w, l } = r.cfg.room;
    assert.ok(w % 5 === 0 && l % 5 === 0 && w <= room.bbox.w && l <= room.bbox.h, `${room.name}: ${w} × ${l}`);
    for (const o of r.cfg.openings) assert.ok(o.pos % 5 === 0 && o.width % 5 === 0 && o.pos + o.width <= (o.wall === 'N' || o.wall === 'S' ? w : l), JSON.stringify(o));
  }
});
