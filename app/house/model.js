// Modelo de una casa: niveles con muros rectos (horizontales o verticales), aberturas y rótulos.
// Todo en cm, origen arriba a la izquierda. Sin DOM: lo usan el editor, el 3D, la exportación y los tests.
//
//   house  = { seq, levels: [level], ...datos de la casa (lot, roof…) }
//   level  = { id, name, height, walls: [wall], openings: [opening], labels: [{ id, x, y, text }], stairs: [stair], ...capas }
//   wall   = { id, x1, y1, x2, y2, thick }          (x1 <= x2, y1 <= y2: siempre normalizado)
//   stair  = { id, x, y, w, h, dir }                (rectángulo en planta; dir = hacia dónde se sube: N|S|E|W)
//   opening= { id, wall, pos, width, type, sill, h, flip, side }
//            pos = cm desde el extremo (x1 o y1) del muro; side = +1 / -1 hacia qué lado abre la puerta.
//            `wall` puede ser un muro libre (diagonal o curvo, `level.freewalls`): ahí pos se mide sobre su eje.
import { lengthOf, pointAt } from '../freewalls/geometry.js';

export const GRID = 10;
export const THICK = { exterior: 30, interior: 15 };
export const MIN_WALL = 20;
export const LEVEL_HEIGHT = 260;
export const OPENING_DEFAULTS = {
  door: { width: 80, sill: 0, h: 205 },
  window: { width: 120, sill: 90, h: 110 },
};

const LIMITS = { coord: 6000, walls: 600, openings: 600, levels: 6, labels: 100, stairs: 20 };
export const STAIR_DEFAULT = { w: 90, h: 270 };
export const STAIR_DIRS = ['N', 'S', 'E', 'W'];

// Capas que otros dominios (instalaciones) agregan a cada nivel: { key, empty(), sanitize(raw, level, ctx) }.
// Así el núcleo no conoce la electricidad ni la sanitaria, y los archivos las guardan dentro de cada nivel.
const EXTENSIONS = [];
export function registerLevelExtension(ext) {
  if (!EXTENSIONS.some((e) => e.key === ext.key)) EXTENSIONS.push(ext);
}
// Datos de toda la casa que agregan otros dominios (terreno, techo…): { key, empty(), sanitize(raw, { house, num }) }.
const HOUSE_EXTENSIONS = [];
export function registerHouseExtension(ext) {
  if (!HOUSE_EXTENSIONS.some((e) => e.key === ext.key)) HOUSE_EXTENSIONS.push(ext);
}
const SNAP_OPENING = 5;

const num = (v, lo, hi) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= lo && n <= hi ? n : null;
};

export const isHoriz = (w) => w.y1 === w.y2;
export const wallLength = (w) => (isHoriz(w) ? w.x2 - w.x1 : w.y2 - w.y1);
export const nextId = (house, prefix) => `${prefix}${++house.seq}`;

export function newLevel(house, name = 'Planta baja') {
  const level = { id: nextId(house, 'n'), name, height: LEVEL_HEIGHT, walls: [], openings: [], labels: [], stairs: [] };
  for (const ext of EXTENSIONS) level[ext.key] = ext.empty();
  return level;
}

export function newHouse() {
  const house = { seq: 0, levels: [] };
  house.levels.push(newLevel(house));
  for (const ext of HOUSE_EXTENSIONS) house[ext.key] = ext.empty();
  return house;
}

// Altura del piso de cada nivel sobre el nivel 0.
export const elevationOf = (house, index) => house.levels.slice(0, index).reduce((s, l) => s + l.height, 0);

/* ---------- Muros ---------- */

export function normalizeWall(w) {
  return { ...w, x1: Math.min(w.x1, w.x2), x2: Math.max(w.x1, w.x2), y1: Math.min(w.y1, w.y2), y2: Math.max(w.y1, w.y2) };
}

// Crea un muro (o devuelve null si es demasiado corto, no es recto o ya existe).
export function addWall(house, level, { x1, y1, x2, y2, thick }) {
  const w = normalizeWall({ x1, y1, x2, y2, thick });
  if (w.x1 !== w.x2 && w.y1 !== w.y2) return null;
  if (wallLength(w) < MIN_WALL) return null;
  if (level.walls.length >= LIMITS.walls) return null;
  if (level.walls.some((o) => o.x1 === w.x1 && o.y1 === w.y1 && o.x2 === w.x2 && o.y2 === w.y2)) return null;
  w.id = nextId(house, 'w');
  level.walls.push(w);
  return w;
}

