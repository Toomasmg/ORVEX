// Muebles dentro de la casa: lista por nivel { id, type, x, y, rot } (x, y = centro, en cm; rot = 0|90|180|270).
// Son parte del plano: se eligen, se mueven, se copian, se giran, se exportan y se ven en 3D.
import { registerLevelExtension, nextId } from '../house/model.js';
import { registerElement } from '../house/elements.js';
import { FURNITURE } from './catalog.js';

export const KEY = 'furniture';
const MAX = 300;
const ROTS = [0, 90, 180, 270];

registerLevelExtension({
  key: KEY,
  empty: () => [],
  sanitize(raw, { fresh, num }) {
    const out = [];
    for (const f of (Array.isArray(raw) ? raw : []).slice(0, MAX)) {
      const x = num(f?.x, -6000, 6000), y = num(f?.y, -6000, 6000);
      if (Object.hasOwn(FURNITURE, f?.type) && x != null && y != null) out.push({ id: fresh('m', f?.id), type: f.type, x, y, rot: ROTS.includes(Number(f?.rot)) ? Number(f.rot) : 0 });
    }
    return out;
  },
});

/** Rectángulo que ocupa un mueble ya girado. */
export function furnitureRect(f) {
  const def = FURNITURE[f.type];
  const turned = f.rot === 90 || f.rot === 270;
  const w = turned ? def.d : def.w, h = turned ? def.w : def.d;
  return { x: f.x - w / 2, y: f.y - h / 2, w, h };
}

export function addFurniture(house, level, { type, x, y, rot = 0 }) {
  if (!Object.hasOwn(FURNITURE, type)) return null;
  const list = level[KEY] ?? (level[KEY] = []);
  if (list.length >= MAX) return null;
  const f = { id: nextId(house, 'm'), type, x: Math.round(x), y: Math.round(y), rot: ROTS.includes(rot) ? rot : 0 };
  list.push(f);
  return f;
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** Dibujo del mueble en el plano (rectángulo con su sigla). `ghost` = vista previa al colocar. */
export function furnitureSvg(f, { px, selected }) {
  const def = FURNITURE[f.type];
  const r = furnitureRect(f);
  const fs = Math.min(px * 10, r.w / 4, r.h * 0.6);
  const label = def.short && fs > px * 5 && def.short.length * fs * 0.55 < Math.max(r.w, r.h) ? `<text x="${r.x + r.w / 2}" y="${r.y + r.h / 2 + fs * 0.35}" text-anchor="middle" font-size="${Math.round(fs * 10) / 10}" fill="#57534e" pointer-events="none">${esc(def.short)}</text>` : '';
  const hl = selected ? `<rect x="${r.x - 3}" y="${r.y - 3}" width="${r.w + 6}" height="${r.h + 6}" fill="none" stroke="#7c3aed" stroke-width="${Math.round(px * 20) / 10}" pointer-events="none"/>` : '';
  return `<g data-k="furn" data-i="${f.id}"><rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="${Math.min(6, r.w / 8)}" fill="${def.color}" fill-opacity="0.85" stroke="#78716c" stroke-width="${Math.round(px * 10) / 10}"/>${label}${hl}</g>`;
}

registerElement({
  type: 'furn', key: KEY, prefix: 'm',
  bounds: furnitureRect,
  translate: (f, dx, dy) => { f.x += dx; f.y += dy; },
  rotate: (f) => { f.rot = (f.rot + 90) % 360; },
  svg: furnitureSvg,
});
