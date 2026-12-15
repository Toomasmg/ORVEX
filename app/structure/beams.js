// Vigas dibujadas a mano: tramos rectos de hormigón armado entre dos puntos (de columna a columna, o cruzando un ambiente
// para apoyar una losa). Son elementos del plano que solo se ven y se editan en la capa «Estructura».
// Pre-dimensionado ORIENTATIVO: el alto sugerido es la luz / 12 (criterio de ORVEX); el cálculo lo firma un ingeniero/a.
//
//   level.beams = [{ id, x1, y1, x2, y2, size }]    size = clave de BEAM_SIZES
import { registerLevelExtension, nextId } from '../house/model.js';
import { registerElement } from '../house/elements.js';

export const KEY = 'beams';
export const MAX = 200;
export const MIN_LENGTH = 50;
export const BEAM_SIZES = {
  v2030: { b: 20, h: 30, label: '20 × 30 cm' },
  v2040: { b: 20, h: 40, label: '20 × 40 cm' },
  v2050: { b: 20, h: 50, label: '20 × 50 cm' },
  v2060: { b: 25, h: 60, label: '25 × 60 cm' },
};
export const DEFAULT_SIZE = 'v2030';
export const SPAN_RATIO = 12; // alto mínimo sugerido = luz / 12

const num = (v) => { const n = Math.round(Number(v)); return Number.isFinite(n) && Math.abs(n) <= 20000 ? n : null; };

export const beamLength = (v) => Math.hypot(v.x2 - v.x1, v.y2 - v.y1);

/** Tamaño más chico que cumple luz / 12 (o el más grande si ninguno alcanza). */
export function suggestedSize(len) {
  const need = len / SPAN_RATIO;
  return Object.entries(BEAM_SIZES).find(([, s]) => s.h >= need)?.[0] ?? 'v2060';
}

/** Valida una viga; null si no sirve. */
export function sanitizeBeam(raw, id) {
  const c = ['x1', 'y1', 'x2', 'y2'].map((k) => num(raw?.[k]));
  if (c.includes(null)) return null;
  const v = { id, x1: c[0], y1: c[1], x2: c[2], y2: c[3], size: raw?.size in BEAM_SIZES ? raw.size : DEFAULT_SIZE };
  return beamLength(v) >= MIN_LENGTH ? v : null;
}

registerLevelExtension({
  key: KEY,
  empty: () => [],
  sanitize(raw, { fresh }) {
    const out = [];
    for (const v of (Array.isArray(raw) ? raw : []).slice(0, MAX)) {
      const clean = sanitizeBeam(v, fresh('v', v?.id));
      if (clean) out.push(clean);
    }
    return out;
  },
});

/** Agrega una viga; si no se pide tamaño, se elige el que sugiere su luz. */
export function addBeam(house, level, { x1, y1, x2, y2, size = null }) {
  const list = level[KEY] ?? (level[KEY] = []);
  if (list.length >= MAX) return null;
  const v = sanitizeBeam({ x1, y1, x2, y2, size: size ?? suggestedSize(Math.hypot(x2 - x1, y2 - y1)) }, nextId(house, 'v'));
  if (!v) return null;
  list.push(v);
  return v;
}

export function setBeamSize(level, id, size) {
  const v = (level[KEY] ?? []).find((x) => x.id === id);
  if (!v || !(size in BEAM_SIZES)) return false;
  v.size = size;
  return true;
}

/** Extremo de viga: se engancha a la columna más cercana (a menos de `tol` cm) o queda donde se hizo clic. */
export function snapToColumn(level, x, y, tol = 30) {
  let best = null;
  for (const c of level.structure?.points ?? []) {
    const d = Math.hypot(c.x - x, c.y - y);
    if (d <= tol && (!best || d < best.d)) best = { d, x: c.x, y: c.y };
  }
  return best ? { x: best.x, y: best.y, column: true } : { x, y, column: false };
}

const r1 = (v) => Math.round(v * 10) / 10;

/** Dibujo en el plano: una franja a trazos del ancho de la viga, con su rótulo. */
export function beamSvg(v, { px, selected }) {
  const s = BEAM_SIZES[v.size], len = beamLength(v) || 1;
  const nx = (-(v.y2 - v.y1) / len) * (s.b / 2), ny = ((v.x2 - v.x1) / len) * (s.b / 2);
  const pts = [[v.x1 + nx, v.y1 + ny], [v.x2 + nx, v.y2 + ny], [v.x2 - nx, v.y2 - ny], [v.x1 - nx, v.y1 - ny]];
  const d = `M${pts.map(([x, y]) => `${r1(x)} ${r1(y)}`).join('L')}Z`;
  const mx = (v.x1 + v.x2) / 2, my = (v.y1 + v.y2) / 2;
  let deg = (Math.atan2(v.y2 - v.y1, v.x2 - v.x1) * 180) / Math.PI;
  if (deg > 90 || deg < -90) deg += 180; // el texto nunca queda cabeza abajo
  const stroke = selected ? '#7c3aed' : '#334155';
  return `<g data-k="beam" data-i="${v.id}"><path d="${d}" fill="rgba(71,85,105,0.18)" stroke="${stroke}" stroke-width="${r1(px * (selected ? 2.4 : 1.4))}" stroke-dasharray="${r1(px * 8)} ${r1(px * 4)}"/>`
    + `<text x="${r1(mx)}" y="${r1(my - s.b / 2 - px * 5)}" font-size="${r1(px * 11)}" text-anchor="middle" fill="#334155" transform="rotate(${r1(deg)} ${r1(mx)} ${r1(my)})" pointer-events="none">V ${s.b}×${s.h}</text></g>`;
}

registerElement({
  type: 'beam', key: KEY, prefix: 'v', layer: 'structure',
  bounds: (v) => { const b = BEAM_SIZES[v.size].b / 2; return { x: Math.min(v.x1, v.x2) - b, y: Math.min(v.y1, v.y2) - b, w: Math.abs(v.x2 - v.x1) + 2 * b, h: Math.abs(v.y2 - v.y1) + 2 * b }; },
  translate: (v, dx, dy) => { v.x1 += dx; v.x2 += dx; v.y1 += dy; v.y2 += dy; },
  rotate: (v) => {
    const cx = (v.x1 + v.x2) / 2, cy = (v.y1 + v.y2) / 2;
    const turn = (x, y) => [Math.round(cx - (y - cy)), Math.round(cy + (x - cx))];
    [v.x1, v.y1] = turn(v.x1, v.y1);
    [v.x2, v.y2] = turn(v.x2, v.y2);
  },
  svg: beamSvg,
});
