// Cotas manuales: la distancia entre dos puntos cualesquiera, dibujada paralela al segmento y separada `off` cm.
// Lista por nivel { id, x1, y1, x2, y2, off }. Se miden en línea recta (no solo en horizontal o vertical).
import { registerLevelExtension, nextId } from '../house/model.js';
import { registerElement } from '../house/elements.js';
import { fmtM } from '../units.js';

export const KEY = 'dims';
const MAX = 200;
export const MIN_DIM = 10;
export const DEFAULT_OFF = 40;

registerLevelExtension({
  key: KEY,
  empty: () => [],
  sanitize(raw, { fresh, num }) {
    const out = [];
    for (const d of (Array.isArray(raw) ? raw : []).slice(0, MAX)) {
      const c = ['x1', 'y1', 'x2', 'y2'].map((k) => num(d?.[k], -6000, 6000));
      const off = num(d?.off, -1000, 1000) ?? DEFAULT_OFF;
      if (!c.includes(null) && Math.hypot(c[2] - c[0], c[3] - c[1]) >= MIN_DIM) out.push({ id: fresh('c', d?.id), x1: c[0], y1: c[1], x2: c[2], y2: c[3], off });
    }
    return out;
  },
});

export const dimLength = (d) => Math.hypot(d.x2 - d.x1, d.y2 - d.y1);

export function addDim(house, level, { x1, y1, x2, y2, off = DEFAULT_OFF }) {
  const d = { id: nextId(house, 'c'), x1: Math.round(x1), y1: Math.round(y1), x2: Math.round(x2), y2: Math.round(y2), off };
  if (dimLength(d) < MIN_DIM) return null;
  const list = level[KEY] ?? (level[KEY] = []);
  if (list.length >= MAX) return null;
  list.push(d);
  return d;
}

/**
 * Geometría de la cota: puntos medidos, extremos de la línea de cota desplazada, líneas de referencia y posición del texto.
 * La normal apunta hacia el lado donde se dibuja (`off` positivo = a la izquierda según el sentido de 1 a 2).
 */
export function dimGeometry(d) {
  const len = dimLength(d);
  const ux = (d.x2 - d.x1) / len, uy = (d.y2 - d.y1) / len;
  const nx = uy, ny = -ux;
  const a = [d.x1 + nx * d.off, d.y1 + ny * d.off], b = [d.x2 + nx * d.off, d.y2 + ny * d.off];
  let angle = (Math.atan2(uy, ux) * 180) / Math.PI;
  if (angle > 90 || angle <= -90) angle += angle > 0 ? -180 : 180; // el texto nunca queda cabeza abajo
  return { len, a, b, mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], angle, label: fmtM(len), n: [nx, ny], u: [ux, uy] };
}

function dimBounds(d) {
  const g = dimGeometry(d);
  const xs = [d.x1, d.x2, g.a[0], g.b[0]], ys = [d.y1, d.y2, g.a[1], g.b[1]];
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

const r1 = (n) => Math.round(n * 10) / 10;

/** Dibujo de la cota en el editor. */
export function dimSvg(d, { px, selected }) {
  const g = dimGeometry(d);
  const color = selected ? '#7c3aed' : '#0f766e';
  const w = r1(px * 1.2);
  const tick = (p) => `<line x1="${r1(p[0] - g.u[0] * 5 - g.n[0] * 5)}" y1="${r1(p[1] - g.u[1] * 5 - g.n[1] * 5)}" x2="${r1(p[0] + g.u[0] * 5 + g.n[0] * 5)}" y2="${r1(p[1] + g.u[1] * 5 + g.n[1] * 5)}" stroke="${color}" stroke-width="${r1(px * 1.6)}"/>`;
  const ext = (from, to) => `<line x1="${from[0]}" y1="${from[1]}" x2="${r1(to[0] + g.n[0] * Math.sign(d.off) * 4)}" y2="${r1(to[1] + g.n[1] * Math.sign(d.off) * 4)}" stroke="${color}" stroke-width="${r1(px * 0.8)}" stroke-opacity="0.6"/>`;
  const fs = r1(px * 12);
  return `<g data-k="dim" data-i="${d.id}">`
    + `<line x1="${r1(g.a[0])}" y1="${r1(g.a[1])}" x2="${r1(g.b[0])}" y2="${r1(g.b[1])}" stroke="transparent" stroke-width="${r1(px * 10)}"/>` // zona fácil de tocar
    + `${ext([d.x1, d.y1], g.a)}${ext([d.x2, d.y2], g.b)}`
    + `<line x1="${r1(g.a[0])}" y1="${r1(g.a[1])}" x2="${r1(g.b[0])}" y2="${r1(g.b[1])}" stroke="${color}" stroke-width="${w}"/>${tick(g.a)}${tick(g.b)}`
    + `<text transform="translate(${r1(g.mid[0])} ${r1(g.mid[1])}) rotate(${r1(g.angle)})" y="${r1(-px * 4)}" text-anchor="middle" font-size="${fs}" fill="${color}" paint-order="stroke" stroke="#fff" stroke-width="${r1(px * 3)}">${g.label}</text></g>`;
}

registerElement({
  type: 'dim', key: KEY, prefix: 'c',
  bounds: dimBounds,
  translate: (d, dx, dy) => { d.x1 += dx; d.x2 += dx; d.y1 += dy; d.y2 += dy; },
  rotate: (d) => { d.off = -d.off; }, // R cambia el lado donde se dibuja la cota
  svg: dimSvg,
});
