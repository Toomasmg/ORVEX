// Caras de muro para las instalaciones: las llaves, tomas y artefactos de pared se apoyan sobre la cara del muro más
// cercano (recto, en diagonal o curvo). Sin DOM. Lo comparten la capa eléctrica, la sanitaria y las redes.
import { isHoriz } from '../house/model.js';
import { project, pointAt, lengthOf } from '../freewalls/geometry.js';

/**
 * Punto sobre la cara del muro más cercano a (x, y), del lado donde se hizo clic, o null si no hay muro a menos de `tol` cm.
 * En los muros rectos la posición a lo largo del muro se redondea con `snap`.
 * @returns {{ x: number, y: number, dist: number } | null}
 */
export function nearestFace(level, x, y, tol, snap = (v) => v) {
  let best = null;
  for (const w of level.walls) {
    const half = w.thick / 2, horiz = isHoriz(w);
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
  for (const w of level.freewalls ?? []) {
    const pr = project(w, x, y);
    const dist = pr.across - w.thick / 2;
    if (dist > tol || (best && dist >= best.dist)) continue;
    const [cx, cy] = pointAt(w, pr.along);
    const len = Math.hypot(x - cx, y - cy) || 1;
    const k = w.thick / 2 / len; // del eje hacia el punto, hasta la cara
    best = { dist, x: Math.round(cx + (x - cx) * k), y: Math.round(cy + (y - cy) * k) };
  }
  return best;
}

/** Normal (hacia afuera del muro, del lado del punto) de la cara sobre la que está `p`, o null si no está sobre una cara. */
export function faceNormal(level, p) {
  for (const w of level.walls) {
    const half = w.thick / 2, horiz = isHoriz(w);
    const across = horiz ? p.y : p.x, center = horiz ? w.y1 : w.x1, along = horiz ? p.x : p.y;
    const [a, b] = horiz ? [w.x1, w.x2] : [w.y1, w.y2];
    if (Math.abs(Math.abs(across - center) - half) > 1 || along < a - half || along > b + half) continue;
    const dir = across < center ? -1 : 1;
    return horiz ? [0, dir] : [dir, 0];
  }
  for (const w of level.freewalls ?? []) {
    const pr = project(w, p.x, p.y);
    if (Math.abs(pr.across - w.thick / 2) > 1.5 || pr.along <= 0 || pr.along >= lengthOf(w)) continue;
    const [cx, cy] = pointAt(w, pr.along);
    const len = Math.hypot(p.x - cx, p.y - cy) || 1;
    return [(p.x - cx) / len, (p.y - cy) / len];
  }
  return null;
}
