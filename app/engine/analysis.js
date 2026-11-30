// Métricas de un layout: ocupación, circulación (¿todo se alcanza desde la puerta?) y medidas propias de cada ambiente.
import { openingRect, roomVoids, areaOf, facesEachOther, rectGap } from './geometry.js';

const CELL = 10;
const NEIGHBORS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const within = (px, py, r) => px > r.x && px < r.x + r.w && py > r.y && py < r.y + r.h;

export function analyze(S) {
  const { room } = S;
  const voids = roomVoids(room);
  const nx = Math.ceil(room.w / CELL);
  const ny = Math.ceil(room.l / CELL);
  const blocked = new Uint8Array(nx * ny);
  let free = 0;
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const px = i * CELL + CELL / 2, py = j * CELL + CELL / 2;
      if (voids.some((v) => within(px, py, v)) || S.placed.some((p) => within(px, py, p.body))) {
        blocked[j * nx + i] = 1; // pared, vacío o mueble
        // el vacío no es superficie del ambiente; el mueble sí cuenta como ocupado, no como libre
      } else free++;
    }
  }

  const seen = new Uint8Array(nx * ny);
  const queue = [];
  for (const o of S.doors) {
    const m = openingRect(room, o, 12);
    const i = Math.min(nx - 1, Math.floor((m.x + m.w / 2) / CELL));
    const j = Math.min(ny - 1, Math.floor((m.y + m.h / 2) / CELL));
    const k = j * nx + i;
    if (!blocked[k] && !seen[k]) { seen[k] = 1; queue.push(k); }
  }
  for (let h = 0; h < queue.length; h++) {
    const k = queue[h];
    const i = k % nx;
    const j = (k - i) / nx;
    for (const [di, dj] of NEIGHBORS) {
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= nx || b >= ny) continue;
      const kk = b * nx + a;
      if (blocked[kk] || seen[kk]) continue;
      seen[kk] = 1;
      queue.push(kk);
    }
  }

  const unreachable = [];
  for (const p of S.placed) {
    if (!(p.piece.front > 0)) continue;
    let ok = false;
    for (let j = 0; j < ny && !ok; j++) {
      for (let i = 0; i < nx && !ok; i++) {
        ok = seen[j * nx + i] === 1 && within(i * CELL + CELL / 2, j * CELL + CELL / 2, p.front);
      }
    }
    if (!ok) unreachable.push(p.piece.name);
  }

  const area = areaOf(room);
  const occupied = S.placed.reduce((s, p) => s + p.body.w * p.body.h, 0);
  return {
    areaM2: area / 10000,
    occupiedPct: (occupied / area) * 100,
    freePct: 100 - (occupied / area) * 100,
    reachablePct: free ? (queue.length / free) * 100 : 100,
    unreachable,
  };
}

const centerDistance = (a, b) => Math.hypot(
  a.body.x + a.body.w / 2 - (b.body.x + b.body.w / 2),
  a.body.y + a.body.h / 2 - (b.body.y + b.body.h / 2),
);

// Medidas propias de cada ambiente, calculadas sobre muebles en formato de salida ({ id, body, facing }).
// tvDist: distancia sofá–TV (cm). triangle: perímetro del triángulo de trabajo de la cocina (cm).
export function layoutMetrics(placed) {
  const find = (pred) => placed.find(pred);
  const rack = find((p) => p.id === 'rackTv');
  const sofa = find((p) => p.id.startsWith('sofa'));
  const sink = find((p) => p.id === 'pileta');
  const stove = find((p) => p.id.startsWith('cocina'));
  const fridge = find((p) => p.id === 'heladera');
  return {
    tvDist: rack && sofa && facesEachOther(sofa, rack) ? Math.round(rectGap(sofa.body, rack.body)) : null,
    triangle: sink && stove && fridge
      ? Math.round(centerDistance(sink, stove) + centerDistance(stove, fridge) + centerDistance(fridge, sink))
      : null,
  };
}
