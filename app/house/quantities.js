// Cómputo general de la obra gruesa: muros, revoques, mampostería, aberturas, pisos y escaleras.
// Son cantidades orientativas para presupuestar: los coeficientes son criterios de ORVEX que hay que verificar con el proveedor.
import { analyzeLevel } from './rooms.js';
import { wallLength } from './model.js';
import { lengthOf } from '../freewalls/geometry.js';
import { roofGeometry } from '../roof/geometry.js';

export const SLAB_CM = 20;
export const WASTE = 0.1;
// Ladrillos huecos por m² de muro (cara de 33 × 18 con junta). Los muros de 30 cm o más se arman con dos hojas.
export const BRICKS_PER_M2 = 15;
export const brickKind = (thick) => (thick <= 10 ? 'hueco de 8' : thick <= 15 ? 'hueco de 12' : thick <= 20 ? 'hueco de 18' : 'hueco de 18 en doble hoja');
const leaves = (thick) => (thick >= 30 ? 2 : 1);
const round1 = (v) => Math.round(v * 10) / 10;

export function computeQuantities(house, analyses = null) {
  const kinds = new Map();
  const openings = new Map();
  const levels = [];
  const stairs = { count: 0 };
  let floorM2 = 0, slabM2 = 0;
  house.levels.forEach((level, i) => {
    const an = analyses?.[i] ?? analyzeLevel(level);
    const top = level.height - SLAB_CM;
    let lenM = 0, netM2 = 0;
    for (const w of level.walls) {
      const len = wallLength(w) / 100;
      const cuts = level.openings.filter((o) => o.wall === w.id).reduce((s, o) => s + (o.width / 100) * (Math.min(o.h, top - o.sill) / 100), 0);
      const net = Math.max(0, len * (top / 100) - cuts);
      lenM += len; netM2 += net;
      const k = brickKind(w.thick);
      const row = kinds.get(k) ?? { kind: k, netM2: 0, lengthM: 0 };
      row.netM2 += net; row.lengthM += len;
      row.units = (row.units ?? 0) + net * BRICKS_PER_M2 * leaves(w.thick);
      kinds.set(k, row);
    }
    for (const w of level.freewalls ?? []) {
      const cuts = level.openings.filter((o) => o.wall === w.id).reduce((s, o) => s + (o.width / 100) * (Math.min(o.h, top - o.sill) / 100), 0);
      const len = lengthOf(w) / 100, net = Math.max(0, len * (top / 100) - cuts);
      lenM += len; netM2 += net;
      const k = brickKind(w.thick);
      const row = kinds.get(k) ?? { kind: k, netM2: 0, lengthM: 0 };
      row.netM2 += net; row.lengthM += len;
      row.units = (row.units ?? 0) + net * BRICKS_PER_M2 * leaves(w.thick);
      kinds.set(k, row);
    }
    for (const o of level.openings) {
      const key = `${o.type}:${o.width}x${o.h}`;
      const row = openings.get(key) ?? { type: o.type, width: o.width, h: o.h, count: 0 };
      row.count++;
      openings.set(key, row);
    }
    stairs.count += level.stairs.length;
    const useful = an.rooms.reduce((s, r) => s + r.area, 0);
    floorM2 += useful; slabM2 += an.coveredM2;
    levels.push({ name: level.name, wallLengthM: round1(lenM), wallNetM2: round1(netM2), floorM2: round1(useful), coveredM2: round1(an.coveredM2) });
  });
  const roof = roofGeometry(house);
  const masonry = [...kinds.values()].map((r) => ({ kind: r.kind, lengthM: round1(r.lengthM), netM2: round1(r.netM2), units: Math.ceil(r.units * (1 + WASTE)) }));
  const netM2 = masonry.reduce((s, r) => s + r.netM2, 0);
  return {
    levels, masonry,
    openings: [...openings.values()].sort((a, b) => a.type.localeCompare(b.type) || a.width - b.width),
    totals: {
      wallLengthM: round1(levels.reduce((s, l) => s + l.wallLengthM, 0)),
      wallNetM2: round1(netM2),
      plasterM2: round1(netM2 * 2), // revoque en las dos caras
      bricks: masonry.reduce((s, r) => s + r.units, 0),
      floorM2: round1(floorM2), slabM2: round1(slabM2), stairs: stairs.count,
      roofM2: roof ? round1(roof.slopeM2) : 0,
      doors: [...openings.values()].filter((o) => o.type === 'door').reduce((s, o) => s + o.count, 0),
      windows: [...openings.values()].filter((o) => o.type === 'window').reduce((s, o) => s + o.count, 0),
    },
  };
}
