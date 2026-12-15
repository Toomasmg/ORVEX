// Replanteo: los ejes de la planta (columnas A, B, C… e hileras 1, 2, 3…) y dónde cae cada abertura respecto de ellos,
// para poder marcar la obra en el terreno. Sin DOM: recibe un nivel y devuelve datos.
import { openingGeometry, isHoriz, wallOf, isFree } from './model.js';

const MERGE = 5; // ejes a menos de 5 cm se consideran el mismo

export function alpha(i) {
  let n = i, s = '';
  do { s = String.fromCharCode(65 + (n % 26)) + s; n = Math.floor(n / 26) - 1; } while (n >= 0);
  return s;
}

const merge = (list) => [...new Set(list)].sort((p, q) => p - q).reduce((acc, v) => (acc.length && v - acc.at(-1) <= MERGE ? acc : [...acc, v]), []);

/**
 * @returns {{ xs: {pos:number,label:string}[], ys: {pos:number,label:string}[], openings: any[] }}
 *   xs = ejes verticales (letras, de izquierda a derecha); ys = ejes horizontales (números, de arriba hacia abajo).
 *   Cada abertura trae `tag` (P1, V1…), el eje de referencia más cercano `ref` y su distancia `from` (cm) hasta el borde cercano.
 */
export function buildLayout(level) {
  const xs = merge(level.walls.filter((w) => !isHoriz(w)).map((w) => w.x1)).map((pos, i) => ({ pos, label: alpha(i) }));
  const ys = merge(level.walls.filter(isHoriz).map((w) => w.y1)).map((pos, i) => ({ pos, label: String(i + 1) }));
  const count = { door: 0, window: 0 };
  const byId = new Map(level.walls.map((w) => [w.id, w]));
  const openings = [];
  for (const o of level.openings) {
    const w = byId.get(o.wall) ?? wallOf(level, o.wall);
    if (!w) continue;
    const { a, b } = openingGeometry(w, o);
    if (isFree(w)) { // en un muro libre no hay ejes: se mide desde el inicio del muro, sobre su eje
      count[o.type] = (count[o.type] ?? 0) + 1;
      openings.push({
        id: o.id, wall: w.id, type: o.type, tag: `${o.type === 'door' ? 'P' : 'V'}${count[o.type]}`,
        width: o.width, h: o.h, sill: o.sill, a, b, mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], horiz: Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]),
        axis: null, ref: null, fromRef: null, free: Math.abs(w.sag) >= 1 ? 'curvo' : 'en diagonal', fromStart: o.pos,
      });
      continue;
    }
    const horiz = isHoriz(w);
    const from = horiz ? a[0] : a[1];
    const axes = horiz ? xs : ys; // se mide sobre el muro, contra los ejes que lo cruzan
    const ref = [...axes].reverse().find((ax) => ax.pos <= from + MERGE) ?? axes[0] ?? null;
    const own = horiz ? ys : xs;
    const onAxis = own.reduce((best, ax) => (Math.abs(ax.pos - (horiz ? w.y1 : w.x1)) < Math.abs(best.pos - (horiz ? w.y1 : w.x1)) ? ax : best), own[0] ?? { pos: 0, label: '?' });
    count[o.type] = (count[o.type] ?? 0) + 1;
    openings.push({
      id: o.id, wall: w.id, type: o.type, tag: `${o.type === 'door' ? 'P' : 'V'}${count[o.type]}`,
      width: o.width, h: o.h, sill: o.sill, a, b, mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], horiz,
      axis: onAxis.label, ref: ref ? ref.label : null, fromRef: ref ? Math.max(0, Math.round(from - ref.pos)) : null,
    });
  }
  return { xs, ys, openings };
}
