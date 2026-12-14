// Vista 3D libre de la casa: cámara que se orbita alrededor de la casa (ortográfica), sin DOM.
// Recibe la casa y los ángulos y devuelve caras ya proyectadas y ordenadas de atrás hacia adelante, listas para pintar.
import { houseBoxes } from './iso.js';
import { shade } from '../render/boxes.js';
import { analyzeLevel } from './rooms.js';
import { roofGeometry } from '../roof/geometry.js';

export const PITCH_MIN = 8 * (Math.PI / 180);
export const PITCH_MAX = 88 * (Math.PI / 180);
export const DEFAULT_VIEW = { yaw: (-135 * Math.PI) / 180, pitch: (35 * Math.PI) / 180 };
const CHUNK = 120;
const ROOF_COLOR = '#b85c3c';
const WALL_COLOR = '#e7e4de'; // cm: las cajas largas se parten para que el orden de dibujo sea correcto
const LIGHT = normalize([-0.45, 0.35, 0.82]);

function normalize(v) {
  const n = Math.hypot(...v) || 1;
  return v.map((x) => x / n);
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export const clampPitch = (p) => Math.max(PITCH_MIN, Math.min(PITCH_MAX, p));

/** Ejes de la cámara: c = hacia la cámara, r = derecha de la pantalla, u = arriba de la pantalla. Mundo: x este, y norte, z arriba. */
export function viewVectors(yaw, pitch) {
  const c = [Math.cos(pitch) * Math.cos(yaw), Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch)];
  const r = normalize([-c[1], c[0], 0]);
  const u = [r[1] * -c[2] - 0 * -c[1], 0 * -c[0] - r[0] * -c[2], r[0] * -c[1] - r[1] * -c[0]];
  return { c, r, u };
}

// Parte una caja en trozos de hasta CHUNK a lo largo de x e y; las caras de unión entre trozos no se dibujan.
function chunks(b) {
  const nx = Math.max(1, Math.ceil((b.x1 - b.x0) / CHUNK)), ny = Math.max(1, Math.ceil((b.y1 - b.y0) / CHUNK));
  const out = [];
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      out.push({
        ...b,
        x0: b.x0 + ((b.x1 - b.x0) * i) / nx, x1: b.x0 + ((b.x1 - b.x0) * (i + 1)) / nx,
        y0: b.y0 + ((b.y1 - b.y0) * j) / ny, y1: b.y0 + ((b.y1 - b.y0) * (j + 1)) / ny,
        skip: { x0: i > 0, x1: i < nx - 1, y0: j > 0, y1: j < ny - 1 },
      });
    }
  }
  return out;
}

// Caras de una caja: normal hacia afuera (en el plano de la casa, y hacia el sur) y sus cuatro esquinas.
/** @returns {any[]} */
function facesOf(b) {
  const { x0, x1, y0, y1, z0, z1 } = b;
  return [
    ['x0', [-1, 0, 0], [[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]]],
    ['x1', [1, 0, 0], [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]]],
    ['y0', [0, -1, 0], [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]],
    ['y1', [0, 1, 0], [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]]],
    ['z1', [0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]],
  ];
}

/**
 * @param house    la casa
 * @param analyses análisis de cada nivel (opcional)
 * @param opts     `{ yaw, pitch, cut } — cut: corta a 1,10 m los muros del lado de la cámara para ver el interior`
 * @returns `{ faces: {pts:[[sx,sy]...], color}[], radius, center }  sx hacia la derecha y sy hacia arriba, en cm`
 */
export function projectScene(house, analyses, { yaw = DEFAULT_VIEW.yaw, pitch = DEFAULT_VIEW.pitch, cut = true, roof = true } = {}) {
  const per = house.levels.map((l, i) => analyses?.[i] ?? analyzeLevel(l));
  const rects = per.flatMap((p) => p.footprint);
  if (!rects.length) return { faces: [], radius: 0, center: [0, 0, 0] };
  const x0 = Math.min(...rects.map((r) => r.x)), x1 = Math.max(...rects.map((r) => r.x + r.w));
  const y0 = Math.min(...rects.map((r) => r.y)), y1 = Math.max(...rects.map((r) => r.y + r.h));
  const height = house.levels.reduce((s, l) => s + l.height, 0);
  const center = [(x0 + x1) / 2, -(y0 + y1) / 2, height / 2]; // en coordenadas del mundo (y hacia el norte)
  const radius = Math.hypot(x1 - x0, y1 - y0, height) / 2;
  const { c, r, u } = viewVectors(yaw, pitch);
  /** @param {number[]} p */
  const toWorld = ([x, y, z]) => [x - center[0], -y - center[1], z - center[2]];
  const cutWall = (rect) => {
    const w = toWorld([rect.x + rect.w / 2, rect.y + rect.h / 2, 0]);
    return cut && w[0] * c[0] + w[1] * c[1] > 0;
  };
  const out = [];
  for (const box of houseBoxes(house, per, cutWall)) {
    for (const part of chunks(box)) {
      for (const [name, n, corners] of facesOf(part)) {
        if (part.skip[name]) continue;
        const nw = [n[0], -n[1], n[2]];
        const facing = dot(nw, c);
        if (facing <= 0.001) continue;
        const pts = corners.map(toWorld);
        const mid = pts.reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4, a[2] + p[2] / 4], [0, 0, 0]);
        const k = 0.5 + 0.5 * Math.max(0, dot(nw, LIGHT));
        out.push({
          lvl: box.lvl ?? 0, slab: box.slab ? 0 : box.floor ? 0.5 : 1, depth: dot(mid, c),
          pts: pts.map((p) => [dot(p, r), dot(p, u)]), color: shade(box.color, k), edge: shade(box.color, k * 0.82),
        });
      }
    }
  }
  const rg = roof ? roofGeometry(house) : null;
  if (rg) {
    const inside = toWorld(rg.center);
    for (const f of rg.faces) {
      const pts = f.pts.map(toWorld);
      let [nx, ny, nz] = [0, 0, 0];
      pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; nx += (p[1] - q[1]) * (p[2] + q[2]); ny += (p[2] - q[2]) * (p[0] + q[0]); nz += (p[0] - q[0]) * (p[1] + q[1]); });
      const n = normalize([nx, ny, nz]);
      const mid = pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length, a[2] + p[2] / pts.length], [0, 0, 0]);
      if (dot(n, [mid[0] - inside[0], mid[1] - inside[1], mid[2] - inside[2]]) < 0) n.forEach((_, i) => { n[i] = -n[i]; }); // la normal apunta hacia afuera
      if (dot(n, c) <= 0.001) continue;
      const base = f.kind === 'slope' ? ROOF_COLOR : WALL_COLOR;
      const k = 0.5 + 0.5 * Math.max(0, dot(n, LIGHT));
      out.push({ lvl: 99, slab: 1, depth: dot(mid, c), pts: pts.map((p) => [dot(p, r), dot(p, u)]), color: shade(base, k), edge: shade(base, k * 0.82) });
    }
  }
  // Nivel por nivel (lo de arriba tapa lo de abajo); en cada nivel, primero los pisos y después lo demás, de atrás hacia adelante.
  out.sort((a, b) => a.lvl - b.lvl || a.slab - b.slab || a.depth - b.depth);
  return { faces: out.map(({ pts, color, edge }) => ({ pts, color, edge })), radius, center };
}
