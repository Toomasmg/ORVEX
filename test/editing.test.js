import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  generate, repose, newPiece, centerOf, rotateFacing, evaluateLayout, conflictsFor, findSpot, inside,
} from '../app/engine/index.js';
import { spread } from '../app/engine/index.js';
import {
  sanitizeConfig, sanitizePieces, encodeCfg, decodeCfg, sanitizeProject, projectToFileText, projectFromFileText,
} from '../app/config.js';

const cfg = {
  use: 'living', main: 'sofa3', extras: [], style: 'nordico',
  room: { w: 450, l: 380 },
  openings: [{ type: 'door', wall: 'S', pos: 30, width: 80 }, { type: 'window', wall: 'N', pos: 130, width: 160 }],
};
const best = () => generate(cfg).variants[0];

test('una propuesta generada no tiene problemas duros', () => {
  const v = best();
  const hard = conflictsFor(cfg, v.placed).flat().filter((c) => c.kind !== 'zona');
  assert.deepEqual(hard, []);
});

test('repose conserva el centro y recalcula cuerpo y zona de uso', () => {
  const p = best().placed.find((q) => q.id === 'sofa3');
  const c = centerOf(p);
  const same = repose(p, c.cx, c.cy, p.facing);
  assert.deepEqual(same.body, p.body);
  const turned = repose(p, c.cx, c.cy, rotateFacing(p.facing));
  assert.equal(turned.body.w, p.body.h);
  assert.equal(turned.body.h, p.body.w);
});

test('rotar cuatro veces vuelve a la orientación original', () => {
  let f = 'S';
  for (let i = 0; i < 4; i++) f = rotateFacing(f);
  assert.equal(f, 'S');
});

test('mover un mueble encima de otro se detecta como choque', () => {
  const v = best();
  const rack = v.placed.findIndex((q) => q.id === 'rackTv');
  const sofa = v.placed.findIndex((q) => q.id === 'sofa3');
  const c = centerOf(v.placed[rack]);
  const moved = v.placed.map((p, i) => (i === sofa ? repose(p, c.cx, c.cy, p.facing) : p));
  const ev = evaluateLayout(cfg, moved);
  assert.ok(ev.conflicts[sofa].some((x) => x.kind === 'choca'));
  assert.ok(ev.warnings.some((w) => /choca/.test(w)));
});

test('un mueble fuera del ambiente se detecta', () => {
  const p = repose(newPiece('sofa3'), -200, 100, 'S');
  assert.ok(conflictsFor(cfg, [p])[0].some((x) => x.kind === 'fuera'));
});

test('findSpot devuelve un lugar sin problemas nuevos, o null si no hay', () => {
  const v = best();
  const spot = findSpot(cfg, v.placed, 'biblioteca');
  assert.ok(spot);
  assert.ok(inside(spot.body, cfg.room));
  const before = conflictsFor(cfg, v.placed).flat().length;
  assert.equal(conflictsFor(cfg, [...v.placed, spot]).flat().length, before);

  const tiny = { ...cfg, room: { w: 160, l: 160 }, openings: [{ type: 'door', wall: 'S', pos: 40, width: 80 }] };
  assert.equal(findSpot(tiny, [], 'mesa8'), null);
});

test('sanitizeConfig descarta lo inválido y recorta lo excesivo', () => {
  assert.equal(sanitizeConfig(null), null);
  assert.equal(sanitizeConfig({ use: 'inexistente' }), null);
  assert.equal(sanitizeConfig({ ...cfg, room: { w: 5, l: 400 } }), null);
  const dirty = sanitizeConfig({
    ...cfg, main: 'malicioso', style: '<img onerror=x>', extras: ['sillon', 'sillon', 'zzz'],
    openings: [...cfg.openings, { type: 'x', wall: 'N', pos: 1, width: 80 }, ...Array(30).fill(cfg.openings[0])],
  });
  assert.equal(dirty.main, 'sofa3');
  assert.equal(dirty.style, 'nordico');
  assert.deepEqual(dirty.extras, ['sillon']);
  assert.ok(dirty.openings.length <= 12);
});

test('el enlace compartible ida y vuelta conserva la configuración', () => {
  const clean = sanitizeConfig(cfg);
  assert.deepEqual(decodeCfg(encodeCfg(clean)), clean);
  assert.equal(decodeCfg('%%%no-es-base64%%%'), null);
});

test('sanitizePieces ignora muebles desconocidos y coordenadas absurdas', () => {
  const out = sanitizePieces([
    { id: 'sofa3', cx: 100, cy: 100, facing: 'S' },
    { id: 'no-existe', cx: 1, cy: 1 },
    { id: 'rackTv', cx: 1e9, cy: 0 },
    { id: 'sillon', cx: 50, cy: 50, facing: 'Z' },
  ]);
  assert.deepEqual(out.map((p) => p.id), ['sofa3', 'sillon']);
  assert.equal(out[1].facing, 'S');
});

const compactPieces = (placed) => placed.map((p) => ({ id: p.id, ...centerOf(p), facing: p.facing }));
const sampleProject = () => {
  const v = best();
  return {
    name: 'Mi living', savedAt: 1700000000000, cfg, current: 0,
    variants: [{ label: 'Propuesta A', title: v.title, edited: false, pieces: compactPieces(v.placed), orig: compactPieces(v.placed) }],
  };
};

test('un proyecto exportado e importado queda igual', () => {
  const project = sampleProject();
  const back = projectFromFileText(projectToFileText(project));
  assert.equal(back.name, 'Mi living');
  assert.deepEqual(back.cfg, sanitizeConfig(cfg));
  assert.equal(back.variants.length, 1);
  assert.equal(back.variants[0].pieces.length, project.variants[0].pieces.length);
});

test('un archivo de proyecto dañado o ajeno se rechaza sin romper', () => {
  assert.equal(projectFromFileText('no es json'), null);
  assert.equal(projectFromFileText('{"format":"otra-cosa","version":1}'), null);
  assert.equal(projectFromFileText(JSON.stringify({ format: 'orvex-project', version: 99, project: {} })), null);
  assert.equal(projectFromFileText(JSON.stringify({ format: 'orvex-project', version: 1, project: { cfg: { use: 'nada' } } })), null);
});

test('sanitizeProject recorta nombres, variantes y muebles inválidos', () => {
  const dirty = sanitizeProject({
    ...sampleProject(),
    name: 'x'.repeat(500),
    current: 99,
    variants: [...Array(10).fill(sampleProject().variants[0]), { label: 'vacía', pieces: [{ id: 'inexistente', cx: 1, cy: 1 }] }],
  });
  assert.equal(dirty.name.length, 60);
  assert.ok(dirty.variants.length <= 3);
  assert.equal(dirty.current, dirty.variants.length - 1);
});

test('las 3 propuestas de un living amplio se diferencian entre sí', () => {
  const vs = generate(cfg).variants;
  assert.equal(vs.length, 3);
  for (let i = 0; i < vs.length; i++) {
    for (let j = i + 1; j < vs.length; j++) assert.ok(spread(vs[i], vs[j]) >= 150, `propuestas ${i} y ${j} muy parecidas`);
  }
});
