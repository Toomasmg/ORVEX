// Reglas de ubicación. `hardOk` son restricciones duras (un candidato que las rompe se descarta);
// `baseWallScore` son preferencias blandas que ordenan los candidatos válidos.
import { PIECES } from '../catalog.js';
import { overlap, inside, wallLen } from './geometry.js';

export function hardOk(c, S) {
  const { room, doorZones, winStrips } = S;
  const piece = c.piece;
  if (!inside(c.body, room)) return false;
  if (doorZones.some((z) => overlap(c.body, z))) return false;
  if (piece.tall && winStrips.some((z) => overlap(c.body, z))) return false;
  if (piece.front > 0 && !inside(c.front, room)) return false;
  if (c.chairs) {
    for (const ch of c.chairs) {
      if (!inside(ch, room) || doorZones.some((z) => overlap(ch, z))) return false;
    }
  }
  for (const p of S.placed) {
    if (overlap(c.body, p.body)) return false;
    if (p.chairs?.some((ch) => overlap(c.body, ch))) return false;
    if (c.chairs?.some((ch) => overlap(ch, p.body))) return false;
    if (p.zone && overlap(c.body, p.zone)) return false;
    if (c.zone && overlap(c.zone, p.body)) return false;
    if (p.piece.front > 0 && overlap(c.body, p.front) && !(PIECES[p.piece.id].allow || []).includes(piece.id)) return false;
    if (piece.front > 0 && overlap(c.front, p.body) && !(piece.allow || []).includes(p.piece.id)) return false;
  }
  return true;
}

export function baseWallScore(c, S) {
  const piece = c.piece;
  const len = wallLen(c.wall, S.room);
  const pref = piece.pref || {};
  let s = 0;
  const gap = Math.min(c.t - piece.w / 2, len - c.t - piece.w / 2);
  if (gap <= 5) s += pref.corner || 0;
  else if (gap < 30) s -= 14; // rinconcito inútil
  if (S.winStrips.some((z) => overlap(c.body, z))) s += (pref.win || 0) * 25;
  if (pref.center) s -= Math.abs(c.t - len / 2) / 6;
  return s;
}
