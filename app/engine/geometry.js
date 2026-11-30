// Geometría pura. Todo en cm; origen arriba a la izquierda, x → derecha, y → abajo.
//
// Forma del ambiente: un rectángulo (room.w × room.l) del que se pueden restar "vacíos":
// el recorte de esquina de una L (room.notch) y las columnas o partes salientes (room.columns).
// Paredes: cada tramo recto del borde, con la dirección en que mira el RESPALDO de un mueble
// apoyado en él (N = respaldo al norte, mira al sur). Ver wallSegments.

export const WALLS = ['N', 'E', 'S', 'W'];
export const OPP = { N: 'S', S: 'N', E: 'W', W: 'E' };
export const WALL_NAME = { N: 'de arriba', E: 'de la derecha', S: 'de abajo', W: 'de la izquierda' };

export const STEP = 10; // paso de búsqueda de posiciones
export const SIDE = 55; // espacio lateral deseable junto a la cama
export const CHAIR = 45; // lado de una silla
export const PULL = 65; // espacio para correr las sillas

export const overlap = (a, b) =>
  a.x < b.x + b.w - 0.5 && a.x + a.w > b.x + 0.5 && a.y < b.y + b.h - 0.5 && a.y + a.h > b.y + 0.5;

/* ---------- Forma del ambiente ---------- */

// Rectángulo que falta en la esquina de una L, o null.
export function notchRect(room) {
  const n = room.notch;
  if (!n) return null;
  return {
    x: n.corner.endsWith('E') ? room.w - n.w : 0,
    y: n.corner.startsWith('S') ? room.l - n.l : 0,
    w: n.w,
    h: n.l,
  };
}

// Se calcula una vez por objeto `room` (se asume que no se modifica después de crearlo).
const voidsCache = new WeakMap();
export function roomVoids(room) {
  let v = voidsCache.get(room);
  if (!v) {
    const n = notchRect(room);
    const cols = (room.columns || []).map((c) => ({ x: c.x, y: c.y, w: c.w, h: c.l, kind: 'columna' }));
    v = n ? [{ ...n, kind: 'recorte' }, ...cols] : cols;
    voidsCache.set(room, v);
  }
  return v;
}

export const areaOf = (room) => room.w * room.l - roomVoids(room).reduce((s, v) => s + v.w * v.h, 0);

export const inside = (r, room) =>
  r.x >= -0.5 && r.y >= -0.5 && r.x + r.w <= room.w + 0.5 && r.y + r.h <= room.l + 0.5
  && !roomVoids(room).some((v) => overlap(r, v));

// Largo de una pared del rectángulo exterior (donde van las puertas y ventanas).
export const wallLen = (wall, room) => (wall === 'N' || wall === 'S' ? room.w : room.l);

/* ---------- Tramos de pared ---------- */

const subtract = (from, to, cuts) => {
  let parts = [[from, to]];
  for (const [a, b] of cuts) {
    parts = parts.flatMap(([s, e]) => (b <= s || a >= e
      ? [[s, e]]
      : [[s, Math.min(e, a)], [Math.max(s, b), e]].filter(([x, y]) => y - x > 0.5)));
  }
  return parts;
};

// Todos los tramos rectos contra los que se puede apoyar un mueble:
// { id, wall, side: 'bbox'|'void', fixed (coordenada de la pared), from, to (a lo largo de ella) }.
export function wallSegments(room) {
  const voids = roomVoids(room);
  const segs = [];
  const add = (wall, side, fixed, from, to) => segs.push({ id: `${wall}:${fixed}:${from}`, wall, side, fixed, from, to });
  const cuts = (pred, axis) => voids.filter(pred).map((v) => (axis === 'x' ? [v.x, v.x + v.w] : [v.y, v.y + v.h]));

  for (const [a, b] of subtract(0, room.w, cuts((v) => v.y === 0, 'x'))) add('N', 'bbox', 0, a, b);
  for (const [a, b] of subtract(0, room.w, cuts((v) => v.y + v.h === room.l, 'x'))) add('S', 'bbox', room.l, a, b);
  for (const [a, b] of subtract(0, room.l, cuts((v) => v.x === 0, 'y'))) add('W', 'bbox', 0, a, b);
  for (const [a, b] of subtract(0, room.l, cuts((v) => v.x + v.w === room.w, 'y'))) add('E', 'bbox', room.w, a, b);

  for (const v of voids) {
    if (v.y > 0) add('S', 'void', v.y, v.x, v.x + v.w); // borde de arriba del vacío: el mueble queda arriba
    if (v.y + v.h < room.l) add('N', 'void', v.y + v.h, v.x, v.x + v.w);
    if (v.x > 0) add('E', 'void', v.x, v.y, v.y + v.h);
    if (v.x + v.w < room.w) add('W', 'void', v.x + v.w, v.y, v.y + v.h);
  }
  return segs;
}

export const segLen = (s) => s.to - s.from;
export const segMid = (s) => (s.from + s.to) / 2;

// Coordenada del centro de un candidato a lo largo de su pared.
export const along = (c) => (c.wall === 'N' || c.wall === 'S' ? c.cx : c.cy);

