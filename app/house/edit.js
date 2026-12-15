// Operaciones de edición sobre elementos elegidos (mover, duplicar, borrar, buscar dentro de un recuadro).
// Sin DOM: trabajan sobre un nivel y una lista de elementos { type, id }. Las instalaciones se manejan con el
// adaptador de la capa (installations/registry.js): points, add, move, remove.
import { wallRect } from './rooms.js';
import { ELEMENTS, elementDefs, listOf, defsOfLayer } from './elements.js';
import {
  isHoriz, nextId, removeWall, rotateStair, openingGeometry, MIN_WALL, isFree, wallOf, spanOf, pruneOpenings,
} from './model.js';

const OFFSET_PT = 20; // medio lado de la zona que se toma como "el punto" de un artefacto o una llave
const gapRect = (wall, o) => {
  const { a, b } = openingGeometry(wall, o);
  const t = wall.thick;
  if (isFree(wall)) {
    const x = Math.min(a[0], b[0]) - t / 2, y = Math.min(a[1], b[1]) - t / 2;
    return { x, y, w: Math.abs(b[0] - a[0]) + t, h: Math.abs(b[1] - a[1]) + t };
  }
  return isHoriz(wall) ? { x: a[0], y: a[1] - t / 2, w: o.width, h: t } : { x: a[0] - t / 2, y: a[1], w: t, h: o.width };
};

export const same = (a, b) => a.type === b.type && a.id === b.id;
export const includes = (list, item) => list.some((x) => same(x, item));

function find(level, item, api) {
  switch (item.type) {
    case 'wall': return level.walls.find((x) => x.id === item.id);
    case 'opening': return level.openings.find((x) => x.id === item.id);
    case 'label': return level.labels.find((x) => x.id === item.id);
    case 'stair': return level.stairs.find((x) => x.id === item.id);
    case 'point': return api?.points(level).find((x) => x.id === item.id);
    default: { const def = ELEMENTS[item.type]; return def && listOf(level, def).find((x) => x.id === item.id); }
  }
}

// Rectángulo que ocupa un elemento en el plano.
export function boundsOf(level, item, api) {
  const o = find(level, item, api);
  if (!o) return null;
  switch (item.type) {
    case 'wall': return wallRect(o);
    case 'opening': { const w = wallOf(level, o.wall); return w ? gapRect(w, o) : null; }
    case 'stair': return { x: o.x, y: o.y, w: o.w, h: o.h };
    default: if (ELEMENTS[item.type]) return ELEMENTS[item.type].bounds(o);
      return { x: o.x - OFFSET_PT, y: o.y - OFFSET_PT, w: 2 * OFFSET_PT, h: 2 * OFFSET_PT };
  }
}

// Todo lo que se puede elegir en la capa activa (`api` = adaptador de instalación, o null para el plano).
export function allItems(level, api) {
  const extra = defsOfLayer(api ? api.key : 'arq').flatMap((def) => listOf(level, def).map((x) => ({ type: def.type, id: x.id })));
  if (api) return [...api.points(level).map((p) => ({ type: 'point', id: p.id })), ...extra];
  return [
    ...extra,
    ...level.walls.map((x) => ({ type: 'wall', id: x.id })),
    ...level.openings.map((x) => ({ type: 'opening', id: x.id })),
    ...level.stairs.map((x) => ({ type: 'stair', id: x.id })),
    ...level.labels.map((x) => ({ type: 'label', id: x.id })),
  ];
}

const inside = (r, q) => q.x >= r.x && q.y >= r.y && q.x + q.w <= r.x + r.w && q.y + q.h <= r.y + r.h;
const touches = (r, q) => q.x <= r.x + r.w && q.x + q.w >= r.x && q.y <= r.y + r.h && q.y + q.h >= r.y;

/** Elementos dentro de `rect` (ventana: completamente adentro) o que lo tocan (`crossing`). */
export function itemsInRect(level, api, rect, crossing) {
  return allItems(level, api).filter((it) => {
    const b = boundsOf(level, it, api);
    return b && (crossing ? touches(rect, b) : inside(rect, b));
  });
}

