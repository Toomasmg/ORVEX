// Terreno (lote) con sus retiros: dónde está la casa dentro del lote y cuánto se puede acercar a cada límite.
// Todo en cm en el mismo plano que la casa (el norte es hacia arriba). Sin DOM.
import { registerHouseExtension } from '../house/model.js';
import { levelBounds } from '../house/rooms.js';

export const SIDES = ['N', 'S', 'E', 'W'];
export const SIDE_NAME = { N: 'norte', S: 'sur', E: 'este', W: 'oeste' };
// Valores de ejemplo: los retiros y los índices reales los fija el código de edificación de cada municipio.
export const SETBACK_EXAMPLE = { front: 300, back: 300, left: 0, right: 0 };
const LIM = { coord: 20000, size: [500, 20000], setback: 2000 };

const int = (v, lo, hi) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= lo && n <= hi ? n : null;
};
const ratio = (v, lo, hi, decimals = 2) => {
  if (v == null || v === '') return null;
  const n = Number(v);
  const k = 10 ** decimals;
  return Number.isFinite(n) && n >= lo && n <= hi ? Math.round(n * k) / k : null;
};

// Pendiente del terreno: lado más alto y % (10 % = sube 1 m cada 10 m). null = terreno plano.
export function sanitizeSlope(raw) {
  const pct = ratio(raw?.pct, 0, 60, 1);
  if (!pct || !SIDES.includes(raw?.high)) return null;
  return { high: raw.high, pct };
}

export function sanitizeLot(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const x = int(raw.x, -LIM.coord, LIM.coord), y = int(raw.y, -LIM.coord, LIM.coord);
  const w = int(raw.w, ...LIM.size), h = int(raw.h, ...LIM.size);
  if ([x, y, w, h].includes(null)) return null;
  const sb = raw.setbacks ?? {};
  return {
    x, y, w, h,
    street: SIDES.includes(raw.street) ? raw.street : 'S',
    setbacks: Object.fromEntries(Object.keys(SETBACK_EXAMPLE).map((k) => [k, int(sb[k], 0, LIM.setback) ?? 0])),
    maxFos: ratio(raw.maxFos, 1, 100, 1), // % de ocupación del suelo
    maxFot: ratio(raw.maxFot, 0.1, 10, 2), // veces la superficie del lote que se puede construir
    slope: sanitizeSlope(raw.slope),
  };
}

registerHouseExtension({ key: 'lot', empty: () => null, sanitize: (raw) => sanitizeLot(raw) });

// Altura (cm) del terreno inclinado en (x, y) respecto del piso de la casa, que está a la altura del centro (cx, cy).
export function terrainHeightCm(slope, cx, cy, x, y) {
  const s = slope.pct / 100;
  return s * { N: cy - y, S: y - cy, E: x - cx, W: cx - x }[slope.high];
}

// Límites de toda la casa (todos los niveles): { x, y, w, h } o null si no hay muros.
export function houseBounds(house) {
  const all = house.levels.map(levelBounds).filter(Boolean);
  if (!all.length) return null;
  const x0 = Math.min(...all.map((b) => b.x)), y0 = Math.min(...all.map((b) => b.y));
  const x1 = Math.max(...all.map((b) => b.x + b.w)), y1 = Math.max(...all.map((b) => b.y + b.h));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** Terreno nuevo que rodea la casa con margen (o uno de 10 × 25 m si todavía no hay casa). */
export function createLot(house) {
  const b = houseBounds(house);
  const round = (v) => Math.round(v / 10) * 10;
  house.lot = b
    ? { x: round(b.x - 500), y: round(b.y - 500), w: round(b.w + 1000), h: round(b.h + 1000) }
    : { x: 0, y: 0, w: 1000, h: 2500 };
  Object.assign(house.lot, { street: 'S', setbacks: { ...SETBACK_EXAMPLE }, maxFos: null, maxFot: null, slope: null });
  return house.lot;
}

export function removeLot(house) {
  house.lot = null;
}

/** Aplica un cambio parcial validado; false si el resultado no es un terreno válido. */
export function patchLot(house, patch) {
  if (!house.lot) return false;
  const next = sanitizeLot({ ...house.lot, ...patch, setbacks: { ...house.lot.setbacks, ...(patch.setbacks ?? {}) } });
  if (!next) return false;
  house.lot = next;
  return true;
}

// Retiro de cada lado (N/S/E/W) a partir de frente, fondo y laterales mirando desde la calle hacia el lote.
const BACK = { S: 'N', N: 'S', E: 'W', W: 'E' };
const LEFT = { S: 'W', N: 'E', E: 'S', W: 'N' };
const RIGHT = { S: 'E', N: 'W', E: 'N', W: 'S' };
export function sideSetbacks(lot) {
  return { [lot.street]: lot.setbacks.front, [BACK[lot.street]]: lot.setbacks.back, [LEFT[lot.street]]: lot.setbacks.left, [RIGHT[lot.street]]: lot.setbacks.right };
}

/** Zona donde se puede construir: el lote menos los retiros (w o h pueden ser <= 0 si los retiros no dejan lugar). */
export function buildableRect(lot) {
  const sb = sideSetbacks(lot);
  return { x: lot.x + sb.W, y: lot.y + sb.N, w: lot.w - sb.W - sb.E, h: lot.h - sb.N - sb.S };
}
