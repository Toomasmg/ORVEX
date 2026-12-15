// Recorrido en primera persona: dónde se puede caminar, la altura del piso en cada punto (escaleras incluidas) y cómo se
// desliza una persona contra los muros. Sin DOM ni 3D: recibe la casa y devuelve datos. Todo en cm (y hacia el sur).
import { elevationOf } from './model.js';
import { wallRect } from './rooms.js';
import { wallPieces, polyBox } from '../freewalls/geometry.js';
import { wallParts, SLAB } from './iso.js';

export const EYE = 160; // altura de los ojos sobre el piso
export const RADIUS = 22; // "grosor" de la persona al chocar con un muro
export const BODY = 185; // un tramo de muro que empieza más arriba (dintel de una puerta) se puede pasar por abajo
export const STEP = 40; // desnivel que se puede subir de un paso
const LIMIT = 6000;

const inside = (r, x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

// Altura del piso en la escalera para un punto de su rectángulo (sube en el sentido de st.dir).
export function stairHeight(st, elev, levelHeight, x, y) {
  const vertical = st.dir === 'N' || st.dir === 'S';
  const len = vertical ? st.h : st.w;
  const along = (vertical ? y - st.y : x - st.x) / len;
  const t = Math.max(0, Math.min(1, st.dir === 'S' || st.dir === 'E' ? along : 1 - along));
  return elev + levelHeight * t;
}

function collidersOf(level) {
  const out = [];
  const top = level.height - SLAB;
  for (const w of level.walls) {
    const r = wallRect(w);
    for (const [a, b, z0, z1] of wallParts(w, level.openings, top)) {
      if (z0 >= BODY || z1 <= STEP) continue; // por debajo del dintel o por encima de la cabeza no choca
      out.push(w.y1 === w.y2 ? { x0: a, x1: b, y0: r.y, y1: r.y + r.h } : { x0: r.x, x1: r.x + r.w, y0: a, y1: b });
    }
  }
  for (const w of level.freewalls ?? []) {
    for (const { poly, z0, z1 } of wallPieces(w, level.openings, top, 25)) if (z0 < BODY && z1 > STEP) out.push(polyBox(poly));
  }
  return out;
}

export function buildWalkWorld(house, analyses) {
  const levels = house.levels.map((level, i) => ({
    elev: elevationOf(house, i), height: level.height, stairs: level.stairs, footprint: analyses[i].footprint, colliders: collidersOf(level),
  }));

  /** Nivel en el que está una persona parada a altura z. */
  const levelAt = (z) => levels.reduce((best, l, i) => (l.elev <= z + SLAB + STEP ? i : best), 0);

  /** Altura del piso en (x, y) para quien viene de la altura z: escalera si está sobre una y llega, si no el piso del nivel que cubra ese punto. */
  function floorAt(x, y, z) {
    let stair = null;
    for (const l of levels) {
      for (const st of l.stairs) {
        if (!inside({ x: st.x, y: st.y, w: st.w, h: st.h }, x, y)) continue;
        const h = stairHeight(st, l.elev, l.height, x, y);
        if (Math.abs(h - z) <= STEP + 30 && (stair == null || Math.abs(h - z) < Math.abs(stair - z))) stair = h;
      }
    }
    if (stair != null) return stair;
    let best = 0;
    for (const l of levels) if (l.elev <= z + STEP && l.footprint.some((r) => inside(r, x, y))) best = Math.max(best, l.elev);
    return best;
  }

  const blocked = (x, y, z) => levels[levelAt(z)].colliders.some((c) => Math.hypot(Math.max(c.x0 - x, 0, x - c.x1), Math.max(c.y0 - y, 0, y - c.y1)) < RADIUS);

  /** Mueve a la persona `dx, dy` cm deslizando contra los muros (en pasos cortos, para no atravesar un muro de golpe). Devuelve { x, y, z } con z = piso. */
  function move(p, dx, dy) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 8));
    let { x, y, z } = p;
    for (let i = 0; i < n; i++) {
      if (!blocked(x + dx / n, y, z)) x += dx / n;
      if (!blocked(x, y + dy / n, z)) y += dy / n;
      x = Math.max(-LIMIT, Math.min(LIMIT, x));
      y = Math.max(-LIMIT, Math.min(LIMIT, y));
      z = floorAt(x, y, z);
    }
    return { x, y, z };
  }

  return { levels, levelAt, floorAt, move, blocked };
}

/** Dónde empieza el recorrido: el centro del ambiente más grande de la planta baja (o el de la casa si no hay ambientes). */
export function spawnPoint(analyses, fallback = { x: 0, y: 0 }) {
  const room = analyses[0]?.rooms.reduce((best, r) => (!best || r.area > best.area ? r : best), null);
  return room ? { x: room.cx, y: room.cy, z: 0 } : { ...fallback, z: 0 };
}
