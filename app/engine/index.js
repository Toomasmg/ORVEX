// API pública del motor.
import { USES } from '../catalog.js';
import { wallLen, roomVoids, overlap, openingRect } from './geometry.js';
import { makeSolver } from './solver.js';
import { analyze, layoutMetrics } from './analysis.js';
import { PROGRAMS } from './programs/index.js';
import { centerOf } from './editing.js';

export {
  overlap, inside, openingRect, notchRect, roomVoids, areaOf, wallSegments, WALL_NAME,
} from './geometry.js';
export {
  newPiece, repose, centerOf, rotateFacing, conflictsFor, evaluateLayout, findSpot,
} from './editing.js';

const MAX_SEEDS = 80; // corridas con distinto ruido para obtener propuestas diferentes
const POOL = 24; // candidatas distintas que se juntan antes de elegir
const KEEP = 3; // propuestas que se devuelven
const MIN_SPREAD = 150; // diferencia mínima (cm en total) entre propuestas elegidas
const MISSING_PENALTY = 300;
const ROTATION_PENALTY = 100;

function solve(cfg, seedIdx) {
  const S = makeSolver(cfg, seedIdx);
  PROGRAMS[cfg.use](cfg, S);

  const metrics = analyze(S);
  if (metrics.reachablePct < 90) S.warnings.push('Hay zonas del ambiente que quedan aisladas desde la puerta.');
  for (const n of metrics.unreachable) S.warnings.push(`El acceso a ${n.toLowerCase()} queda bloqueado.`);

  const [lo, hi] = USES[cfg.use].occupancy;
  const occ = metrics.occupiedPct;
  if (occ > hi) S.warnings.push(`Ambiente muy cargado (${Math.round(occ)}% ocupado). Probá con menos muebles.`);
  const penalty = Math.max(0, lo - occ, occ - hi) * 2;
  const score = S.score - 200 * S.missing - 15 * S.warnings.length - penalty + 10 * S.placed.length;

  const sig = S.placed
    .map((p) => `${p.piece.id}:${Math.round(p.cx / 30)},${Math.round(p.cy / 30)}${p.facing}`)
    .sort()
    .join('|');

  const placed = S.placed.map((p) => ({
    id: p.piece.id, name: p.piece.name, cat: p.piece.cat, w: p.piece.w, d: p.piece.d,
    body: p.body, front: p.front, facing: p.facing, chairs: p.chairs || null,
    chair: !!p.piece.chair, bed: !!p.piece.bed, front0: p.piece.front || 0,
  }));

  return {
    title: S.title,
    placed,
    warnings: S.warnings,
    metrics: { ...metrics, ...layoutMetrics(placed) },
    score,
    missing: S.missing,
    sig,
  };
}

export function validateConfig(cfg) {
  const errors = [];
  const { room, openings } = cfg;
  if (!(room.w >= 150 && room.w <= 1200)) errors.push('El ancho debe estar entre 1,50 y 12 m.');
  if (!(room.l >= 150 && room.l <= 1200)) errors.push('El largo debe estar entre 1,50 y 12 m.');
  if (!openings.some((o) => o.type === 'door')) errors.push('Agregá al menos una puerta.');
  if (room.notch) {
    const { w, l } = room.notch;
    if (!(w >= 50 && l >= 50 && w <= room.w - 100 && l <= room.l - 100)) {
      errors.push('El recorte de la L es demasiado grande: tiene que dejar al menos 1 m de ambiente.');
    }
  }
  const voids = roomVoids(room);
  const cols = voids.filter((v) => v.kind === 'columna');
  if (cols.some((c) => c.x < 0 || c.y < 0 || c.x + c.w > room.w || c.y + c.h > room.l)) errors.push('Una columna se sale del ambiente.');
  if (voids.some((a, i) => voids.slice(i + 1).some((b) => overlap(a, b)))) errors.push('Hay columnas que se pisan entre sí o con el recorte.');
  for (const o of openings) {
    if (o.pos < 0 || o.pos + o.width > wallLen(o.wall, room) + 0.01) errors.push('Una abertura se sale de su pared.');
    else if (voids.some((v) => overlap(openingRect(room, o, 10), v))) errors.push('Una abertura cae sobre el recorte o sobre una columna.');
  }
  return errors;
}

// Cuánto difieren dos propuestas: suma de desplazamientos de cada mueble (cm), más un castigo por girarlo.
export function spread(a, b) {
  let d = 0;
  for (const p of a.placed) {
    const q = b.placed.find((x) => x.id === p.id);
    if (!q) { d += MISSING_PENALTY; continue; }
    const ca = centerOf(p);
    const cb = centerOf(q);
    d += Math.abs(ca.cx - cb.cx) + Math.abs(ca.cy - cb.cy) + (p.facing === q.facing ? 0 : ROTATION_PENALTY);
  }
  return d;
}

// Elige las mejores propuestas que además se diferencien entre sí; si no hay, las más distintas disponibles.
function pickDiverse(sorted, k) {
  const chosen = [sorted[0]];
  while (chosen.length < Math.min(k, sorted.length)) {
    const rest = sorted.filter((v) => !chosen.includes(v));
    const gap = (v) => Math.min(...chosen.map((c) => spread(c, v)));
    const distinct = rest.find((v) => gap(v) >= MIN_SPREAD);
    chosen.push(distinct ?? rest.reduce((best, v) => (gap(v) > gap(best) ? v : best)));
  }
  return chosen;
}

export function generate(cfg) {
  const errors = validateConfig(cfg);
  if (errors.length) return { errors, variants: [] };
  const seen = new Set();
  const all = [];
  for (let i = 0; i < MAX_SEEDS && all.length < POOL; i++) {
    const v = solve(cfg, i);
    if (seen.has(v.sig)) continue;
    seen.add(v.sig);
    all.push(v);
  }
  all.sort((a, b) => b.score - a.score);
  return { errors: [], variants: pickDiverse(all, KEEP).map((v, i) => ({ ...v, label: `Propuesta ${'ABC'[i]}` })) };
}

// Muebles agrupados por tipo, para la lista de la interfaz.
export function summarize(variant) {
  const map = new Map();
  for (const p of variant.placed) {
    const e = map.get(p.id) || { name: p.name, w: p.w, d: p.d, n: 0 };
    e.n++;
    map.set(p.id, e);
  }
  return [...map.values()];
}