export function unionBounds(level, items, api) {
  const rects = items.map((it) => boundsOf(level, it, api)).filter(Boolean);
  if (!rects.length) return null;
  const x0 = Math.min(...rects.map((r) => r.x)), y0 = Math.min(...rects.map((r) => r.y));
  const x1 = Math.max(...rects.map((r) => r.x + r.w)), y1 = Math.max(...rects.map((r) => r.y + r.h));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

const key = (x, y) => `${x},${y}`;

/**
 * Mueve los elementos (dx, dy en cm, enteros). Los muros que no se eligieron pero nacen en el extremo de un muro
 * movido se estiran siguiendo ese extremo (solo a lo largo de su propio eje, para que sigan rectos).
 * Las aberturas de los muros movidos viajan con ellos; una abertura elegida sola se desliza por su muro.
 */
export function moveItems(level, items, dx, dy, api = null) {
  const picked = (type) => items.filter((i) => i.type === type).map((i) => find(level, i, api)).filter(Boolean);
  const walls = picked('wall');
  const movedEnds = new Map();
  for (const w of walls) { movedEnds.set(key(w.x1, w.y1), true); movedEnds.set(key(w.x2, w.y2), true); }
  const wallSet = new Set(walls);
  for (const o of level.walls) {
    if (wallSet.has(o)) continue;
    const horiz = isHoriz(o);
    const d = horiz ? dx : dy;
    if (!d) continue;
    const next = { ...o };
    const [c1, c2] = horiz ? ['x1', 'x2'] : ['y1', 'y2'];
    if (movedEnds.has(key(o.x1, o.y1))) next[c1] += d;
    if (movedEnds.has(key(o.x2, o.y2))) next[c2] += d;
    if (next[c2] - next[c1] >= MIN_WALL) Object.assign(o, next);
  }
  for (const w of walls) { w.x1 += dx; w.x2 += dx; w.y1 += dy; w.y2 += dy; }
  const freeMoved = new Set(items.filter((i) => i.type === 'fwall').map((i) => i.id));
  for (const op of picked('opening')) {
    const w = wallOf(level, op.wall);
    if (!w || wallSet.has(w) || freeMoved.has(w.id)) continue;
    let along = isHoriz(w) ? dx : dy;
    if (isFree(w)) { const { a, b } = openingGeometry(w, op); along = (dx * (b[0] - a[0]) + dy * (b[1] - a[1])) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1); }
    const pos = Math.max(10, Math.min(spanOf(w) - op.width - 10, op.pos + Math.round(along / 5) * 5));
    const clash = level.openings.some((q) => q !== op && q.wall === op.wall && pos < q.pos + q.width + 5 && pos + op.width > q.pos - 5);
    if (!clash) op.pos = pos;
  }
  for (const t of [...picked('label'), ...picked('stair')]) { t.x += dx; t.y += dy; }
  for (const def of elementDefs()) for (const o of picked(def.type)) def.translate(o, dx, dy);
  if (api) for (const p of picked('point')) api.move(level, p.id, p.x + dx, p.y + dy);
}

/**
 * Copia elementos de `src` (un nivel, quizá otro) a `level`, corridos (dx, dy). Devuelve los elementos nuevos.
 * Al copiar un muro viajan sus puertas y ventanas.
 */
export function cloneItems(house, level, src, items, dx, dy, api = null) {
  const out = [];
  const wallMap = new Map();
  for (const it of items.filter((i) => i.type === 'wall')) {
    const w = find(src, it);
    if (!w) continue;
    const id = nextId(house, 'w');
    level.walls.push({ ...w, id, x1: w.x1 + dx, x2: w.x2 + dx, y1: w.y1 + dy, y2: w.y2 + dy });
    wallMap.set(w.id, id);
    out.push({ type: 'wall', id });
  }
  for (const o of src.openings.filter((q) => wallMap.has(q.wall))) {
    const id = nextId(house, 'o');
    level.openings.push({ ...o, id, wall: wallMap.get(o.wall) });
    out.push({ type: 'opening', id });
  }
  for (const it of items.filter((i) => i.type === 'label')) {
    const t = find(src, it);
    if (!t) continue;
    const id = nextId(house, 't');
    level.labels.push({ ...t, id, x: t.x + dx, y: t.y + dy });
    out.push({ type: 'label', id });
  }
  for (const it of items.filter((i) => i.type === 'stair')) {
    const s = find(src, it);
    if (!s) continue;
    const id = nextId(house, 's');
    level.stairs.push({ ...s, id, x: s.x + dx, y: s.y + dy });
    out.push({ type: 'stair', id });
  }
  for (const def of elementDefs()) {
    for (const it of items.filter((i) => i.type === def.type)) {
      const o = find(src, it);
      if (!o) continue;
      const copy = structuredClone(o);
      copy.id = nextId(house, def.prefix);
      def.translate(copy, dx, dy);
      (level[def.key] ??= []).push(copy);
      wallMap.set(o.id, copy.id); // un muro libre copiado se lleva sus aberturas
      out.push({ type: def.type, id: copy.id });
    }
  }
  for (const o of src.openings.filter((q) => q.wall.startsWith('f') && wallMap.has(q.wall))) {
    const id = nextId(house, 'o');
    level.openings.push({ ...o, id, wall: wallMap.get(o.wall) });
    out.push({ type: 'opening', id });
  }
  if (api) {
    for (const it of items.filter((i) => i.type === 'point')) {
      const p = find(src, it, api);
      const made = p && api.add(house, level, { type: p.type, x: p.x + dx, y: p.y + dy });
      if (made) out.push({ type: 'point', id: made.id });
    }
  }
  return out;
}

export function deleteItems(level, items, api = null) {
  for (const it of items) {
    if (it.type === 'wall') removeWall(level, it.id);
    else if (it.type === 'opening') level.openings = level.openings.filter((o) => o.id !== it.id);
    else if (it.type === 'stair') level.stairs = level.stairs.filter((o) => o.id !== it.id);
    else if (it.type === 'label') level.labels = level.labels.filter((o) => o.id !== it.id);
    else if (it.type === 'point' && api) api.remove(level, it.id);
    else if (ELEMENTS[it.type]) level[ELEMENTS[it.type].key] = listOf(level, ELEMENTS[it.type]).filter((o) => o.id !== it.id);
  }
  pruneOpenings(level); // las aberturas de un muro libre borrado se van con él
}

export function rotateStairs(level, items) {
  let n = 0;
  for (const it of items) {
    if (it.type === 'stair' && rotateStair(level, it.id)) n++;
    else if (ELEMENTS[it.type]?.rotate) { const o = find(level, it); if (o) { ELEMENTS[it.type].rotate(o); n++; } }
  }
  return n;
}
