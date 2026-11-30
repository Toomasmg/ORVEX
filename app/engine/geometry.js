// Geometría pura. Todo en cm; origen arriba a la izquierda, x → derecha, y → abajo.
// Paredes vistas en planta: N arriba, E derecha, S abajo, W izquierda.
// Un mueble "apoyado en la pared W" tiene el respaldo contra W y mira hacia E.

export const WALLS = ['N', 'E', 'S', 'W'];
export const OPP = { N: 'S', S: 'N', E: 'W', W: 'E' };
export const WALL_NAME = { N: 'de arriba', E: 'de la derecha', S: 'de abajo', W: 'de la izquierda' };

export const STEP = 10; // paso de búsqueda de posiciones
export const SIDE = 55; // espacio lateral deseable junto a la cama
export const CHAIR = 45; // lado de una silla
export const PULL = 65; // espacio para correr las sillas

export const overlap = (a, b) =>
  a.x < b.x + b.w - 0.5 && a.x + a.w > b.x + 0.5 && a.y < b.y + b.h - 0.5 && a.y + a.h > b.y + 0.5;

export const inside = (r, room) =>
  r.x >= -0.5 && r.y >= -0.5 && r.x + r.w <= room.w + 0.5 && r.y + r.h <= room.l + 0.5;

export const wallLen = (wall, room) => (wall === 'N' || wall === 'S' ? room.w : room.l);

// Coordenada del centro de un candidato a lo largo de su pared.
export const along = (c) => (c.wall === 'N' || c.wall === 'S' ? c.cx : c.cy);

export function openingRect(room, o, depth) {
  const { wall, pos, width } = o;
  switch (wall) {
    case 'N': return { x: pos, y: 0, w: width, h: depth };
    case 'S': return { x: pos, y: room.l - depth, w: width, h: depth };
    case 'W': return { x: 0, y: pos, w: depth, h: width };
    default: return { x: room.w - depth, y: pos, w: depth, h: width };
  }
}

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

// Mueble con el respaldo pegado a una pared, centrado en t a lo largo de ella.
export function wallAnchor(piece, wall, t, room) {
  const d = piece.d;
  switch (wall) {
    case 'N': return place(piece, t, d / 2, 'S');
    case 'S': return place(piece, t, room.l - d / 2, 'N');
    case 'W': return place(piece, d / 2, t, 'E');
    default: return place(piece, room.w - d / 2, t, 'W');
  }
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