// Aberturas que caen sobre un tramo de pared exterior.
export function openingsOn(openings, seg, room) {
  if (seg.side !== 'bbox') return [];
  const fixed = { N: 0, S: room.l, W: 0, E: room.w }[seg.wall];
  return openings.filter((o) => o.wall === seg.wall && fixed === seg.fixed && o.pos < seg.to && o.pos + o.width > seg.from);
}

export function openingRect(room, o, depth) {
  const { wall, pos, width } = o;
  switch (wall) {
    case 'N': return { x: pos, y: 0, w: width, h: depth };
    case 'S': return { x: pos, y: room.l - depth, w: width, h: depth };
    case 'W': return { x: 0, y: pos, w: depth, h: width };
    default: return { x: room.w - depth, y: pos, w: depth, h: width };
  }
}

/* ---------- Muebles ---------- */

// Ubica un mueble por su centro y hacia dónde mira. Devuelve cuerpo y zona de uso.
export function place(piece, cx, cy, facing) {
  const vertical = facing === 'E' || facing === 'W';
  const bw = vertical ? piece.d : piece.w;
  const bh = vertical ? piece.w : piece.d;
  const body = { x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh };
  const fl = piece.front || 0;
  const front =
    facing === 'S' ? { x: body.x, y: body.y + bh, w: bw, h: fl }
    : facing === 'N' ? { x: body.x, y: body.y - fl, w: bw, h: fl }
    : facing === 'E' ? { x: body.x + bw, y: body.y, w: fl, h: bh }
    : { x: body.x - fl, y: body.y, w: fl, h: bh };
  return { piece, body, front, facing, cx, cy };
}

// Mueble con el respaldo pegado a un tramo de pared, centrado en t a lo largo de él.
export function wallAnchor(piece, seg, t) {
  const d = piece.d;
  switch (seg.wall) {
    case 'N': return place(piece, t, seg.fixed + d / 2, 'S');
    case 'S': return place(piece, t, seg.fixed - d / 2, 'N');
    case 'W': return place(piece, seg.fixed + d / 2, t, 'E');
    default: return place(piece, seg.fixed - d / 2, t, 'W');
  }
}

// Espacio libre a los costados de un mueble apoyado en la pared (inodoro, bidet).
export function sideZone(body, wall, s) {
  return wall === 'N' || wall === 'S'
    ? { x: body.x - s, y: body.y, w: body.w + 2 * s, h: body.h }
    : { x: body.x, y: body.y - s, w: body.w, h: body.h + 2 * s };
}

export function chairsFor(body, n, horizontal) {
  const per = n / 2;
  const out = [];
  for (let side = 0; side < 2; side++) {
    for (let i = 0; i < per; i++) {
      out.push(horizontal
        ? {
          x: body.x + ((i + 0.5) * body.w) / per - CHAIR / 2,
          y: side === 0 ? body.y - CHAIR + 8 : body.y + body.h - 8,
          w: CHAIR, h: CHAIR,
        }
        : {
          x: side === 0 ? body.x - CHAIR + 8 : body.x + body.w - 8,
          y: body.y + ((i + 0.5) * body.h) / per - CHAIR / 2,
          w: CHAIR, h: CHAIR,
        });
    }
  }
  return out;
}

/* ---------- Relaciones entre muebles ---------- */

// Distancia entre los bordes más cercanos de dos rectángulos (0 si se tocan).
export function rectGap(a, b) {
  const dx = Math.max(0, a.x - (b.x + b.w), b.x - (a.x + a.w));
  const dy = Math.max(0, a.y - (b.y + b.h), b.y - (a.y + a.h));
  return Math.hypot(dx, dy);
}

// ¿a mira hacia b y b hacia a, con las caras enfrentadas (p. ej. sofá y TV)?
export function facesEachOther(a, b, minOverlap = 40) {
  if (a.facing !== OPP[b.facing]) return false;
  const A = a.body, B = b.body;
  const ox = Math.min(A.x + A.w, B.x + B.w) - Math.max(A.x, B.x);
  const oy = Math.min(A.y + A.h, B.y + B.h) - Math.max(A.y, B.y);
  switch (a.facing) {
    case 'S': return B.y >= A.y + A.h - 1 && ox >= minOverlap;
    case 'N': return B.y + B.h <= A.y + 1 && ox >= minOverlap;
    case 'E': return B.x >= A.x + A.w - 1 && oy >= minOverlap;
    default: return B.x + B.w <= A.x + 1 && oy >= minOverlap;
  }
}

// Margen libre (hasta `max` cm) alrededor de un conjunto de rectángulos, respetando paredes y vacíos.
export function clearance(rects, room, max) {
  const x0 = Math.min(...rects.map((r) => r.x));
  const y0 = Math.min(...rects.map((r) => r.y));
  const x1 = Math.max(...rects.map((r) => r.x + r.w));
  const y1 = Math.max(...rects.map((r) => r.y + r.h));
  for (let m = max; m > 0; m -= 5) {
    if (inside({ x: x0 - m, y: y0 - m, w: x1 - x0 + 2 * m, h: y1 - y0 + 2 * m }, room)) return m;
  }
  return 0;
}