/** ¿Es un muro libre (diagonal o curvo)? Esos viven en `level.freewalls` y llevan `sag`. */
export const isFree = (w) => !!w && 'sag' in w;

/** Muro (recto o libre) con ese id, o undefined. */
export const wallOf = (level, id) => level.walls.find((w) => w.id === id) ?? level.freewalls?.find((w) => w.id === id);

/** Largo sobre el eje, en cm. */
export const spanOf = (w) => (isFree(w) ? lengthOf(w) : wallLength(w));

/** Quita las aberturas cuyo muro ya no existe o que ya no entran en él. */
export function pruneOpenings(level) {
  level.openings = level.openings.filter((o) => { const w = wallOf(level, o.wall); return w && o.pos + o.width <= spanOf(w) + 0.5; });
}

export function removeWall(level, id) {
  level.walls = level.walls.filter((w) => w.id !== id);
  level.openings = level.openings.filter((o) => o.wall !== id);
}

const sameEnd = (a, b) => a[0] === b[0] && a[1] === b[1];
const endsOf = (w) => [[w.x1, w.y1], [w.x2, w.y2]];

// Mueve un muro en perpendicular a su eje. Los muros que nacen en sus extremos lo siguen (se alargan o acortan).
export function moveWall(level, id, delta) {
  const w = level.walls.find((x) => x.id === id);
  if (!w || !delta) return false;
  const horiz = isHoriz(w);
  const before = endsOf(w);
  const d = horiz ? { x: 0, y: delta } : { x: delta, y: 0 };
  const after = before.map(([x, y]) => [x + d.x, y + d.y]);
  for (const o of level.walls) {
    if (o === w || isHoriz(o) === horiz) continue; // solo los perpendiculares acompañan
    if (sameEnd([o.x1, o.y1], before[0]) || sameEnd([o.x1, o.y1], before[1])) {
      const k = sameEnd([o.x1, o.y1], before[0]) ? 0 : 1;
      o.x1 = after[k][0]; o.y1 = after[k][1];
    }
    if (sameEnd([o.x2, o.y2], before[0]) || sameEnd([o.x2, o.y2], before[1])) {
      const k = sameEnd([o.x2, o.y2], before[0]) ? 0 : 1;
      o.x2 = after[k][0]; o.y2 = after[k][1];
    }
  }
  w.x1 += d.x; w.x2 += d.x; w.y1 += d.y; w.y2 += d.y;
  // Un perpendicular que quedó invertido o demasiado corto se normaliza; si no sirve, se quita.
  level.walls = level.walls.map((o) => (o === w ? o : normalizeWall(o))).filter((o) => wallLength(o) >= MIN_WALL || o === w);
  const alive = new Set(level.walls.map((x) => x.id));
  level.openings = level.openings.filter((o) => alive.has(o.wall));
  return true;
}

// Mueve un extremo de un muro (end 0 = inicio, 1 = final) a la coordenada `coord` de su eje.
// Las aberturas conservan su lugar en el plano. false si el muro quedaría muy corto o una abertura no entraría.
export function resizeWall(level, id, end, coord) {
  const w = level.walls.find((x) => x.id === id);
  if (!w || !Number.isFinite(coord) || Math.abs(coord) > LIMITS.coord) return false;
  const [lo, hi] = isHoriz(w) ? ['x1', 'x2'] : ['y1', 'y2'];
  const nlo = end === 0 ? coord : w[lo], nhi = end === 1 ? coord : w[hi];
  const len = nhi - nlo;
  if (len < MIN_WALL) return false;
  const shift = nlo - w[lo];
  const own = level.openings.filter((o) => o.wall === id);
  if (!own.every((o) => o.pos - shift >= 0 && o.pos - shift + o.width <= len)) return false;
  own.forEach((o) => { o.pos -= shift; });
  w[lo] = nlo;
  w[hi] = nhi;
  return true;
}

// Cambia el largo de un muro moviendo su extremo final.
export function setWallLength(level, id, length) {
  const w = level.walls.find((x) => x.id === id);
  if (!w || length < MIN_WALL || length > LIMITS.coord) return false;
  return resizeWall(level, id, 1, (isHoriz(w) ? w.x1 : w.y1) + length);
}

/* ---------- Escaleras ---------- */

