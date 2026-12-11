// Cómputo de la instalación eléctrica: cuántos puntos, cuánta canalización y cuánto cable por sección.
import { KEY, POINT_TYPES, CIRCUIT_KINDS } from './model.js';
import { routeLevel } from './route.js';

const WASTE = 1.1; // 10 % de desperdicio y empalmes
const CONDUCTORS = 3; // fase, neutro y tierra: es un esquema, el número real depende del tipo de llave y de circuito

// Bajada desde el techo (por donde corre la canalización) hasta el punto.
const dropOf = (p, ceiling) => {
  const h = POINT_TYPES[p.type].height;
  return h == null ? 0 : Math.max(0, ceiling - h);
};

export function computeElectric(house) {
  const counts = {};
  const circuits = [];
  const cableBySection = {};
  let conduitCm = 0;
  for (const level of house.levels) {
    const e = level[KEY];
    for (const p of e.points) counts[p.type] = (counts[p.type] ?? 0) + 1;
    const board = e.points.find((p) => p.type === 'tablero');
    for (const r of routeLevel(level)) {
      const pts = e.points.filter((p) => p.circuit === r.circuit.id);
      const drops = pts.reduce((s, p) => s + dropOf(p, level.height), 0) + (board ? dropOf(board, level.height) : 0);
      const lengthM = ((board ? r.length + drops : 0) * WASTE) / 100;
      const section = CIRCUIT_KINDS[r.circuit.kind].section;
      conduitCm += board ? r.length + drops : 0;
      cableBySection[section] = (cableBySection[section] ?? 0) + lengthM * CONDUCTORS;
      circuits.push({ level: level.name, name: r.circuit.name, kind: r.circuit.kind, points: pts.length, conduitM: lengthM, section, routed: !!board });
    }
  }
  const round = (v) => Math.ceil(v);
  return {
    counts, circuits,
    conduitM: round((conduitCm * WASTE) / 100),
    cable: Object.entries(cableBySection).map(([section, m]) => ({ section: Number(section), m: round(m) })).sort((a, b) => a.section - b.section),
  };
}
