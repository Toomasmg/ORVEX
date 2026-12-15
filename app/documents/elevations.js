// Fachadas y cortes de una casa como dibujo técnico neutro (el mismo formato que usan export/dxf.js, export/pdf.js y export/svg.js).
// Todo en cm; en el dibujo el eje y apunta hacia abajo, así que la altura z se dibuja en -z (el piso del nivel 0 es y = 0).
// Sin DOM. Se apoya en las cajas de iso.js (muros partidos por las aberturas, losas, escaleras) y en la geometría del techo.
import { fmtM } from '../units.js';
import { poly, text } from '../export/drawing.js';
import { houseBoxes, topSlabBoxes, SLAB } from '../house/iso.js';
import { analyzeLevel, levelBounds } from '../house/rooms.js';
import { elevationOf, openingGeometry, isHoriz, wallOf, isFree } from '../house/model.js';
import { roofGeometry } from '../roof/geometry.js';
import { houseBounds, terrainHeightCm } from '../site/model.js';

const WALL_RGB = [0.9, 0.89, 0.86];
const CUT_RGB = [0.16, 0.16, 0.19];
const GLASS_RGB = [0.75, 0.88, 0.96];
const DOOR_RGB = [0.62, 0.46, 0.3];
const ROOF_RGB = [0.72, 0.36, 0.24];
const SIDE_NAME = { N: 'Norte', S: 'Sur', E: 'Este', W: 'Oeste' };
// Hacia dónde mira quien ve cada fachada (vector en el plano, y hacia el sur) y hacia dónde queda su derecha.
const VIEW = { S: { toViewer: [0, 1], right: [1, 0] }, N: { toViewer: [0, -1], right: [-1, 0] }, E: { toViewer: [1, 0], right: [0, -1] }, W: { toViewer: [-1, 0], right: [0, 1] } };
const rnd = (v) => Math.round(v * 10) / 10;

/** Contorno de la unión de rectángulos { u0, u1, z0, z1 }: segmentos [[u, z], [u, z]] sin tramos partidos. */
export function unionOutline(rects) {
  if (!rects.length) return [];
  const us = [...new Set(rects.flatMap((r) => [rnd(r.u0), rnd(r.u1)]))].sort((a, b) => a - b);
  const zs = [...new Set(rects.flatMap((r) => [rnd(r.z0), rnd(r.z1)]))].sort((a, b) => a - b);
  const ui = new Map(us.map((v, i) => [v, i])), zi = new Map(zs.map((v, i) => [v, i]));
  const nu = us.length - 1, nz = zs.length - 1;
  const cell = Array.from({ length: nu }, () => new Uint8Array(nz));
  for (const r of rects) {
    for (let i = ui.get(rnd(r.u0)); i < ui.get(rnd(r.u1)); i++) for (let j = zi.get(rnd(r.z0)); j < zi.get(rnd(r.z1)); j++) cell[i][j] = 1;
  }
  const has = (i, j) => i >= 0 && j >= 0 && i < nu && j < nz && cell[i][j] === 1;
  const vert = new Map(), horiz = new Map(); // coordenada de la línea -> tramos [desde, hasta]
  const push = (map, key, a, b) => { const l = map.get(key) ?? []; l.push([a, b]); map.set(key, l); };
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nz; j++) {
      if (!cell[i][j]) continue;
      if (!has(i - 1, j)) push(vert, us[i], zs[j], zs[j + 1]);
      if (!has(i + 1, j)) push(vert, us[i + 1], zs[j], zs[j + 1]);
      if (!has(i, j - 1)) push(horiz, zs[j], us[i], us[i + 1]);
      if (!has(i, j + 1)) push(horiz, zs[j + 1], us[i], us[i + 1]);
    }
  }
  const merged = (map) => [...map].flatMap(([key, list]) => {
    const out = [];
    for (const [a, b] of list.sort((p, q) => p[0] - q[0])) {
      if (out.length && a <= out.at(-1)[1] + 0.05) out.at(-1)[1] = Math.max(out.at(-1)[1], b); else out.push([a, b]);
    }
    return out.map(([a, b]) => ({ key, a, b }));
  });
  return [
    ...merged(vert).map(({ key, a, b }) => [[key, a], [key, b]]),
    ...merged(horiz).map(({ key, a, b }) => [[a, key], [b, key]]),
  ];
}

