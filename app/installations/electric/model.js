// Instalación eléctrica de una casa: puntos (luces, llaves, tomas, tablero) y circuitos, nivel por nivel.
// Se enchufa al modelo de la casa como una capa (`level.electric`); sin DOM, igual que el resto de los modelos.
//
//   electric = { points: [{ id, type, x, y, circuit }], circuits: [{ id, kind, name }] }
import { registerLevelExtension, nextId, isHoriz } from '../../house/model.js';

export const KEY = 'electric';

// `height`: a qué altura del piso va el punto (cm). Las luces van en el techo.
export const POINT_TYPES = {
  luz: { label: 'Boca de luz', short: 'Luz', kind: 'iluminacion', height: null },
  llave: { label: 'Llave de luz', short: 'Llave', kind: 'iluminacion', height: 120 },
  toma: { label: 'Tomacorriente', short: 'Toma', kind: 'tomas', height: 30 },
  toma20: { label: 'Toma de 20 A (aire, horno)', short: 'Toma 20 A', kind: 'especial', height: 30 },
  tablero: { label: 'Tablero', short: 'Tablero', kind: 'tablero', height: 150 },
};

// Criterios de planificación de ORVEX (no son norma): sección orientativa y cantidad de puntos por circuito.
export const CIRCUIT_KINDS = {
  iluminacion: { label: 'Iluminación', section: 1.5, max: 15 },
  tomas: { label: 'Tomas', section: 2.5, max: 15 },
  especial: { label: 'Uso especial', section: 2.5, max: 1 },
};

const LIMIT_POINTS = 400;
const SNAP = 5;
const WALL_FACE_TOL = 40; // a esta distancia de un muro, llaves y tomas se pegan a su cara

export const emptyElectric = () => ({ points: [], circuits: [] });
const snap = (v) => Math.round(v / SNAP) * SNAP;

// Si (x, y) está cerca de un muro, lo apoya sobre la cara del muro del lado donde se hizo clic.
export function snapToWall(level, x, y, tol = WALL_FACE_TOL) {
  let best = null;
  for (const w of level.walls) {
    const half = w.thick / 2;
    const horiz = isHoriz(w);
    const along = horiz ? x : y, across = horiz ? y : x;
    const [a, b] = horiz ? [w.x1, w.x2] : [w.y1, w.y2];
    const center = horiz ? w.y1 : w.x1;
    const dist = Math.abs(across - center) - half;
    if (along < a - half || along > b + half || dist > tol) continue;
    if (!best || dist < best.dist) {
      const face = center + (across < center ? -half : half);
      best = { dist, x: horiz ? snap(along) : face, y: horiz ? face : snap(along) };
    }
  }
  return best ? { x: best.x, y: best.y } : { x: snap(x), y: snap(y) };
}

function newCircuit(house, level, kind) {
  const n = level.electric.circuits.filter((c) => c.kind === kind).length + 1;
  const c = { id: nextId(house, 'c'), kind, name: `${CIRCUIT_KINDS[kind].label} ${n}` };
  level.electric.circuits.push(c);
  return c;
}

// Primer circuito del mismo tipo con lugar; si no hay, se crea uno.
function circuitFor(house, level, kind) {
  const free = level.electric.circuits.find((c) => c.kind === kind
    && level.electric.points.filter((p) => p.circuit === c.id).length < CIRCUIT_KINDS[kind].max);
  return free ?? newCircuit(house, level, kind);
}

function dropEmptyCircuits(level) {
  const used = new Set(level.electric.points.map((p) => p.circuit));
  level.electric.circuits = level.electric.circuits.filter((c) => used.has(c.id));
}

export function addPoint(house, level, { type, x, y }) {
  const def = POINT_TYPES[type];
  const e = level.electric;
  if (!def || e.points.length >= LIMIT_POINTS) return null;
  const pos = def.height == null ? { x: snap(x), y: snap(y) } : snapToWall(level, x, y);
  if (type === 'tablero') e.points = e.points.filter((p) => p.type !== 'tablero'); // uno por nivel: se reemplaza
  const point = { id: nextId(house, 'e'), type, ...pos, circuit: type === 'tablero' ? null : circuitFor(house, level, def.kind).id };
  e.points.push(point);
  dropEmptyCircuits(level);
  return point;
}

export function removePoint(level, id) {
  level.electric.points = level.electric.points.filter((p) => p.id !== id);
  dropEmptyCircuits(level);
}

export function movePoint(level, id, x, y) {
  const p = level.electric.points.find((q) => q.id === id);
  if (!p) return false;
  const def = POINT_TYPES[p.type];
  Object.assign(p, def.height == null ? { x: snap(x), y: snap(y) } : snapToWall(level, x, y));
  return true;
}

// Pasa un punto a otro circuito del mismo tipo (`circuitId` = null: a uno nuevo).
export function assignCircuit(house, level, pointId, circuitId) {
  const p = level.electric.points.find((q) => q.id === pointId);
  if (!p || p.type === 'tablero') return false;
  const kind = POINT_TYPES[p.type].kind;
  const target = circuitId == null ? newCircuit(house, level, kind) : level.electric.circuits.find((c) => c.id === circuitId);
  if (!target || target.kind !== kind) return false;
  p.circuit = target.id;
  dropEmptyCircuits(level);
  return true;
}

function sanitize(raw, { level, fresh, num }) {
  const out = emptyElectric();
  const ids = new Set();
  for (const c of (Array.isArray(raw?.circuits) ? raw.circuits : []).slice(0, 60)) {
    if (!CIRCUIT_KINDS[c?.kind]) continue;
    const id = fresh('c', c?.id);
    ids.add(id);
    out.circuits.push({ id, kind: c.kind, name: String(c?.name ?? CIRCUIT_KINDS[c.kind].label).slice(0, 40) });
  }
  let board = false;
  for (const p of (Array.isArray(raw?.points) ? raw.points : []).slice(0, LIMIT_POINTS)) {
    const def = POINT_TYPES[p?.type];
    const x = num(p?.x, -6000, 6000), y = num(p?.y, -6000, 6000);
    if (!def || x == null || y == null) continue;
    if (p.type === 'tablero') { if (board) continue; board = true; }
    const circuit = ids.has(p?.circuit) && out.circuits.find((c) => c.id === p.circuit).kind === def.kind ? p.circuit : null;
    out.points.push({ id: fresh('e', p?.id), type: p.type, x, y, circuit: p.type === 'tablero' ? null : circuit });
  }
  // Un punto sin circuito válido se reubica en uno nuevo del tipo que le toca
  for (const p of out.points) {
    if (p.type === 'tablero' || p.circuit) continue;
    const kind = POINT_TYPES[p.type].kind;
    let c = out.circuits.find((q) => q.kind === kind && out.points.filter((r) => r.circuit === q.id).length < CIRCUIT_KINDS[kind].max);
    if (!c) {
      c = { id: fresh('c', null), kind, name: `${CIRCUIT_KINDS[kind].label} ${out.circuits.filter((q) => q.kind === kind).length + 1}` };
      out.circuits.push(c);
    }
    p.circuit = c.id;
  }
  void level;
  return out;
}

registerLevelExtension({ key: KEY, empty: emptyElectric, sanitize });