export function addStair(house, level, { x, y, w = STAIR_DEFAULT.w, h = STAIR_DEFAULT.h, dir = 'N' }) {
  if (level.stairs.length >= LIMITS.stairs) return null;
  const stair = { id: nextId(house, 's'), x: Math.round(x), y: Math.round(y), w, h, dir };
  level.stairs.push(stair);
  return stair;
}

// Gira 90°: intercambia ancho y largo y reorienta la subida.
export function rotateStair(level, id) {
  const s = level.stairs.find((x) => x.id === id);
  if (!s) return false;
  const cx = s.x + s.w / 2, cy = s.y + s.h / 2;
  [s.w, s.h] = [s.h, s.w];
  s.x = Math.round(cx - s.w / 2); s.y = Math.round(cy - s.h / 2);
  s.dir = { N: 'E', E: 'S', S: 'W', W: 'N' }[s.dir];
  return true;
}

/* ---------- Aberturas ---------- */

// Ubica una abertura con su centro cerca de `along` (cm sobre el eje del muro). null si no entra o pisa otra.
export function placeOpening(house, level, wallId, along, type, width = null) {
  const w = wallOf(level, wallId);
  if (!w || level.openings.length >= LIMITS.openings) return null;
  const def = OPENING_DEFAULTS[type];
  const wd = width ?? def.width;
  const len = spanOf(w);
  if (wd + 2 * 10 > len) return null;
  const start = startOf(w);
  let pos = Math.round((along - start - wd / 2) / SNAP_OPENING) * SNAP_OPENING;
  pos = Math.max(10, Math.min(len - wd - 10, pos));
  const clash = level.openings.some((o) => o.wall === wallId && pos < o.pos + o.width + 5 && pos + wd > o.pos - 5);
  if (clash) return null;
  const o = { id: nextId(house, 'o'), wall: wallId, pos, width: wd, type, sill: def.sill, h: def.h, flip: false, side: 1 };
  level.openings.push(o);
  return o;
}

// Mueve una abertura ya puesta (para arrastrarla); false si pisaría a otra.
export function slideOpening(level, id, along) {
  const o = level.openings.find((x) => x.id === id);
  const w = o && wallOf(level, o.wall);
  if (!w) return false;
  const start = startOf(w);
  const pos = Math.max(10, Math.min(spanOf(w) - o.width - 10, Math.round((along - start - o.width / 2) / SNAP_OPENING) * SNAP_OPENING));
  if (level.openings.some((p) => p !== o && p.wall === o.wall && pos < p.pos + p.width + 5 && pos + o.width > p.pos - 5)) return false;
  o.pos = pos;
  return true;
}

// Extremos de una abertura sobre el plano: { a:[x,y], b:[x,y], n:[nx,ny] } (n = hacia donde abre la puerta).
// Dónde empieza la medida `along` de un muro: la coordenada del extremo inicial (rectos) o 0 (libres, se mide sobre el eje).
const startOf = (w) => (isFree(w) ? 0 : isHoriz(w) ? w.x1 : w.y1);

export function openingGeometry(wall, o) {
  if (isFree(wall)) {
    const a = pointAt(wall, o.pos), b = pointAt(wall, o.pos + o.width);
    const c = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return { a, b, n: [((b[1] - a[1]) / c) * o.side, (-(b[0] - a[0]) / c) * o.side] };
  }
  const horiz = isHoriz(wall);
  const s = (horiz ? wall.x1 : wall.y1) + o.pos;
  const e = s + o.width;
  const a = horiz ? [s, wall.y1] : [wall.x1, s];
  const b = horiz ? [e, wall.y1] : [wall.x1, e];
  const n = horiz ? [0, o.side] : [o.side, 0];
  return { a, b, n };
}

/* ---------- Validación de datos externos ---------- */