const P = (u, z) => [u, -z]; // punto del dibujo

const rectPoly = (layer, u0, z0, u1, z1, extra = {}) => poly(layer, [P(u0, z0), P(u1, z0), P(u1, z1), P(u0, z1)], true, extra);

function perLevel(house, analyses) {
  return house.levels.map((l, i) => analyses?.[i] ?? analyzeLevel(l));
}

/** Rectángulos { u0, u1, z0, z1 } de las cajas, vistos con el vector `right` (la derecha de quien mira). */
function projectBoxes(boxes, right) {
  return boxes.map((b) => {
    const [a, c] = [b.x0 * right[0] + b.y0 * right[1], b.x1 * right[0] + b.y1 * right[1]];
    const [a2, c2] = [b.x0 * right[0] + b.y1 * right[1], b.x1 * right[0] + b.y0 * right[1]];
    const us = [a, c, a2, c2];
    return { u0: Math.min(...us), u1: Math.max(...us), z0: b.z0, z1: b.z1 };
  });
}

const u = (right, x, y) => x * right[0] + y * right[1];

function levelMarks(house, uMin, uMax, entities) {
  const total = house.levels.reduce((s, l) => s + l.height, 0);
  house.levels.forEach((l, i) => {
    const z = elevationOf(house, i);
    entities.push(poly('NIVELES', [P(uMin - 80, z), P(uMax + 60, z)]), text('COTAS', uMax + 70, -z, `${i === 0 ? '+' : '+'}${fmtM(z).replace(' m', '')}`, { size: 8, align: 'l' }));
  });
  // cotas de altura de cada nivel, en cadena a la izquierda
  const x = uMin - 90;
  house.levels.forEach((l, i) => {
    const z0 = elevationOf(house, i), z1 = z0 + l.height;
    entities.push(poly('COTAS', [P(x, z0), P(x, z1)]), poly('COTAS', [P(x - 5, z0), P(x + 5, z0)]), poly('COTAS', [P(x - 5, z1), P(x + 5, z1)]),
      text('COTAS', x - 8, -(z0 + z1) / 2, fmtM(l.height), { size: 8, align: 'c', vertical: true }));
  });
  return total;
}

/**
 * Altura del terreno en función de u (la coordenada horizontal de la vista), o null si el terreno es plano.
 * `point` es un punto del plano de la vista (la cara de la fachada o el plano de corte) y `right` el sentido de u.
 */
function terrainProfile(house, right, point) {
  const slope = house.lot?.slope, b = houseBounds(house);
  if (!slope || !b) return null;
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
  const u0 = u(right, point[0], point[1]);
  return (uu) => terrainHeightCm(slope, cx, cy, point[0] + right[0] * (uu - u0), point[1] + right[1] * (uu - u0));
}

function groundLine(uMin, uMax, entities, terrain = null) {
  const a = uMin - 250, b = uMax + 250;
  const z = terrain ?? (() => 0);
  entities.push(poly('SUELO', [P(a, z(a)), P(b, z(b))]));
  for (let x = a; x < b; x += 40) entities.push(poly('SUELO', [P(x, z(x)), P(x - 25, z(x - 25) - 25)], false, { width: 0.4 }));
  if (terrain) entities.push(text('COTAS', b + 10, -z(b), 'terreno', { size: 7, align: 'l' }));
  return [Math.min(z(a), z(b)), Math.max(z(a), z(b))]; // alturas extremas del terreno, para encuadrar
}

// Cara visible de un polígono del techo (la normal apunta hacia quien mira).
function roofFacing(face, center, toViewer) {
  let nx = 0, ny = 0, nz = 0;
  face.pts.forEach((p, i) => {
    const q = face.pts[(i + 1) % face.pts.length];
    nx += (p[1] - q[1]) * (p[2] + q[2]); ny += (p[2] - q[2]) * (p[0] + q[0]); nz += (p[0] - q[0]) * (p[1] + q[1]);
  });
  const c = face.pts.reduce((s, p) => [s[0] + p[0] / face.pts.length, s[1] + p[1] / face.pts.length, s[2] + p[2] / face.pts.length], [0, 0, 0]);
  const away = (c[0] - center[0]) * nx + (c[1] - center[1]) * ny + (c[2] - center[2]) * nz;
  const sign = nz > 1e-6 ? 1 : nz < -1e-6 ? -1 : away < 0 ? -1 : 1; // hacia arriba o, si es vertical, hacia afuera del techo
  return sign * (nx * toViewer[0] + ny * toViewer[1]) > 1e-6;
}

