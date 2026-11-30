import { STEP, PULL, place, chairsFor } from '../geometry.js';
import { hardOk } from '../constraints.js';
import { hasExtra, pieceOf } from '../solver.js';

const COMFORT = 60; // cm libres alrededor de la mesa para correr las sillas

// Mesa exenta con sillas: se busca en toda la superficie, en las dos orientaciones.
function tableCandidates(S, piece) {
  const { room } = S;
  const out = [];
  for (const horizontal of [true, false]) {
    const facing = horizontal ? 'S' : 'E';
    for (let cx = 0; cx <= room.w; cx += STEP) {
      for (let cy = 0; cy <= room.l; cy += STEP) {
        const c = place(piece, cx, cy, facing);
        c.chairs = chairsFor(c.body, piece.chairs, horizontal);
        c.zone = { x: c.body.x - PULL, y: c.body.y - PULL, w: c.body.w + PULL * 2, h: c.body.h + PULL * 2 };
        c.key = `${horizontal ? 'h' : 'v'}${cx < room.w / 2 ? 'l' : 'r'}${cy < room.l / 2 ? 't' : 'b'}`;
        if (!hardOk(c, S)) continue;
        const rects = [c.body, ...c.chairs];
        const x0 = Math.min(...rects.map((q) => q.x));
        const y0 = Math.min(...rects.map((q) => q.y));
        const x1 = Math.max(...rects.map((q) => q.x + q.w));
        const y1 = Math.max(...rects.map((q) => q.y + q.h));
        c.margin = Math.max(Math.min(x0, y0, room.w - x1, room.l - y1), 0);
        c.score = (c.margin >= COMFORT ? 40 : (c.margin / COMFORT) * 40) - Math.hypot(cx - room.w / 2, cy - room.l / 2) / 8;
        out.push(c);
      }
    }
  }
  return out;
}

export function programComedor(cfg, S) {
  const table = S.put(cfg.main, tableCandidates(S, pieceOf(cfg.main)), { required: true });
  if (table) {
    S.title = table.facing === 'S' ? 'Mesa a lo ancho' : 'Mesa a lo largo';
    if (table.margin < COMFORT) {
      S.warnings.push('Espacio justo alrededor de la mesa: para correr las sillas conviene dejar 60 cm o más.');
    }
  }
  if (hasExtra(cfg, 'aparador')) S.put('aparador', S.wallCands('aparador'));
  if (hasExtra(cfg, 'biblioteca')) S.put('biblioteca', S.wallCands('biblioteca'));
}
