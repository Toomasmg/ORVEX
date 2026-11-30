import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generate, overlap, inside, openingRect, notchRect } from '../app/engine/index.js';
import { PIECES, USES } from '../app/catalog.js';

function lcg(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}
const pick = (r, a) => a[Math.floor(r() * a.length)];
const wallLen = (w, room) => (w === 'N' || w === 'S' ? room.w : room.l);

function randomCase(r) {
  const use = pick(r, Object.keys(USES));
  const u = USES[use];
  const room = { w: 220 + Math.floor(r() * 50) * 10, l: 220 + Math.floor(r() * 40) * 10 };
  if (r() < 0.35) { // ambiente en L: recorte de una esquina que deja al menos 1 m
    const maxW = room.w - 100, maxL = room.l - 100;
    room.notch = {
      corner: pick(r, ['NW', 'NE', 'SW', 'SE']),
      w: 60 + Math.floor((r() * (maxW - 60)) / 10) * 10,
      l: 60 + Math.floor((r() * (maxL - 60)) / 10) * 10,
    };
  }
  if (r() < 0.35) { // 1 o 2 columnas (o salientes) que no se pisan con el recorte ni entre sí
    const taken = room.notch ? [{ ...notchRect(room) }] : [];
    room.columns = [];
    for (let k = 0, n = 1 + Math.floor(r() * 2); k < n; k++) {
      const w = 30 + Math.floor(r() * 4) * 10, l = 30 + Math.floor(r() * 4) * 10;
      const c = { x: Math.floor((r() * (room.w - w)) / 5) * 5, y: Math.floor((r() * (room.l - l)) / 5) * 5, w, l };
      const box = { x: c.x, y: c.y, w, h: l };
      if (taken.some((t) => overlap(box, t))) continue;
      taken.push(box);
      room.columns.push(c);
    }
    if (!room.columns.length) delete room.columns;
  }
  const mk = (type) => {
    const wall = pick(r, ['N', 'E', 'S', 'W']);
    const width = type === 'door' ? 80 : 100 + Math.floor(r() * 8) * 10;
    const len = wallLen(wall, room);
    const pos = Math.floor((r() * (len - width)) / 5) * 5;
    return { type, wall, pos, width };
  };
  const openings = [mk('door'), mk('window')];
  if (r() < 0.4) openings.push(mk('window'));
  const main = pick(r, u.main).id;
  const extras = u.extras.filter(() => r() < 0.6).map((e) => e.id);
  return { use, main, extras, style: 'nordico', room, openings };
}

function checkVariant(cfg, v) {
  const doorZones = cfg.openings.filter((o) => o.type === 'door').map((o) => openingRect(cfg.room, o, o.width));
  const winStrips = cfg.openings.filter((o) => o.type === 'window').map((o) => openingRect(cfg.room, o, 25));
  for (const p of v.placed) {
    assert.ok(inside(p.body, cfg.room), `${p.name} fuera del ambiente`);
    for (const z of doorZones) assert.ok(!overlap(p.body, z), `${p.name} pisa el giro de la puerta`);
    if (PIECES[p.id].tall) for (const z of winStrips) assert.ok(!overlap(p.body, z), `${p.name} tapa una ventana`);
    if (p.front0 > 0) assert.ok(inside(p.front, cfg.room), `zona de uso de ${p.name} fuera del ambiente`);
    for (const c of p.chairs || []) assert.ok(inside(c, cfg.room), 'silla fuera del ambiente');
  }
  for (let i = 0; i < v.placed.length; i++) {
    for (let j = i + 1; j < v.placed.length; j++) {
      const a = v.placed[i], b = v.placed[j];
      assert.ok(!overlap(a.body, b.body), `${a.name} y ${b.name} se superponen`);
      for (const c of a.chairs || []) assert.ok(!overlap(c, b.body), `silla pisa ${b.name}`);
      for (const c of b.chairs || []) assert.ok(!overlap(c, a.body), `silla pisa ${a.name}`);
      const allowA = PIECES[a.id].allow || [], allowB = PIECES[b.id].allow || [];
      if (a.front0 > 0 && !allowA.includes(b.id)) assert.ok(!overlap(a.front, b.body), `${b.name} invade la zona de uso de ${a.name}`);
      if (b.front0 > 0 && !allowB.includes(a.id)) assert.ok(!overlap(b.front, a.body), `${a.name} invade la zona de uso de ${b.name}`);
      // espacio lateral reglamentario (inodoro, bidet)
      for (const [x, y] of [[a, b], [b, a]]) {
        const side = PIECES[x.id].side;
        if (!side) continue;
        const horizontal = x.facing === 'N' || x.facing === 'S';
        const zone = horizontal
          ? { x: x.body.x - side, y: x.body.y, w: x.body.w + 2 * side, h: x.body.h }
          : { x: x.body.x, y: x.body.y - side, w: x.body.w, h: x.body.h + 2 * side };
        assert.ok(!overlap(zone, y.body), `${y.name} invade el espacio lateral de ${x.name}`);
      }
    }
  }
}

test('400 ambientes aleatorios (incluidos en L, cocinas y baños) respetan las restricciones duras', () => {
  const r = lcg(2026);
  let valid = 0, withVariants = 0, withNotch = 0, withColumns = 0;
  for (let i = 0; i < 400; i++) {
    const cfg = randomCase(r);
    const res = generate(cfg);
    if (res.errors.length) continue;
    valid++;
    if (cfg.room.notch) withNotch++;
    if (cfg.room.columns) withColumns++;
    for (const v of res.variants) checkVariant(cfg, v);
    if (res.variants.length) withVariants++;
  }
  assert.ok(valid > 250, `solo ${valid} casos válidos`);
  assert.ok(withNotch > 50, `solo ${withNotch} casos en L`);
  assert.ok(withColumns > 40, `solo ${withColumns} casos con columnas`);
  assert.equal(withVariants, valid, 'todo caso válido devuelve propuestas');
});

test('un living amplio ubica TV, sofá y mesa ratona', () => {
  const res = generate({
    use: 'living', main: 'sofa3', extras: ['sillon'], style: 'nordico',
    room: { w: 450, l: 380 },
    openings: [{ type: 'door', wall: 'S', pos: 30, width: 80 }, { type: 'window', wall: 'N', pos: 130, width: 160 }],
  });
  assert.equal(res.errors.length, 0);
  assert.ok(res.variants.length >= 1);
  const ids = res.variants[0].placed.map((p) => p.id);
  for (const id of ['rackTv', 'sofa3', 'mesaRatona']) assert.ok(ids.includes(id), `falta ${id}`);
  assert.ok(res.variants[0].metrics.reachablePct >= 90);
});

test('sin puerta devuelve error claro', () => {
  const res = generate({
    use: 'living', main: 'sofa3', extras: [], style: 'nordico', room: { w: 400, l: 400 },
    openings: [{ type: 'window', wall: 'N', pos: 100, width: 100 }],
  });
  assert.ok(res.errors.some((e) => /puerta/i.test(e)));
});

test('un ambiente diminuto avisa en vez de romperse', () => {
  const res = generate({
    use: 'dormitorio', main: 'cama3', extras: ['placard'], style: 'nordico', room: { w: 200, l: 200 },
    openings: [{ type: 'door', wall: 'S', pos: 20, width: 80 }],
  });
  assert.equal(res.errors.length, 0);
  assert.ok(res.variants[0].warnings.length > 0);
});