const titleLines = (house, what, extra) => [
  `ORVEX - ${what}`,
  extra,
  'Esquema orientativo. Las alturas son de referencia: no apto para obra sin la firma de un profesional matriculado.',
];

/**
 * Fachada vista desde `side` ('N' | 'S' | 'E' | 'W'): silueta de la casa, aberturas del muro exterior, techo, niveles y cotas de altura.
 */
export function buildElevation(house, analyses, side) {
  const view = VIEW[side];
  const per = perLevel(house, analyses);
  const entities = [];
  // La silueta es la envolvente de cada nivel (planta × altura): así no se ve a través de las puertas y ventanas hacia el otro lado de la casa.
  const boxes = house.levels.flatMap((l, i) => per[i].footprint.map((r) => ({ x0: r.x, y0: r.y, x1: r.x + r.w, y1: r.y + r.h, z0: elevationOf(house, i), z1: elevationOf(house, i) + l.height })));
  const rects = projectBoxes(boxes, view.right);
  if (!rects.length) return { entities, bounds: { minX: -100, minY: -300, maxX: 300, maxY: 100 }, lines: titleLines(house, `Fachada ${SIDE_NAME[side]}`, 'Sin muros dibujados.') };

  for (const r of rects) entities.push(rectPoly('PAREDES', r.u0, r.z0, r.u1, r.z1, { fillOnly: true, fillColor: WALL_RGB }));

  // Aberturas de los muros que dan a esa fachada (en cada nivel, los más cercanos al borde de ese lado).
  house.levels.forEach((level, i) => {
    const b = levelBounds(level);
    if (!b) return;
    const z = elevationOf(house, i);
    const edge = { N: b.y, S: b.y + b.h, W: b.x, E: b.x + b.w }[side];
    const byId = new Map(level.walls.map((w) => [w.id, w]));
    const outside = (x, y) => !per[i].footprint.some((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
    for (const o of level.openings) {
      const w = byId.get(o.wall) ?? wallOf(level, o.wall);
      if (!w) continue;
      const { a, b: e } = openingGeometry(w, o);
      if (isFree(w)) {
        // muro libre: se ve si la abertura mira hacia este lado y del lado de afuera no hay casa
        const c = Math.hypot(e[0] - a[0], e[1] - a[1]) || 1, nx = -(e[1] - a[1]) / c, ny = (e[0] - a[0]) / c;
        const facing = nx * view.toViewer[0] + ny * view.toViewer[1];
        const mx = (a[0] + e[0]) / 2 + view.toViewer[0] * (w.thick / 2 + 15), my = (a[1] + e[1]) / 2 + view.toViewer[1] * (w.thick / 2 + 15);
        if (Math.abs(facing) < 0.35 || !outside(mx, my)) continue;
      } else {
        const faces = side === 'N' || side === 'S' ? isHoriz(w) : !isHoriz(w);
        const c = side === 'N' || side === 'S' ? w.y1 : w.x1;
        const near = side === 'N' || side === 'W' ? c <= edge + w.thick : c >= edge - w.thick;
        if (!faces || !near) continue;
      }
      const [u0, u1] = [u(view.right, a[0], a[1]), u(view.right, e[0], e[1])].sort((p, q) => p - q);
      const z0 = z + o.sill, z1 = z + o.sill + o.h;
      entities.push(rectPoly('ABERTURAS', u0, z0, u1, z1, { fillOnly: true, fillColor: o.type === 'window' ? GLASS_RGB : DOOR_RGB }));
      entities.push(rectPoly('ABERTURAS', u0, z0, u1, z1));
      if (o.type === 'window') entities.push(poly('ABERTURAS', [P((u0 + u1) / 2, z0), P((u0 + u1) / 2, z1)], false, { width: 0.5 }));
    }
  });
  entities.push(...unionOutline(rects).map((seg) => poly('PAREDES', seg.map(([a, z]) => P(a, z)))));

  // Techo
  const roof = roofGeometry(house);
  let top = Math.max(...rects.map((r) => r.z1));
  if (roof) {
    const center = [roof.center?.[0] ?? 0, roof.center?.[1] ?? 0, roof.z0];
    const visible = roof.faces.filter((fc) => roofFacing(fc, center, view.toViewer));
    for (const fc of visible) {
      const pts = fc.pts.map(([x, y, zz]) => P(u(view.right, x, y), zz));
      entities.push(poly('TECHO', pts, true, { fillOnly: true, fillColor: fc.kind === 'slope' ? ROOF_RGB : WALL_RGB }));
    }
    for (const fc of visible) entities.push(poly('TECHO', fc.pts.map(([x, y, zz]) => P(u(view.right, x, y), zz)), true));
    top = Math.max(top, ...roof.faces.flatMap((fc) => fc.pts.map((p) => p[2])));
  }

  const uMin = Math.min(...rects.map((r) => r.u0)), uMax = Math.max(...rects.map((r) => r.u1));
  const roofU = roof ? roof.faces.flatMap((fc) => fc.pts.map((p) => u(view.right, p[0], p[1]))) : [];
  const lo = Math.min(uMin, ...roofU), hi = Math.max(uMax, ...roofU);
  levelMarks(house, lo, hi, entities);
  const hb = houseBounds(house);
  const front = hb ? [hb.x + hb.w / 2 + view.toViewer[0] * (hb.w / 2), hb.y + hb.h / 2 + view.toViewer[1] * (hb.h / 2)] : [0, 0];
  const [gLow, gHigh] = groundLine(lo, hi, entities, terrainProfile(house, view.right, front));
  top = Math.max(top, gHigh);
  if (roof && top > house.levels.reduce((s, l) => s + l.height, 0) + 1) {
    const total = house.levels.reduce((s, l) => s + l.height, 0);
    entities.push(poly('NIVELES', [P(lo - 80, top), P(hi + 60, top)]), text('COTAS', hi + 70, -top, `+${fmtM(top).replace(' m', '')} cumbrera`, { size: 8, align: 'l' }),
      text('COTAS', lo - 98, -(total + top) / 2, `techo ${fmtM(top - total)}`, { size: 7, align: 'c', vertical: true }));
  }
  const bounds = { minX: lo - 330, minY: -top - 110, maxX: hi + 320, maxY: Math.max(70, 60 - gLow) };
  return { entities, bounds, lines: titleLines(house, `Fachada ${SIDE_NAME[side]}`, `Altura total ${fmtM(top)} sobre el nivel del piso terminado - vista desde el ${SIDE_NAME[side].toLowerCase()}`) };
}

// Intersección del polígono 3D (puntos [x, y, z]) con el plano x = at o y = at, como segmento [[u, z], [u, z]] o null.
function planeSegment(pts, axis, at, right) {
  const k = axis === 'EW' ? 1 : 0; // EW corta en y; NS corta en x
  const out = [];
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length];
    const d0 = p[k] - at, d1 = q[k] - at;
    if (d0 === 0) out.push(p);
    if (d0 * d1 < 0) { const t = d0 / (d0 - d1); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]); }
  });
  const uniq = out.filter((p, i) => out.findIndex((q) => Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) + Math.abs(q[2] - p[2]) < 0.01) === i);
  if (uniq.length < 2) return null;
  const sorted = uniq.map((p) => [u(right, p[0], p[1]), p[2]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return [sorted[0], sorted.at(-1)];
}

/**
 * Corte por el plano `cut` ({ axis, at, label }). EW: línea de corte horizontal en y = at, se mira al norte (derecha = este).
 * NS: línea vertical en x = at, se mira al oeste (derecha = norte). Lo cortado se rellena oscuro; lo que queda detrás, en gris.
 */
export function buildSection(house, analyses, cut) {
  const ew = cut.axis === 'EW';
  const right = ew ? [1, 0] : [0, -1];
  const per = perLevel(house, analyses);
  const boxes = [...houseBoxes(house, per, () => false).filter((b) => !b.floor && !b.furn), ...topSlabBoxes(house, per)];
  const lo = (b) => (ew ? b.y0 : b.x0), hi = (b) => (ew ? b.y1 : b.x1);
  const cutBoxes = boxes.filter((b) => lo(b) < cut.at && hi(b) > cut.at);
  const behind = boxes.filter((b) => hi(b) <= cut.at && !cutBoxes.includes(b));
  const entities = [];
  const rb = projectBoxes(behind, right), rc = projectBoxes(cutBoxes, right);
  for (const r of rb) entities.push(rectPoly('VISTA', r.u0, r.z0, r.u1, r.z1, { fillOnly: true, fillColor: [0.93, 0.92, 0.9] }));
  entities.push(...unionOutline(rb).map((seg) => poly('VISTA', seg.map(([a, z]) => P(a, z)))));
  for (const r of rc) entities.push(rectPoly('PAREDES', r.u0, r.z0, r.u1, r.z1, { fillOnly: true, fillColor: CUT_RGB }));
  entities.push(...unionOutline(rc).map((seg) => poly('PAREDES', seg.map(([a, z]) => P(a, z)), false, { width: 1.8 })));

  const roof = roofGeometry(house);
  let top = Math.max(0, ...rb.map((r) => r.z1), ...rc.map((r) => r.z1));
  const roofU = [];
  if (roof) {
    for (const fc of roof.faces) {
      const seg = planeSegment(fc.pts, cut.axis, cut.at, right);
      if (seg) { entities.push(poly('TECHO', seg.map(([a, z]) => P(a, z)), false, { width: 2.4 })); roofU.push(seg[0][0], seg[1][0]); top = Math.max(top, seg[0][1], seg[1][1]); }
    }
  }
  const all = [...rb, ...rc];
  if (!all.length) return { entities, bounds: { minX: -100, minY: -300, maxX: 300, maxY: 100 }, lines: titleLines(house, `Corte ${cut.label}-${cut.label}`, 'El corte no atraviesa ningun muro.') };
  const lo2 = Math.min(...all.map((r) => r.u0), ...roofU), hi2 = Math.max(...all.map((r) => r.u1), ...roofU);
  levelMarks(house, lo2, hi2, entities);
  const hb2 = houseBounds(house);
  const [gLow2, gHigh2] = groundLine(lo2, hi2, entities, terrainProfile(house, right, ew ? [hb2 ? hb2.x + hb2.w / 2 : 0, cut.at] : [cut.at, hb2 ? hb2.y + hb2.h / 2 : 0]));
  top = Math.max(top, gHigh2);
  // altura libre de cada nivel (piso terminado a cara inferior de la losa), cotas a la derecha
  house.levels.forEach((l, i) => {
    const z0 = elevationOf(house, i), z1 = z0 + l.height - SLAB, x = hi2 + 30;
    entities.push(poly('COTAS', [P(x, z0), P(x, z1)]), poly('COTAS', [P(x - 5, z0), P(x + 5, z0)]), poly('COTAS', [P(x - 5, z1), P(x + 5, z1)]),
      text('COTAS', x - 8, -(z0 + z1) / 2, `Libre ${fmtM(l.height - SLAB)}`, { size: 7, align: 'c', vertical: true }));
  });
  const bounds = { minX: lo2 - 330, minY: -top - 110, maxX: hi2 + 320, maxY: Math.max(70, 60 - gLow2) };
  const dir = ew ? 'norte' : 'oeste';
  entities.push(text('TEXTOS', (lo2 + hi2) / 2, -top - 60, `CORTE ${cut.label}-${cut.label}`, { size: 14, align: 'c' }));
  return { entities, bounds, lines: titleLines(house, `Corte ${cut.label}-${cut.label}`, `Plano de corte ${ew ? 'y' : 'x'} = ${fmtM(cut.at)} - se mira hacia el ${dir}`) };
}

/** Líneas de corte para dibujar sobre la planta (marca con la letra de cada extremo y flechas hacia donde se mira). */
export function cutMarks(cuts, b) {
  const out = [];
  for (const c of cuts) {
    const ew = c.axis === 'EW';
    const a = ew ? [b.x - 125, c.at] : [c.at, b.y - 125], e = ew ? [b.x + b.w + 125, c.at] : [c.at, b.y + b.h + 125];
    out.push(poly('CORTE', [a, e]));
    const dir = ew ? [0, -1] : [-1, 0]; // hacia donde se mira
    for (const p of [a, e]) {
      out.push(poly('CORTE', [p, [p[0] + dir[0] * 35, p[1] + dir[1] * 35]], false, { width: 1.4 }));
      out.push(text('CORTE', p[0] + (ew ? 0 : -14) + dir[0] * 36, p[1] + (ew ? -14 : 0) + dir[1] * 36, c.label, { size: 14, align: 'c' }));
    }
  }
  return out;
}

export { SIDE_NAME };
