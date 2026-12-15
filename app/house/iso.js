// Vista 3D (axonométrica) de la casa: losas, muros con sus huecos de puertas y ventanas, todos los niveles apilados.
import { furnitureRect } from '../furniture/model.js';
import { FURNITURE } from '../furniture/catalog.js';
import { box, isoSvg, VIEWS } from '../render/boxes.js';
import { analyzeLevel, wallRect } from './rooms.js';
import { wallPieces, polyBox, boundsOf } from '../freewalls/geometry.js';
import { elevationOf, isHoriz } from './model.js';
import { floorColors } from '../finishes/model.js';

export { VIEWS };

export const SLAB = 20;
export const WALL_COLOR = '#e7e4de';
const SLAB_COLOR = '#f1ebdd';
const STAIR_COLOR = '#d6c7a8';
export const CUT_HEIGHT = 110; // altura a la que se cortan los muros del lado del que se mira, para ver el interior

// Tramos de un muro entre aberturas: [desde, hasta, z0, z1] relativos al piso del nivel.
export function wallParts(wall, openings, top) {
  const start = isHoriz(wall) ? wall.x1 : wall.y1;
  const end = isHoriz(wall) ? wall.x2 : wall.y2;
  const cuts = openings.filter((o) => o.wall === wall.id).sort((a, b) => a.pos - b.pos);
  const parts = [];
  let at = start - wall.thick / 2;
  for (const o of cuts) {
    const a = start + o.pos, b = a + o.width;
    if (a > at) parts.push([at, a, 0, top]);
    if (o.sill > 0) parts.push([a, b, 0, Math.min(o.sill, top)]); // antepecho
    if (o.sill + o.h < top) parts.push([a, b, o.sill + o.h, top]); // dintel
    at = b;
  }
  if (at < end + wall.thick / 2) parts.push([at, end + wall.thick / 2, 0, top]);
  return parts;
}

/**
 * Prismas de toda la casa (losas, escaleras, muros con sus huecos), en coordenadas del plano y en cm.
 * @param {(rect: {x:number,y:number,w:number,h:number}) => boolean} [cutWall]  (rect del muro) => true si ese muro se corta a la altura de CUT_HEIGHT para ver adentro
 */
/** Losa de arriba del último nivel (cielorraso): no está en `houseBoxes` para poder mirar la casa por arriba. */
export function topSlabBoxes(house, per) {
  const last = house.levels.length - 1;
  const ztop = elevationOf(house, last) + house.levels[last].height;
  return per[last].footprint.map((r) => box(r.x, r.y, r.x + r.w, r.y + r.h, ztop - SLAB, ztop, SLAB_COLOR, { lvl: last, slab: true }));
}

export function houseBoxes(house, per, cutWall = (_rect) => false) {
  const boxes = [];
  house.levels.forEach((level, i) => {
    const z = elevationOf(house, i);
    for (const r of per[i].footprint) boxes.push(box(r.x, r.y, r.x + r.w, r.y + r.h, z - SLAB, z, SLAB_COLOR, { lvl: i, slab: true }));
    for (const { room, color, key } of floorColors(level, per[i])) {
      for (const r of room.rects) boxes.push(box(r.x, r.y, r.x + r.w, r.y + r.h, z, z + 1, color, { lvl: i, floor: true, floorKey: key })); // el piso elegido, sobre la losa
    }
    for (const f of level.furniture ?? []) {
      const r = furnitureRect(f);
      boxes.push(box(r.x, r.y, r.x + r.w, r.y + r.h, z, z + FURNITURE[f.type].h, FURNITURE[f.type].color, { lvl: i, furn: true })); // muebles: solo para ver, no cuentan como estructura
    }
    for (const st of level.stairs) {
      const vertical = st.dir === 'N' || st.dir === 'S';
      const len = vertical ? st.h : st.w;
      const n = Math.max(2, Math.round(len / 28));
      const forward = st.dir === 'S' || st.dir === 'E'; // la subida avanza hacia coordenadas mayores
      for (let k = 0; k < n; k++) {
        const a = (len * k) / n, b = (len * (k + 1)) / n;
        const [s0, s1] = forward ? [a, b] : [len - b, len - a];
        const z1 = z + (level.height * (k + 1)) / n;
        boxes.push(vertical ? box(st.x, st.y + s0, st.x + st.w, st.y + s1, z, z1, STAIR_COLOR, { lvl: i }) : box(st.x + s0, st.y, st.x + s1, st.y + st.h, z, z1, STAIR_COLOR, { lvl: i }));
      }
    }
    const top = level.height - SLAB;
    for (const w of level.walls) {
      const r = wallRect(w);
      const cut = cutWall(r);
      for (const [a, b, z0, z1] of wallParts(w, level.openings, top)) {
        const cutTop = cut ? Math.min(z1, CUT_HEIGHT) : z1;
        if (cutTop <= z0) continue;
        const [x0, x1] = isHoriz(w) ? [a, b] : [r.x, r.x + r.w];
        const [y0, y1] = isHoriz(w) ? [r.y, r.y + r.h] : [a, b];
        boxes.push(box(x0, y0, x1, y1, z + z0, z + cutTop, WALL_COLOR, { lvl: i }));
      }
    }
    for (const w of level.freewalls ?? []) {
      for (const { poly, z0, z1 } of wallPieces(w, level.openings, top)) {
        const p = polyBox(poly);
        const cut = cutWall({ x: p.x0, y: p.y0, w: p.x1 - p.x0, h: p.y1 - p.y0 });
        const cutTop = cut ? Math.min(z1, CUT_HEIGHT) : z1;
        if (cutTop > z0) boxes.push(box(p.x0, p.y0, p.x1, p.y1, z + z0, z + cutTop, WALL_COLOR, { lvl: i, free: poly }));
      }
    }
  });
  return boxes;
}

export function renderHouseIso({ house, rot = 0, cut = true, analyses = null }) {
  const per = house.levels.map((l, i) => analyses?.[i] ?? analyzeLevel(l));
  const all = house.levels.flatMap((l) => [...l.walls.map(wallRect), ...(l.freewalls ?? []).map(boundsOf)]);
  if (!all.length) return '';
  const maxX = Math.max(...all.map((r) => r.x + r.w)), maxY = Math.max(...all.map((r) => r.y + r.h));
  const minX = Math.min(...all.map((r) => r.x)), minY = Math.min(...all.map((r) => r.y));
  const W = maxX + minX, L = maxY + minY; // el centro de giro es el centro de la casa
  const rotate = (x, y) => [[x, y], [L - y, x], [W - x, L - y], [y, W - x]][rot % 4];
  const center = rotate(W / 2, L / 2).reduce((a, b) => a + b, 0);

  const boxes = houseBoxes(house, per, (r) => cut && rotate(r.x + r.w / 2, r.y + r.h / 2).reduce((p, q) => p + q, 0) > center + 1);
  const levels = house.levels.length;
  return isoSvg({
    boxes, size: { W, L }, rot: rot % 4, ground: [],
    aria: `Vista 3D de la casa con ${levels} ${levels === 1 ? 'nivel' : 'niveles'}.`,
    title: 'Casa · vista 3D',
  });
}
