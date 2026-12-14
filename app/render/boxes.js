// Núcleo de la vista 3D axonométrica: cajas (prismas) en el plano, ordenadas de atrás hacia adelante y dibujadas en SVG.
// Lo usan la vista 3D de un ambiente (iso.js) y la de una casa (house/iso.js).
import { r1, esc } from './format.js';
import { PAPER } from './theme.js';

const COS = Math.cos(Math.PI / 6);
const SIN = 0.5;
export const VIEWS = 4; // se puede mirar desde las 4 esquinas

export const shade = (hex, k) => {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => ch(v).toString(16).padStart(2, '0')).join('')}`;
};

// Gira un punto del plano `k` cuartos de vuelta para mirar desde otra esquina (W × L = tamaño del plano).
export function rotator(W, L, k) {
  return [
    (x, y) => [x, y],
    (x, y) => [L - y, x],
    (x, y) => [W - x, L - y],
    (x, y) => [y, W - x],
  ][((k % 4) + 4) % 4];
}

export const box = (x0, y0, x1, y1, z0, z1, color, extra = {}) => ({ x0, y0, x1, y1, z0, z1, color, ...extra });

// Una caja va antes que otra si está totalmente detrás en alguna dirección; si están apiladas, la de abajo primero.
export function sortBoxes(boxes) {
  const n = boxes.length;
  const before = boxes.map(() => new Set());
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const a = boxes[i], b = boxes[j];
      const separated = b.u1 <= a.u0 + 0.01 || b.v1 <= a.v0 + 0.01;
      if (a.u1 <= b.u0 + 0.01 || a.v1 <= b.v0 + 0.01 || (a.z1 <= b.z0 + 0.01 && !separated)) before[j].add(i);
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

/**
 * Dibuja las cajas en SVG.
 * @param boxes   cajas en coordenadas del plano
 * @param size    `{ W, L } tamaño del plano (para girar la vista)`
 * @param rot     vista 0..3
 * @param ground  polígonos del suelo [[x,y],...] en coordenadas del plano, con su color: { pts, color }
 */
export function isoSvg({ boxes, size, rot, ground, aria, title }) {
  const R = rotator(size.W, size.L, rot);
  for (const b of boxes) {
    const [ua, va] = R(b.x0, b.y0), [ub, vb] = R(b.x1, b.y1);
    Object.assign(b, { u0: Math.min(ua, ub), u1: Math.max(ua, ub), v0: Math.min(va, vb), v1: Math.max(va, vb) });
  }
  const P = (u, v, z) => [(u - v) * COS, (u + v) * SIN - z];
  const pts = (list) => list.map(([u, v, z]) => P(u, v, z).map(r1).join(',')).join(' ');
  const parts = [];
  const all = [];
  for (const g of ground) {
    const rotated = g.pts.map(([x, y]) => R(x, y));
    parts.push(`<polygon points="${pts(rotated.map(([u, v]) => [u, v, 0]))}" fill="${g.color}" stroke="#a8a29e" stroke-width="1"/>`);
    all.push(...rotated.map(([u, v]) => P(u, v, 0)));
  }
  const stroke = 'stroke="rgba(0,0,0,0.28)" stroke-width="0.7" stroke-linejoin="round"';
  for (const b of sortBoxes(boxes)) {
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
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${r1(vx)} ${r1(vy)} ${r1(vw)} ${r1(vh)}" width="${r1(vw)}" height="${r1(vh)}" role="img" aria-label="${esc(aria)}">`
    + `<title>${esc(title)}</title><rect x="${r1(vx)}" y="${r1(vy)}" width="${r1(vw)}" height="${r1(vh)}" fill="${PAPER}"/>${parts.join('')}</svg>`;
}
