// Utilidades compartidas por los programas de cada ambiente.
import { SIDE, inside, overlap, place } from '../geometry.js';
import { hardOk } from '../constraints.js';
import { pieceOf } from '../solver.js';

// Candidatos para un mueble delante de otro (p. ej. mesa ratona frente al sofá), por distintas separaciones.
export function frontOf(S, anchor, id, gaps, ideal = 40) {
  const piece = pieceOf(id);
  const f = anchor.facing;
  const edge = f === 'S' ? anchor.body.y + anchor.body.h
    : f === 'N' ? anchor.body.y
    : f === 'E' ? anchor.body.x + anchor.body.w
    : anchor.body.x;
  const out = [];
  for (const g of gaps) {
    const dc = g + piece.d / 2;
    const cx = f === 'E' ? edge + dc : f === 'W' ? edge - dc : anchor.cx;
    const cy = f === 'S' ? edge + dc : f === 'N' ? edge - dc : anchor.cy;
    /** @type {any} */
    const c = { ...place(piece, cx, cy, f), key: String(g) };
    if (!hardOk(c, S)) continue;
    c.score = -Math.abs(g - ideal);
    out.push(c);
  }
  return out;
}

// Cuántos costados de una cama (de a SIDE cm) quedan libres.
export function sidesFree(c, S) {
  const b = c.body;
  const sides = c.wall === 'N' || c.wall === 'S'
    ? [{ x: b.x - SIDE, y: b.y, w: SIDE, h: b.h }, { x: b.x + b.w, y: b.y, w: SIDE, h: b.h }]
    : [{ x: b.x, y: b.y - SIDE, w: b.w, h: SIDE }, { x: b.x, y: b.y + b.h, w: b.w, h: SIDE }];
  return sides.filter((r) => inside(r, S.room) && !S.placed.some((p) => overlap(r, p.body))).length;
}
