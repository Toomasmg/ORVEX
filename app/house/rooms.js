// Detección de ambientes de un nivel a partir de sus muros: se dibujan los muros sobre una grilla fina,
// se rellenan las zonas libres y cada zona cerrada es un ambiente. Las aberturas no cortan los muros:
// una puerta comunica dos ambientes pero no los junta en uno.
import { isHoriz } from './model.js';
import { boundsOf, rasterize } from '../freewalls/geometry.js';

export const CELL = 2.5; // cm por celda: las caras de los muros (múltiplos de 2,5) no caen justo en un centro
const MIN_ROOM_M2 = 0.4;

// Rectángulo que ocupa un muro, prolongado medio espesor en los extremos para cerrar las esquinas.
export function wallRect(w) {
  const t = w.thick / 2;
  return isHoriz(w)
    ? { x: w.x1 - t, y: w.y1 - t, w: w.x2 - w.x1 + w.thick, h: w.thick }
    : { x: w.x1 - t, y: w.y1 - t, w: w.thick, h: w.y2 - w.y1 + w.thick };
}

export function levelBounds(level) {
  const free = level.freewalls ?? [];
  if (!level.walls.length && !free.length) return null;
  const rects = [...level.walls.map(wallRect), ...free.map(boundsOf)];
  const x0 = Math.min(...rects.map((r) => r.x)), y0 = Math.min(...rects.map((r) => r.y));
  const x1 = Math.max(...rects.map((r) => r.x + r.w)), y1 = Math.max(...rects.map((r) => r.y + r.h));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

const EMPTY = { rooms: [], coveredM2: 0, footprint: [], bounds: null, roomAt: () => null };

// Rectángulos disjuntos que cubren las celdas marcadas en `mask` (por filas, uniendo filas iguales).
function rectsFromMask(mask, cols, rows, ox, oy) {
  const out = [];
  let open = new Map(); // "c0:c1" -> rect abierto
  for (let r = 0; r <= rows; r++) {
    const runs = [];
    if (r < rows) {
      let c = 0;
      while (c < cols) {
        if (!mask[r * cols + c]) { c++; continue; }
        const s = c;
        while (c < cols && mask[r * cols + c]) c++;
        runs.push([s, c]);
      }
    }
    const next = new Map();
    for (const [s, e] of runs) {
      const key = `${s}:${e}`;
      const cur = open.get(key);
      if (cur) { cur.r1 = r + 1; next.set(key, cur); open.delete(key); } else next.set(key, { c0: s, c1: e, r0: r, r1: r + 1 });
    }
    for (const done of open.values()) out.push(done);
    open = next;
  }
  return out.map((q) => ({ x: ox + q.c0 * CELL, y: oy + q.r0 * CELL, w: (q.c1 - q.c0) * CELL, h: (q.r1 - q.r0) * CELL }));
}

export function analyzeLevel(level) {
  const bounds = levelBounds(level);
  if (!bounds) return EMPTY;
  const pad = 2 * CELL;
  const ox = Math.floor((bounds.x - pad) / CELL) * CELL, oy = Math.floor((bounds.y - pad) / CELL) * CELL;
  const cols = Math.ceil((bounds.x + bounds.w + pad - ox) / CELL), rows = Math.ceil((bounds.y + bounds.h + pad - oy) / CELL);
  const grid = new Int32Array(cols * rows); // 0 libre sin visitar, -1 muro, >0 zona

  for (const w of level.walls) {
    const r = wallRect(w);
    const c0 = Math.max(0, Math.ceil((r.x - ox) / CELL - 0.5)), c1 = Math.min(cols, Math.ceil((r.x + r.w - ox) / CELL - 0.5));
    const r0 = Math.max(0, Math.ceil((r.y - oy) / CELL - 0.5)), r1 = Math.min(rows, Math.ceil((r.y + r.h - oy) / CELL - 0.5));
    for (let y = r0; y < r1; y++) grid.fill(-1, y * cols + c0, y * cols + c1);
  }

  for (const w of level.freewalls ?? []) rasterize(w, grid, ox, oy, CELL, cols, rows);

  const zones = [];
  const stack = new Int32Array(cols * rows);
  for (let start = 0; start < grid.length; start++) {
    if (grid[start] !== 0) continue;
    const id = zones.length + 1;
    const z = { id, n: 0, sx: 0, sy: 0, c0: cols, c1: 0, r0: rows, r1: 0, border: false };
    let sp = 0;
    stack[sp++] = start;
    grid[start] = id;
    while (sp) {
      const i = stack[--sp];
      const x = i % cols, y = (i - x) / cols;
      z.n++; z.sx += x; z.sy += y;
      if (x < z.c0) z.c0 = x;
      if (x > z.c1) z.c1 = x;
      if (y < z.r0) z.r0 = y;
      if (y > z.r1) z.r1 = y;
      if (x === 0 || y === 0 || x === cols - 1 || y === rows - 1) z.border = true;
      if (x > 0 && grid[i - 1] === 0) { grid[i - 1] = id; stack[sp++] = i - 1; }
      if (x < cols - 1 && grid[i + 1] === 0) { grid[i + 1] = id; stack[sp++] = i + 1; }
      if (y > 0 && grid[i - cols] === 0) { grid[i - cols] = id; stack[sp++] = i - cols; }
      if (y < rows - 1 && grid[i + cols] === 0) { grid[i + cols] = id; stack[sp++] = i + cols; }
    }
    zones.push(z);
  }

  const m2 = (cells) => (cells * CELL * CELL) / 10000;
  const rooms = zones.filter((z) => !z.border && m2(z.n) >= MIN_ROOM_M2).map((z) => {
    const bbox = { x: ox + z.c0 * CELL, y: oy + z.r0 * CELL, w: (z.c1 - z.c0 + 1) * CELL, h: (z.r1 - z.r0 + 1) * CELL };
    const rect = z.n === (z.c1 - z.c0 + 1) * (z.r1 - z.r0 + 1);
    const room = {
      zone: z.id, area: Math.round(m2(z.n) * 100) / 100, bbox, rect,
      cx: ox + (z.sx / z.n + 0.5) * CELL, cy: oy + (z.sy / z.n + 0.5) * CELL, name: '',
    };
    // Se calculan solo cuando alguien los pide (acabados, 3D): analizar el nivel se repite en cada arrastre.
    let rects = null, perimeter = null;
    Object.defineProperties(room, {
      rects: { // rectángulos que cubren el piso del ambiente
        get() {
          if (!rects) {
            const mask = new Uint8Array(grid.length);
            for (let i = 0; i < grid.length; i++) if (grid[i] === z.id) mask[i] = 1;
            rects = rectsFromMask(mask, cols, rows, ox, oy);
          }
          return rects;
        },
      },
      perimeter: { // largo de las paredes que rodean al ambiente, en cm
        get() {
          if (perimeter == null) {
            let edges = 0;
            for (let i = 0; i < grid.length; i++) {
              if (grid[i] !== z.id) continue;
              const x = i % cols;
              if (x === 0 || grid[i - 1] !== z.id) edges++;
              if (x === cols - 1 || grid[i + 1] !== z.id) edges++;
              if (i < cols || grid[i - cols] !== z.id) edges++;
              if (i >= grid.length - cols || grid[i + cols] !== z.id) edges++;
            }
            perimeter = edges * CELL;
          }
          return perimeter;
        },
      },
    });
    return room;
  });

  // Nombre de cada ambiente: el rótulo que cae dentro de él
  const zoneAt = (x, y) => {
    const c = Math.floor((x - ox) / CELL), r = Math.floor((y - oy) / CELL);
    return c >= 0 && r >= 0 && c < cols && r < rows ? grid[r * cols + c] : 0;
  };
  for (const l of level.labels) {
    const room = rooms.find((q) => q.zone === zoneAt(l.x, l.y));
    if (room && !room.name) room.name = l.text;
  }
  // Un ambiente cuyo centro de masa cae afuera (forma en L) se rotula en un punto que sí le pertenece
  for (const q of rooms) {
    if (zoneAt(q.cx, q.cy) === q.zone) continue;
    const mid = { x: q.bbox.x + q.bbox.w / 2, y: q.bbox.y + q.bbox.h / 2 };
    let best = null;
    for (let r = Math.floor((q.bbox.y - oy) / CELL); r < Math.ceil((q.bbox.y + q.bbox.h - oy) / CELL); r += 2) {
      for (let c = Math.floor((q.bbox.x - ox) / CELL); c < Math.ceil((q.bbox.x + q.bbox.w - ox) / CELL); c += 2) {
        if (grid[r * cols + c] !== q.zone) continue;
        const x = ox + (c + 0.5) * CELL, y = oy + (r + 0.5) * CELL;
        const d = Math.hypot(x - mid.x, y - mid.y);
        if (!best || d < best.d) best = { x, y, d };
      }
    }
    if (best) { q.cx = best.x; q.cy = best.y; }
  }

  // Superficie cubierta: todo lo que no es exterior (ambientes + muros)
  const exterior = new Set(zones.filter((z) => z.border).map((z) => z.id));
  const mask = new Uint8Array(grid.length);
  let covered = 0;
  for (let i = 0; i < grid.length; i++) {
    if (!exterior.has(grid[i])) { mask[i] = 1; covered++; }
  }
  return {
    rooms, bounds, roomAt: (x, y) => rooms.find((q) => q.zone === zoneAt(x, y)) ?? null, coveredM2: Math.round(m2(covered) * 100) / 100,
    footprint: rectsFromMask(mask, cols, rows, ox, oy),
  };
}
