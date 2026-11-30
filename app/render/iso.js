// Vista 3D (axonométrica) del ambiente como SVG autónomo: piso, paredes que tapan lo menos posible y muebles con su alto.
// Sin librerías: cada objeto es una caja y se ordenan de atrás hacia adelante.
import { STYLES, PIECES } from '../catalog.js';
import { r1, esc, fmtM } from './format.js';
import { PAPER } from './theme.js';
import { roomVoids, wallSegments, openingsOn } from '../engine/geometry.js';

const WALL_H = 250;
const WALL_T = 12;
const SILL = 90;
const HEAD = 210;
const COS = Math.cos(Math.PI / 6);
const SIN = 0.5;

export const VIEWS = 4; // se puede mirar desde las 4 esquinas

const shade = (hex, k) => {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => ch(v).toString(16).padStart(2, '0')).join('')}`;
};

// Gira un punto del plano k cuartos de vuelta para mirar desde otra esquina.
function rotator(room, k) {
  const { w: W, l: L } = room;
  return [
    (x, y) => [x, y],
    (x, y) => [L - y, x],
    (x, y) => [W - x, L - y],
    (x, y) => [y, W - x],
  ][k % 4];
}

const box = (x0, y0, x1, y1, z0, z1, color, extra = {}) => ({ x0, y0, x1, y1, z0, z1, color, ...extra });

// Tira de `t` cm pegada al lado donde está el respaldo del mueble (mira hacia `facing`).
function backStrip(b, facing, t) {
  switch (facing) {
    case 'S': return [b.x, b.y, b.x + b.w, b.y + t];
    case 'N': return [b.x, b.y + b.h - t, b.x + b.w, b.y + b.h];
    case 'E': return [b.x, b.y, b.x + t, b.y + b.h];
    default: return [b.x + b.w - t, b.y, b.x + b.w, b.y + b.h];
  }
}

function furnitureBoxes(p, st) {
  const color = st.colors[p.cat] || '#d6d3d1';
  const b = p.body;
  const h = PIECES[p.id]?.h ?? 60;
  const out = [];
  const at = (x0, y0, x1, y1, z0, z1, c = color) => out.push(box(x0, y0, x1, y1, z0, z1, c));
  const seat = p.id.startsWith('sofa') || p.id === 'sillon';
  if (seat) {
    at(b.x, b.y, b.x + b.w, b.y + b.h, 0, 42);
    const [x0, y0, x1, y1] = backStrip(b, p.facing, 18);
    at(x0, y0, x1, y1, 42, h);
    // Brazos: los dos lados perpendiculares al respaldo
    const side = p.facing === 'S' || p.facing === 'N';
    const arm = 14;
    if (side) {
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
    for (const [fx, fy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const x = fx ? b.x + b.w - 9 : b.x + 4, y = fy ? b.y + b.h - 9 : b.y + 4;
      at(x, y, x + 5, y + 5, 0, h - 5, shade(color, 0.8));
    }
  } else if (p.chair) {
    at(b.x, b.y, b.x + b.w, b.y + b.h, h - 5, h); // escritorio: tapa y patas
    for (const [fx, fy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const x = fx ? b.x + b.w - 7 : b.x + 2, y = fy ? b.y + b.h - 7 : b.y + 2;
      at(x, y, x + 5, y + 5, 0, h - 5, shade(color, 0.8));
    }
  } else {
    at(b.x, b.y, b.x + b.w, b.y + b.h, 0, h);
  }
  for (const c of p.chairs || []) out.push(box(c.x + 2, c.y + 2, c.x + c.w - 2, c.y + c.h - 2, 0, 45, shade(st.colors.tapizado, 0.95)));
  return out;
}

// Parte la pared en tramos macizos, antepechos y dinteles según puertas y ventanas.
function wallBoxes(room, openings, wallColor, k) {
  const R = rotator(room, k);
  const cu = (R(room.w / 2, room.l / 2).reduce((a, b) => a + b, 0));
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
      const mid = R((x0 + x1) / 2, (y0 + y1) / 2).reduce((m, v) => m + v, 0);
      const front = mid > cu; // pared del lado del que miramos: se baja para no tapar
      if (front && z0 >= 10) continue;
      boxes.push(box(x0, y0, x1, y1, z0, front ? Math.min(z1, 10) : z1, wallColor, { wall: true }));
    }
  }
  return boxes;
}

// Ordena de atrás hacia adelante: una caja va antes que otra si está totalmente detrás en alguna dirección.
function sortBoxes(boxes) {
  const n = boxes.length;
  const before = boxes.map(() => new Set());
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const a = boxes[i], b = boxes[j];
      if (a.u1 <= b.u0 + 0.01 || a.v1 <= b.v0 + 0.01 || (a.z1 <= b.z0 + 0.01 && !(b.u1 <= a.u0 + 0.01 || b.v1 <= a.v0 + 0.01))) before[j].add(i);
    }
  }
  const done = new Set();
  const out = [];
  const key = (b) => b.u0 + b.u1 + b.v0 + b.v1 + (b.z0 + b.z1) * 0.01;
  while (out.length < n) {
    let ready = boxes.map((b, i) => i).filter((i) => !done.has(i) && [...before[i]].every((d) => done.has(d)));
    if (!ready.length) ready = boxes.map((b, i) => i).filter((i) => !done.has(i)); // ciclo: se desempata por posición
    const next = ready.reduce((m, i) => (key(boxes[i]) < key(boxes[m]) ? i : m));
    done.add(next);
    out.push(boxes[next]);
  }
  return out;
}

export function renderIso({ room, openings, variant, styleId, rot = 0 }) {
  const st = STYLES[styleId] || STYLES.nordico;
  const k = ((rot % VIEWS) + VIEWS) % VIEWS;
  const R = rotator(room, k);
  const wallColor = '#e7e4de';

  const boxes = [
    ...wallBoxes(room, openings, wallColor, k),
    ...roomVoids(room).map((v) => box(v.x, v.y, v.x + v.w, v.y + v.h, 0, WALL_H, wallColor, { wall: true })),
    ...variant.placed.flatMap((p) => furnitureBoxes(p, st)),
  ];
  for (const b of boxes) {
    const [ua, va] = R(b.x0, b.y0), [ub, vb] = R(b.x1, b.y1);
    Object.assign(b, { u0: Math.min(ua, ub), u1: Math.max(ua, ub), v0: Math.min(va, vb), v1: Math.max(va, vb) });
  }

  const P = (u, v, z) => [(u - v) * COS, (u + v) * SIN - z];
  const pts = (list) => list.map(([u, v, z]) => P(u, v, z).map(r1).join(',')).join(' ');
  const corners = [[-WALL_T, -WALL_T], [room.w + WALL_T, -WALL_T], [room.w + WALL_T, room.l + WALL_T], [-WALL_T, room.l + WALL_T]].map(([x, y]) => R(x, y));
  const floor = pts(corners.map(([u, v]) => [u, v, 0]));

  const parts = [`<polygon points="${floor}" fill="${st.floor}" stroke="#a8a29e" stroke-width="1"/>`];
  const all = [...corners.map(([u, v]) => P(u, v, 0))];
  for (const b of sortBoxes(boxes)) {
    const stroke = 'stroke="rgba(0,0,0,0.28)" stroke-width="0.7" stroke-linejoin="round"';
    const top = pts([[b.u0, b.v0, b.z1], [b.u1, b.v0, b.z1], [b.u1, b.v1, b.z1], [b.u0, b.v1, b.z1]]);
    const left = pts([[b.u0, b.v1, b.z0], [b.u1, b.v1, b.z0], [b.u1, b.v1, b.z1], [b.u0, b.v1, b.z1]]);
    const right = pts([[b.u1, b.v0, b.z0], [b.u1, b.v1, b.z0], [b.u1, b.v1, b.z1], [b.u1, b.v0, b.z1]]);
    parts.push(`<polygon points="${left}" fill="${shade(b.color, 0.86)}" ${stroke}/>`
      + `<polygon points="${right}" fill="${shade(b.color, 0.7)}" ${stroke}/>`
      + `<polygon points="${top}" fill="${b.color}" ${stroke}/>`);
    all.push(P(b.u0, b.v0, b.z1), P(b.u1, b.v1, b.z0), P(b.u1, b.v0, b.z1), P(b.u0, b.v1, b.z1));
  }

  const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
  const pad = 40;
  const vx = Math.min(...xs) - pad, vy = Math.min(...ys) - pad;
  const vw = Math.max(...xs) - Math.min(...xs) + 2 * pad, vh = Math.max(...ys) - Math.min(...ys) + 2 * pad;
  const aria = `Vista 3D de ${fmtM(room.w)} por ${fmtM(room.l)} con ${variant.placed.length} muebles. ${variant.title}.`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${r1(vx)} ${r1(vy)} ${r1(vw)} ${r1(vh)}" width="${r1(vw)}" height="${r1(vh)}" role="img" aria-label="${esc(aria)}">`
    + `<title>${esc(variant.label)} · vista 3D</title><rect x="${r1(vx)}" y="${r1(vy)}" width="${r1(vw)}" height="${r1(vh)}" fill="${PAPER}"/>${parts.join('')}</svg>`;
}
