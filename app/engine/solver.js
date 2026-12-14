// Solver: estado de una corrida + operaciones que usan los programas de cada ambiente.
import { PIECES } from '../catalog.js';
import { STEP, wallSegments, wallAnchor, sideZone, openingsOn, openingRect } from './geometry.js';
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

// Cálculos que no dependen de la corrida (candidatos del primer mueble): se hacen una vez por configuración.
const memoByConfig = new WeakMap();

export function makeSolver(cfg, seedIdx) {
  const rand = mulberry32(seedIdx * 7919 + 17);
  const room = cfg.room;
  if (!memoByConfig.has(cfg)) memoByConfig.set(cfg, new Map());
  const memo = memoByConfig.get(cfg);
  const doors = cfg.openings.filter((o) => o.type === 'door');
  const wins = cfg.openings.filter((o) => o.type === 'window');
  const S = {
    cfg, room, rand, placed: [], warnings: [], score: 0, missing: 0, title: 'Propuesta',
    doors, wins,
    segments: wallSegments(room),
    doorZones: doors.map((o) => openingRect(room, o, o.width)),
    winStrips: wins.map((o) => openingRect(room, o, 25)),
    winsOn: (seg) => openingsOn(wins, seg, room).length,
    doorsOn: (seg) => openingsOn(doors, seg, room).length,
  };

  // Devuelve el resultado guardado para `key` o lo calcula. Solo para cosas que no dependen de la corrida.
  S.once = (key, compute) => {
    if (!memo.has(key)) memo.set(key, compute());
    return memo.get(key);
  };

  // Todos los candidatos válidos pegados a una pared (de cualquier tramo), puntuados.
  // Para el primer mueble no hay nada colocado, así que el resultado es igual en todas las corridas.
  S.wallCands = (id, scoreFn) => (S.placed.length ? computeWallCands(id, scoreFn) : S.once(`wall:${id}`, () => computeWallCands(id, scoreFn)));

  const computeWallCands = (id, scoreFn) => {
    const piece = pieceOf(id);
    const out = [];
    for (const seg of S.segments) {
      const half = piece.w / 2;
      if (seg.to - seg.from < piece.w) continue;
      const ts = [];
      for (let t = seg.from + half; t <= seg.to - half + 0.01; t += STEP) ts.push(t);
      ts.push(seg.to - half);
      for (const t of ts) {
        /** @type {any} */
        const c = { ...wallAnchor(piece, seg, t), wall: seg.wall, seg, t, key: seg.id };
        if (piece.side) c.zone = sideZone(c.body, seg.wall, piece.side);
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
