// Solver: estado de una corrida + operaciones que usan los programas de cada ambiente.
import { PIECES } from '../catalog.js';
import { WALLS, STEP, wallAnchor, wallLen, openingRect } from './geometry.js';
import { hardOk, baseWallScore } from './constraints.js';

export const pieceOf = (id) => ({ id, ...PIECES[id] });
export const hasExtra = (cfg, id) => cfg.extras.includes(id);

function mulberry32(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeSolver(cfg, seedIdx) {
  const rand = mulberry32(seedIdx * 7919 + 17);
  const room = cfg.room;
  const doors = cfg.openings.filter((o) => o.type === 'door');
  const wins = cfg.openings.filter((o) => o.type === 'window');
  const S = {
    cfg, room, rand, placed: [], warnings: [], score: 0, missing: 0, title: 'Propuesta', extra: {},
    doors, wins,
    doorZones: doors.map((o) => openingRect(room, o, o.width)),
    winStrips: wins.map((o) => openingRect(room, o, 25)),
    winsOn: (w) => wins.filter((o) => o.wall === w).length,
    doorsOn: (w) => doors.filter((o) => o.wall === w).length,
  };

  // Todos los candidatos válidos pegados a una pared, puntuados.
  S.wallCands = (id, scoreFn) => {
    const piece = pieceOf(id);
    const out = [];
    for (const wall of WALLS) {
      const len = wallLen(wall, room);
      if (len < piece.w) continue;
      const half = piece.w / 2;
      const ts = [];
      for (let t = half; t <= len - half + 0.01; t += STEP) ts.push(t);
      ts.push(len - half);
      for (const t of ts) {
        const c = { ...wallAnchor(piece, wall, t, room), wall, t, key: wall };
        if (!hardOk(c, S)) continue;
        const extra = scoreFn ? scoreFn(c) : 0;
        if (!Number.isFinite(extra)) continue;
        c.score = baseWallScore(c, S) + extra;
        out.push(c);
      }
    }
    return out;
  };

  // Elige el mejor por "familia" (key). La primera corrida es determinista; las demás agregan ruido.
  S.pick = (cands) => {
    if (!cands.length) return null;
    const best = new Map();
    for (const c of cands) {
      const prev = best.get(c.key);
      if (!prev || prev.score < c.score) best.set(c.key, c);
    }
    const list = [...best.values()];
    if (seedIdx === 0) return list.sort((a, b) => b.score - a.score)[0];
    return list.map((c) => ({ c, s: c.score + rand() * 40 })).sort((a, b) => b.s - a.s)[0].c;
  };

  S.put = (id, cands, { required = false, quiet = false } = {}) => {
    const c = S.pick(cands);
    const name = PIECES[id].name;
    if (!c) {
      if (required) {
        S.missing++;
        S.warnings.push(`No entra: ${name}. El ambiente es muy chico o las aberturas lo impiden.`);
      } else if (!quiet) {
        S.warnings.push(`No hay lugar libre para: ${name.toLowerCase()}. Lo dejamos afuera.`);
      }
      return null;
    }
    S.placed.push(c);
    S.score += c.score;
    return c;
  };

  return S;
}
