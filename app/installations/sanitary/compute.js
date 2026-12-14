// Cómputo de la instalación sanitaria: artefactos, metros de caño por red y diámetro, y piezas (codos y uniones T).
import { KEY, POINT_TYPES, NETS, COLLECTOR_DIAMETER, WATER_DIAMETER } from './model.js';
import { routeLevel } from './route.js';

const WASTE = 1.1; // 10 % de desperdicio
const VERTICAL_CM = 80; // bajada y subida de cada artefacto de agua por la pared (esquema)

// Diámetro (mm) del tramo que lleva a un artefacto. En la cloaca, un tramo del que cuelgan otros es colector (110 mm).
function diameterOf(net, seg, feeds) {
  if (net === 'cloaca') return feeds ? COLLECTOR_DIAMETER : (POINT_TYPES[seg.to.type].drain || 50);
  return seg.from.type === 'entrada' || seg.from.type === 'calentador' ? WATER_DIAMETER.main : WATER_DIAMETER.branch;
}

export function computeSanitary(house) {
  const counts = {};
  const pipes = {}; // "red|diámetro" -> cm
  let elbows = 0, tees = 0;
  const unrouted = new Set();
  for (const level of house.levels) {
    for (const p of level[KEY].points) counts[p.type] = (counts[p.type] ?? 0) + 1;
    for (const r of routeLevel(level)) {
      const fixtures = level[KEY].points.filter((p) => POINT_TYPES[p.type].nets.includes(r.net) && POINT_TYPES[p.type].role === 'fixture');
      if (fixtures.length && !r.rooted) unrouted.add(r.net);
      const feeding = new Set(r.segments.map((q) => q.from.id));
      for (const seg of r.segments) {
        const key = `${r.net}|${diameterOf(r.net, seg, feeding.has(seg.to.id))}`;
        const vertical = r.net === 'cloaca' ? 0 : VERTICAL_CM;
        pipes[key] = (pipes[key] ?? 0) + seg.length + vertical;
        elbows += seg.path.length - 1; // un codo por cada giro y uno al llegar al artefacto
        if (!['entrada', 'calentador', 'camara'].includes(seg.from.type)) tees++;
      }
    }
  }
  return {
    counts, elbows, tees, unrouted: [...unrouted],
    pipes: Object.entries(pipes).map(([key, cm]) => {
      const [net, diameter] = key.split('|');
      return { net, label: NETS[net].label, diameter: Number(diameter), m: Math.ceil((cm * WASTE) / 100) };
    }).sort((a, b) => a.net.localeCompare(b.net) || b.diameter - a.diameter),
  };
}
