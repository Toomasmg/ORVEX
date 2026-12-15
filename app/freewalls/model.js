// Muros libres: en diagonal o curvos. Viven en `level.freewalls` y el editor los trata como cualquier elemento del plano
// (elegir, mover, copiar, girar, borrar). Cuentan para los ambientes, la superficie cubierta, el 3D, los planos y el cómputo.
// Llevan puertas y ventanas como los rectos (la abertura se mide sobre el eje del muro).
import { registerLevelExtension, nextId, pruneOpenings } from '../house/model.js';
import { registerElement } from '../house/elements.js';
import { boundsOf, chordLength, maxSag, outline } from './geometry.js';

export const KEY = 'freewalls';
export const MAX = 100;
export const MIN_LENGTH = 30;
const THICK_RANGE = [5, 60];

const num = (v, lo, hi) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };

/** Valida un muro libre; null si no sirve. La flecha se limita a la de una media circunferencia. */
export function sanitizeFreeWall(raw, id) {
  const x1 = num(raw?.x1, -20000, 20000), y1 = num(raw?.y1, -20000, 20000), x2 = num(raw?.x2, -20000, 20000), y2 = num(raw?.y2, -20000, 20000);
  const thick = num(raw?.thick, ...THICK_RANGE);
  if ([x1, y1, x2, y2, thick].includes(null)) return null;
  const w = { id, x1, y1, x2, y2, thick, sag: 0 };
  if (chordLength(w) < MIN_LENGTH) return null;
  const sag = Number(raw?.sag);
  w.sag = Number.isFinite(sag) ? Math.round(Math.max(-maxSag(w), Math.min(maxSag(w), sag))) : 0;
  return w;
}

registerLevelExtension({
  key: KEY,
  empty: () => [],
  sanitize(raw, { fresh }) {
    const out = [];
    for (const w of (Array.isArray(raw) ? raw : []).slice(0, MAX)) {
      const clean = sanitizeFreeWall(w, fresh('f', w?.id));
      if (clean) out.push(clean);
    }
    return out;
  },
});

export function addFreeWall(house, level, { x1, y1, x2, y2, thick = 20, sag = 0 }) {
  const list = level[KEY] ?? (level[KEY] = []);
  if (list.length >= MAX) return null;
  const w = sanitizeFreeWall({ x1, y1, x2, y2, thick, sag }, nextId(house, 'f'));
  if (!w) return null;
  list.push(w);
  return w;
}

/** Cambia medidas de un muro libre (extremos, espesor, flecha); false si el resultado no es válido. */
export function patchFreeWall(level, id, patch) {
  const i = level[KEY].findIndex((w) => w.id === id);
  if (i < 0) return false;
  const next = sanitizeFreeWall({ ...level[KEY][i], ...patch }, id);
  if (!next) return false;
  level[KEY][i] = next;
  pruneOpenings(level); // si se acortó, las aberturas que ya no entran se quitan
  return true;
}

import { WALL, ACCENT } from '../render/theme.js';
const r1 = (v) => Math.round(v * 10) / 10;
const pathOf = (pts) => `M${pts.map(([x, y]) => `${r1(x)} ${r1(y)}`).join('L')}Z`;

/** Dibujo en el plano. `ghost` = vista previa al trazar. */
export function freeWallSvg(w, { px, selected }) {
  const d = pathOf(outline(w));
  const hl = selected ? `<path d="${d}" fill="none" stroke="${ACCENT}" stroke-width="${r1(px * 2)}" pointer-events="none"/>` : '';
  return `<g data-k="fwall" data-i="${w.id}"><path d="${d}" fill="${WALL}" stroke="${WALL}" stroke-width="${r1(px * 0.6)}" stroke-linejoin="round"/>${hl}</g>`;
}

function rotate90(w) {
  const cx = (w.x1 + w.x2) / 2, cy = (w.y1 + w.y2) / 2;
  const turn = (x, y) => [Math.round(cx - (y - cy)), Math.round(cy + (x - cx))];
  [w.x1, w.y1] = turn(w.x1, w.y1);
  [w.x2, w.y2] = turn(w.x2, w.y2);
}

registerElement({
  type: 'fwall', key: KEY, prefix: 'f',
  bounds: boundsOf,
  translate: (w, dx, dy) => { w.x1 += dx; w.x2 += dx; w.y1 += dy; w.y2 += dy; },
  rotate: rotate90,
  svg: freeWallSvg,
});
