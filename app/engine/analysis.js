// Métricas de un layout: ocupación y circulación (¿todo se alcanza desde la puerta?).
import { openingRect } from './geometry.js';

const CELL = 10;
const NEIGHBORS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const within = (px, py, r) => px > r.x && px < r.x + r.w && py > r.y && py < r.y + r.h;

export function analyze(S) {
  const { room } = S;
  const nx = Math.ceil(room.w / CELL);
  const ny = Math.ceil(room.l / CELL);
  const blocked = new Uint8Array(nx * ny);
  let free = 0;
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const hit = S.placed.some((p) => within(i * CELL + CELL / 2, j * CELL + CELL / 2, p.body));
      if (hit) blocked[j * nx + i] = 1;
      else free++;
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

  const area = room.w * room.l;
  const occupied = S.placed.reduce((s, p) => s + p.body.w * p.body.h, 0);
  return {
    areaM2: area / 10000,
    occupiedPct: (occupied / area) * 100,
    freePct: 100 - (occupied / area) * 100,
    reachablePct: free ? (queue.length / free) * 100 : 100,
    unreachable,
  };
}
