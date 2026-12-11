// Vista 3D (axonométrica) de un ambiente: piso, paredes que tapan lo menos posible y muebles con su alto.
import { STYLES, PIECES } from '../catalog.js';
import { fmtM } from './format.js';
import { roomVoids, wallSegments, openingsOn } from '../engine/geometry.js';
import { box, shade, rotator, isoSvg, VIEWS } from './boxes.js';

export { VIEWS };

const WALL_H = 250;
const WALL_T = 12;
const SILL = 90;
const HEAD = 210;

// Tira de `t` cm pegada al lado donde está el respaldo del mueble (mira hacia `facing`).
function backStrip(b, facing, t) {
  switch (facing) {
    case 'S': return [b.x, b.y, b.x + b.w, b.y + t];
    case 'N': return [b.x, b.y + b.h - t, b.x + b.w, b.y + b.h];
    case 'E': return [b.x, b.y, b.x + t, b.y + b.h];
    default: return [b.x + b.w - t, b.y, b.x + b.w, b.y + b.h];
  }
}

const LEGS = [[0, 0], [1, 0], [0, 1], [1, 1]];

function furnitureBoxes(p, st) {
  const color = st.colors[p.cat] || '#d6d3d1';
  const b = p.body;
  const h = PIECES[p.id]?.h ?? 60;
  const out = [];
  const at = (x0, y0, x1, y1, z0, z1, c = color) => out.push(box(x0, y0, x1, y1, z0, z1, c));
  const legs = (inset, size, top) => {
    for (const [fx, fy] of LEGS) {
      const x = fx ? b.x + b.w - inset - size : b.x + inset, y = fy ? b.y + b.h - inset - size : b.y + inset;
      at(x, y, x + size, y + size, 0, top, shade(color, 0.8));
    }
  };
  if (p.id.startsWith('sofa') || p.id === 'sillon') {
    at(b.x, b.y, b.x + b.w, b.y + b.h, 0, 42);
    const [x0, y0, x1, y1] = backStrip(b, p.facing, 18);
    at(x0, y0, x1, y1, 42, h);
    const arm = 14; // brazos: los dos lados perpendiculares al respaldo
    if (p.facing === 'S' || p.facing === 'N') {
      at(b.x, b.y, b.x + arm, b.y + b.h, 42, 62);
      at(b.x + b.w - arm, b.y, b.x + b.w, b.y + b.h, 42, 62);
    } else {
      at(b.x, b.y, b.x + b.w, b.y + arm, 42, 62);
      at(b.x, b.y + b.h - arm, b.x + b.w, b.y + b.h, 42, 62);
    }
  } else if (p.bed) {
    at(b.x, b.y, b.x + b.w, b.y + b.h, 0, 28, shade(color, 0.7));
    at(b.x + 2, b.y + 2, b.x + b.w - 2, b.y + b.h - 2, 28, h, color);
    const [x0, y0, x1, y1] = backStrip(b, p.facing, 8);
    at(x0, y0, x1, y1, 28, h + 40, shade(color, 0.6));
  } else if (p.chairs) {
    at(b.x + 3, b.y + 3, b.x + b.w - 3, b.y + b.h - 3, h - 5, h);
    legs(4, 5, h - 5);
  } else if (p.chair) {
    at(b.x, b.y, b.x + b.w, b.y + b.h, h - 5, h); // escritorio: tapa y patas
    legs(2, 5, h - 5);
  } else {
    at(b.x, b.y, b.x + b.w, b.y + b.h, 0, h);
  }
  for (const c of p.chairs || []) out.push(box(c.x + 2, c.y + 2, c.x + c.w - 2, c.y + c.h - 2, 0, 45, shade(st.colors.tapizado, 0.95)));
  return out;
}

// Parte la pared en tramos macizos, antepechos y dinteles según puertas y ventanas.
function wallBoxes(room, openings, wallColor, k) {
  const R = rotator(room.w, room.l, k);
  const center = R(room.w / 2, room.l / 2).reduce((a, b) => a + b, 0);
  const boxes = [];
  for (const s of wallSegments(room)) {
    if (s.side !== 'bbox') continue;
    const horizontal = s.wall === 'N' || s.wall === 'S';
    const cuts = openingsOn(openings, s, room)
      .map((o) => ({ from: Math.max(s.from, o.pos), to: Math.min(s.to, o.pos + o.width), type: o.type }))
      .sort((a, b) => a.from - b.from);
    const parts = [];
    let at = s.from;
    for (const c of cuts) {
      if (c.from > at) parts.push([at, c.from, 0, WALL_H]);
      if (c.type === 'window') { parts.push([c.from, c.to, 0, SILL]); parts.push([c.from, c.to, HEAD, WALL_H]); }
      at = Math.max(at, c.to);
    }
    if (at < s.to) parts.push([at, s.to, 0, WALL_H]);
    for (const [a, b, z0, z1] of parts) {
      let x0, y0, x1, y1;
      if (horizontal) {
        [x0, x1] = [a, b];
        [y0, y1] = s.wall === 'N' ? [s.fixed - WALL_T, s.fixed] : [s.fixed, s.fixed + WALL_T];
      } else {
        [y0, y1] = [a, b];
        [x0, x1] = s.wall === 'W' ? [s.fixed - WALL_T, s.fixed] : [s.fixed, s.fixed + WALL_T];
      }
      const front = R((x0 + x1) / 2, (y0 + y1) / 2).reduce((m, v) => m + v, 0) > center; // pared del lado del que miramos: se baja
      if (front && z0 >= 10) continue;
      boxes.push(box(x0, y0, x1, y1, z0, front ? Math.min(z1, 10) : z1, wallColor));
    }
  }
  return boxes;
}

export function renderIso({ room, openings, variant, styleId, rot = 0 }) {
  const st = STYLES[styleId] || STYLES.nordico;
  const k = ((rot % VIEWS) + VIEWS) % VIEWS;
  const wallColor = '#e7e4de';
  const boxes = [
    ...wallBoxes(room, openings, wallColor, k),
    ...roomVoids(room).map((v) => box(v.x, v.y, v.x + v.w, v.y + v.h, 0, WALL_H, wallColor)),
    ...variant.placed.flatMap((p) => furnitureBoxes(p, st)),
  ];
  const corners = [[-WALL_T, -WALL_T], [room.w + WALL_T, -WALL_T], [room.w + WALL_T, room.l + WALL_T], [-WALL_T, room.l + WALL_T]];
  return isoSvg({
    boxes, size: { W: room.w, L: room.l }, rot: k, ground: [{ pts: corners, color: st.floor }],
    aria: `Vista 3D de ${fmtM(room.w)} por ${fmtM(room.l)} con ${variant.placed.length} muebles. ${variant.title}.`,
    title: `${variant.label} · vista 3D`,
  });
}
