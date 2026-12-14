// Acabados por ambiente. Los ambientes se detectan solos (no tienen identificador), así que cada acabado se ancla a un punto
// que cae adentro del ambiente, igual que los rótulos: si el ambiente cambia de forma, el acabado lo sigue.
import { registerLevelExtension } from '../house/model.js';
import { FLOORS, WALLS } from './catalog.js';

export const KEY = 'finishes';
const MAX = 100;

registerLevelExtension({
  key: KEY,
  empty: () => [],
  sanitize(raw, { fresh, num }) {
    const out = [];
    for (const f of (Array.isArray(raw) ? raw : []).slice(0, MAX)) {
      const x = num(f?.x, -6000, 6000), y = num(f?.y, -6000, 6000);
      const floor = Object.hasOwn(FLOORS, f?.floor) ? f.floor : null, wall = Object.hasOwn(WALLS, f?.wall) ? f.wall : null;
      if (x != null && y != null && (floor || wall)) out.push({ id: fresh('f', f?.id), x, y, floor, wall });
    }
    return out;
  },
});

/** Acabado de un ambiente: { floor, wall } (null si no se eligió). */
export function finishOf(level, analysis, room) {
  const f = (level[KEY] ?? []).find((x) => analysis.roomAt(x.x, x.y) === room);
  return { floor: f?.floor ?? null, wall: f?.wall ?? null };
}

/** Elige el acabado de un ambiente (`patch` = { floor } y/o { wall }; null lo quita). Falla si el valor no existe. */
export function setFinish(house, level, analysis, room, patch) {
  if (patch.floor && !Object.hasOwn(FLOORS, patch.floor)) return false;
  if (patch.wall && !Object.hasOwn(WALLS, patch.wall)) return false;
  const list = level[KEY] ?? (level[KEY] = []);
  let f = list.find((x) => analysis.roomAt(x.x, x.y) === room);
  if (!f) {
    f = { id: `f${++house.seq}`, x: Math.round(room.cx), y: Math.round(room.cy), floor: null, wall: null };
    list.push(f);
  }
  Object.assign(f, patch);
  if (!f.floor && !f.wall) list.splice(list.indexOf(f), 1);
  return true;
}

/** Ambientes con piso elegido: [{ room, color, key }] para dibujar en 2D y 3D. */
export function floorColors(level, analysis) {
  const out = [];
  for (const f of level[KEY] ?? []) {
    const room = f.floor && analysis.roomAt(f.x, f.y);
    if (room) out.push({ room, color: FLOORS[f.floor].color, key: f.floor });
  }
  return out;
}

/** Ambientes con revestimiento de pared elegido: [{ room, color, key }] para dibujar en 3D. */
export function wallColors(level, analysis) {
  const out = [];
  for (const f of level[KEY] ?? []) {
    const room = f.wall && analysis.roomAt(f.x, f.y);
    if (room) out.push({ room, color: WALLS[f.wall].color, key: f.wall });
  }
  return out;
}
