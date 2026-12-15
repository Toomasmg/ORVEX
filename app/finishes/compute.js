// Superficies de acabados: piso (m² del ambiente) y paredes (perímetro × altura, menos puertas y ventanas).
import { FLOORS, WALLS } from './catalog.js';
import { finishOf } from './model.js';
import { openingGeometry, wallOf } from '../house/model.js';
import { SLAB_CM } from '../house/quantities.js';

const round1 = (v) => Math.round(v * 10) / 10;

// m² de aberturas que miran a este ambiente: se prueba de qué lado del muro cae cada una.
function openingsM2(level, analysis, room) {
  let cm2 = 0;
  for (const o of level.openings) {
    const w = wallOf(level, o.wall);
    if (!w) continue;
    const { a, b } = openingGeometry(w, o);
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, d = w.thick / 2 + 6;
    const c = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / c, ny = (b[0] - a[0]) / c; // a ambos lados del muro
    const probes = [[mx + nx * d, my + ny * d], [mx - nx * d, my - ny * d]];
    if (probes.some(([x, y]) => analysis.roomAt(x, y) === room)) cm2 += o.width * Math.min(o.h, level.height - SLAB_CM - o.sill);
  }
  return cm2 / 1e4;
}

/**
 * @returns `{ floors: [{key,label,m2}], walls: [{key,label,m2}], unassigned: { floorM2, wallM2 } }`
 */
export function computeFinishes(house, analyses) {
  const floors = new Map(), walls = new Map();
  let floorPending = 0, wallPending = 0;
  house.levels.forEach((level, i) => {
    const an = analyses[i];
    for (const room of an.rooms) {
      const fin = finishOf(level, an, room);
      const wallM2 = Math.max(0, (room.perimeter / 100) * ((level.height - SLAB_CM) / 100) - openingsM2(level, an, room));
      if (fin.floor) floors.set(fin.floor, (floors.get(fin.floor) ?? 0) + room.area); else floorPending += room.area;
      if (fin.wall) walls.set(fin.wall, (walls.get(fin.wall) ?? 0) + wallM2); else wallPending += wallM2;
    }
  });
  const rows = (map, cat) => [...map].map(([key, m2]) => ({ key, label: cat[key].label, m2: round1(m2) }));
  return { floors: rows(floors, FLOORS), walls: rows(walls, WALLS), unassigned: { floorM2: round1(floorPending), wallM2: round1(wallPending) } };
}