function sanitizeLevel(raw, house) {
  const level = {
    id: typeof raw?.id === 'string' && /^n\d+$/.test(raw.id) ? raw.id : nextId(house, 'n'),
    name: String(raw?.name ?? 'Planta').slice(0, 30) || 'Planta',
    height: num(raw?.height, 200, 500) ?? LEVEL_HEIGHT,
    walls: [], openings: [], labels: [], stairs: [],
  };
  const ids = new Set();
  const fresh = (prefix, id) => {
    const ok = typeof id === 'string' && new RegExp(`^${prefix}\\d+$`).test(id) && !ids.has(id);
    const final = ok ? id : nextId(house, prefix);
    ids.add(final);
    return final;
  };
  for (const w of (Array.isArray(raw?.walls) ? raw.walls : []).slice(0, LIMITS.walls)) {
    const c = ['x1', 'y1', 'x2', 'y2'].map((k) => num(w?.[k], -LIMITS.coord, LIMITS.coord));
    const thick = num(w?.thick, 10, 60);
    if (c.includes(null) || thick == null) continue;
    const wall = normalizeWall({ x1: c[0], y1: c[1], x2: c[2], y2: c[3], thick });
    if ((wall.x1 !== wall.x2 && wall.y1 !== wall.y2) || wallLength(wall) < MIN_WALL) continue;
    level.walls.push({ ...wall, id: fresh('w', w?.id) });
  }
  for (const o of (Array.isArray(raw?.openings) ? raw.openings : []).slice(0, LIMITS.openings)) {
    const wall = level.walls.find((w) => w.id === o?.wall) ?? (/^f\d+$/.test(o?.wall) ? { id: o.wall, pending: true } : null);
    const type = o?.type === 'window' ? 'window' : o?.type === 'door' ? 'door' : null;
    const width = num(o?.width, 40, 400), pos = num(o?.pos, 0, 2 * LIMITS.coord);
    if (!wall || !type || width == null || pos == null || (!wall.pending && pos + width > wallLength(wall))) continue;
    const def = OPENING_DEFAULTS[type];
    level.openings.push({
      id: fresh('o', o?.id), wall: wall.id, pos, width, type,
      sill: num(o?.sill, 0, 250) ?? def.sill, h: num(o?.h, 40, 300) ?? def.h,
      flip: o?.flip === true, side: o?.side === -1 ? -1 : 1,
    });
  }
  for (const l of (Array.isArray(raw?.labels) ? raw.labels : []).slice(0, LIMITS.labels)) {
    const x = num(l?.x, -LIMITS.coord, LIMITS.coord), y = num(l?.y, -LIMITS.coord, LIMITS.coord);
    const text = String(l?.text ?? '').slice(0, 40);
    if (x != null && y != null && text) level.labels.push({ id: fresh('t', l?.id), x, y, text });
  }
  for (const st of (Array.isArray(raw?.stairs) ? raw.stairs : []).slice(0, LIMITS.stairs)) {
    const x = num(st?.x, -LIMITS.coord, LIMITS.coord), y = num(st?.y, -LIMITS.coord, LIMITS.coord);
    const w = num(st?.w, 40, 400), h = num(st?.h, 40, 600);
    if (x != null && y != null && w != null && h != null) {
      level.stairs.push({ id: fresh('s', st?.id), x, y, w, h, dir: STAIR_DIRS.includes(st?.dir) ? st.dir : 'N' });
    }
  }
  for (const ext of EXTENSIONS) level[ext.key] = ext.sanitize(raw?.[ext.key], { level, house, fresh, num });
  pruneOpenings(level); // las de muros libres se validan recién ahora que existen
  return level;
}

// Deja una casa (de localStorage o de un archivo) en forma segura, o null si no sirve.
export function sanitizeHouse(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.levels) || !raw.levels.length) return null;
  const house = { seq: 0, levels: [] };
  for (const l of raw.levels.slice(0, LIMITS.levels)) house.levels.push(sanitizeLevel(l, house));
  for (const ext of HOUSE_EXTENSIONS) house[ext.key] = ext.sanitize(raw[ext.key], { house, num });
  return house;
}

const FORMAT = 'orvex-house';
/** `assets` = contenidos pesados que referencia la casa (planos de fondo): van aparte de la casa dentro del mismo archivo. */
export const houseToFileText = (house, assets = null) => JSON.stringify({ format: FORMAT, version: 1, house, ...(assets && Object.keys(assets).length ? { assets } : {}) }, null, 1);

/** Contenidos pesados que trae un archivo de casa ({} si no tiene). */
export function assetsFromFileText(text) {
  try {
    const data = JSON.parse(text);
    return data?.format === FORMAT && data.assets && typeof data.assets === 'object' ? data.assets : {};
  } catch {
    return {};
  }
}

export function houseFromFileText(text) {
  try {
    const data = JSON.parse(text);
    return data?.format === FORMAT ? sanitizeHouse(data.house) : null;
  } catch {
    return null;
  }
}
