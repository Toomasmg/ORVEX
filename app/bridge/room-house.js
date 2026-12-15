// Puente entre el diseñador de ambientes («Ambiente») y la casa («Plano»). Sin DOM: datos que entran y salen.
//  - roomToConfig: un ambiente rectangular de la casa → configuración del diseñador (medidas, puertas y ventanas).
//  - variantPieces: una propuesta del diseñador → muebles de la casa (piezas con su medida, en coordenadas del ambiente).
//  - furnishRoom: pone esas piezas dentro de un ambiente de la casa (reemplaza los muebles que había adentro).
//  - roomIntoHouse: si el ambiente no venía de la casa, lo dibuja en el plano (muros, aberturas, nombre y muebles).
// El diseñador mide el ambiente por dentro, con x hacia la derecha e y hacia abajo desde la esquina de arriba a la izquierda:
// es el mismo sentido que el plano de la casa, así que pasar de uno a otro es solo correr el origen.
import { PIECES, USES, STYLES } from '../catalog.js';
import { addWall, placeOpening, nextId, openingGeometry, isFree, THICK } from '../house/model.js';
import { levelBounds } from '../house/rooms.js';
import { addFurniture, PIECE, KEY as FURN } from '../furniture/model.js';

const CHAIR = { w: 45, d: 45, h: 90 };
const ROOM_CM = [150, 1200];

/** Uso del diseñador que corresponde al nombre de un ambiente de la casa. */
export function useForName(name = '') {
  const n = name.toLowerCase();
  if (/dormitorio|habitaci|cuarto/.test(n)) return 'dormitorio';
  if (/baño|bano|toilette/.test(n)) return 'bano';
  if (/cocina/.test(n) && !/estar|comedor/.test(n)) return 'cocina';
  if (/lavadero/.test(n)) return 'lavadero';
  if (/estudio|oficina|escritorio/.test(n)) return 'oficina';
  if (/comedor/.test(n) && !/estar/.test(n)) return 'comedor';
  return 'living';
}

/**
 * Configuración del diseñador para un ambiente rectangular de la casa, o { error } si no se puede.
 * @returns {{ cfg: any, target: { levelId: string, x: number, y: number, w: number, l: number, name: string } } | { error: string }}
 */
export function roomToConfig(level, room) {
  if (!room?.rect) return { error: 'Por ahora el diseñador trabaja con ambientes rectangulares.' };
  const b = room.bbox;
  // El formulario del diseñador va de a 5 cm: se redondea hacia abajo, así lo diseñado siempre entra en el ambiente real.
  const w = Math.floor(b.w / 5 + 0.01) * 5, l = Math.floor(b.h / 5 + 0.01) * 5;
  if (w < ROOM_CM[0] || l < ROOM_CM[0] || w > ROOM_CM[1] || l > ROOM_CM[1]) return { error: 'El diseñador trabaja con ambientes de 1,50 a 12 m de lado.' };
  const openings = [];
  for (const o of level.openings) {
    const wall = level.walls.find((x) => x.id === o.wall);
    if (!wall || isFree(wall)) continue;
    const { a, b: e } = openingGeometry(wall, o);
    const t = wall.thick / 2 + 1;
    const horiz = a[1] === e[1];
    const lo = horiz ? Math.min(a[0], e[0]) : Math.min(a[1], e[1]), hi = horiz ? Math.max(a[0], e[0]) : Math.max(a[1], e[1]);
    let side = null;
    if (horiz && lo >= b.x - 1 && hi <= b.x + b.w + 1) side = Math.abs(a[1] - (b.y - t + 1)) <= 3 ? 'N' : Math.abs(a[1] - (b.y + b.h + t - 1)) <= 3 ? 'S' : null;
    if (!horiz && lo >= b.y - 1 && hi <= b.y + b.h + 1) side = Math.abs(a[0] - (b.x - t + 1)) <= 3 ? 'W' : Math.abs(a[0] - (b.x + b.w + t - 1)) <= 3 ? 'E' : null;
    if (!side) continue;
    const pos = Math.max(0, Math.round((lo - (horiz ? b.x : b.y)) / 5) * 5);
    const width = Math.min(Math.floor((hi - lo) / 5 + 0.01) * 5, (horiz ? w : l) - pos);
    if (width >= 50) openings.push({ type: o.type, wall: side, pos, width });
  }
  const use = useForName(room.name);
  return {
    cfg: { use, main: USES[use].defMain || USES[use].main[0].id, extras: USES[use].extras.filter((x) => x.def).map((x) => x.id), style: 'nordico', room: { w, l }, openings },
    target: { levelId: level.id, x: b.x, y: b.y, w, l, name: room.name || USES[use].label },
  };
}

// facing (hacia dónde mira el frente) → giro del mueble en la casa
const ROT = { S: 0, W: 90, N: 180, E: 270 };

/**
 * Muebles de una propuesta, con su medida y su lugar dentro del ambiente (centro, en cm desde la esquina interior).
 * @returns {{ label: string, w: number, d: number, h: number, color: string, x: number, y: number, rot: number }[]}
 */
export function variantPieces(variant, styleId = 'nordico') {
  const colors = STYLES[styleId]?.colors ?? {};
  const out = [];
  for (const p of variant.placed) {
    const def = PIECES[p.id] ?? {};
    let rot = ROT[p.facing] ?? 0;
    const turned = rot === 90 || rot === 270;
    if ((turned ? p.d : p.w) !== Math.round(p.body.w)) rot = turned ? 0 : 90; // por si el cuerpo no coincide con el giro
    out.push({ label: p.name, w: p.w, d: p.d, h: def.h ?? 75, color: colors[p.cat] ?? '#d6d3d1', x: p.body.x + p.body.w / 2, y: p.body.y + p.body.h / 2, rot });
    for (const c of p.chairs ?? []) out.push({ label: 'Silla', w: CHAIR.w, d: CHAIR.d, h: CHAIR.h, color: colors.madera ?? '#e7d3b3', x: c.x + c.w / 2, y: c.y + c.h / 2, rot: 0 });
  }
  return out;
}

const insideRect = (f, t) => f.x >= t.x && f.x <= t.x + t.w && f.y >= t.y && f.y <= t.y + t.l;

/** Pone las piezas en el ambiente `target` del nivel; antes quita los muebles que había adentro. Devuelve cuántas puso. */
export function furnishRoom(house, level, target, pieces) {
  level[FURN] = (level[FURN] ?? []).filter((f) => !insideRect(f, target));
  let n = 0;
  for (const p of pieces) {
    if (addFurniture(house, level, { type: PIECE, x: target.x + p.x, y: target.y + p.y, rot: p.rot, label: p.label, w: p.w, d: p.d, h: p.h, color: p.color })) n++;
  }
  return n;
}

// Contorno interior del ambiente (polígono en sentido horario, en pantalla), con el recorte de la L si lo tiene.
function interiorOutline(room) {
  const { w, l } = room;
  const n = room.notch;
  if (!n) return [[0, 0], [w, 0], [w, l], [0, l]];
  const { corner, w: nw, l: nl } = n;
  switch (corner) {
    case 'NE': return [[0, 0], [w - nw, 0], [w - nw, nl], [w, nl], [w, l], [0, l]];
    case 'NW': return [[nw, 0], [w, 0], [w, l], [0, l], [0, nl], [nw, nl]];
    case 'SE': return [[0, 0], [w, 0], [w, l - nl], [w - nw, l - nl], [w - nw, l], [0, l]];
    default: return [[0, 0], [w, 0], [w, l], [nw, l], [nw, l - nl], [0, l - nl]]; // SW
  }
}

// Corre cada lado de un polígono ortogonal (horario) hacia afuera `d` cm: los ejes de los muros.
function offsetOutline(pts, d) {
  const n = pts.length;
  const lines = pts.map((p, i) => {
    const q = pts[(i + 1) % n];
    const horiz = p[1] === q[1];
    // en sentido horario (y hacia abajo) el exterior queda a la izquierda de la marcha
    const out = horiz ? (q[0] > p[0] ? [0, -1] : [0, 1]) : (q[1] > p[1] ? [1, 0] : [-1, 0]);
    return { horiz, at: horiz ? p[1] + out[1] * d : p[0] + out[0] * d };
  });
  return pts.map((_, i) => {
    const prev = lines[(i - 1 + n) % n], cur = lines[i];
    return prev.horiz ? [cur.at, prev.at] : [prev.at, cur.at];
  });
}

/**
 * Dibuja en el plano un ambiente diseñado aparte (a la derecha de lo que ya hay) con sus aberturas, su nombre y sus muebles.
 * @returns {{ target: { levelId: string, x: number, y: number, w: number, l: number, name: string }, walls: number, pieces: number }}
 */
export function roomIntoHouse(house, level, cfg, pieces, thick = THICK.interior) {
  const b = levelBounds(level);
  const x0 = b ? Math.ceil((b.x + b.w + 150) / 10) * 10 : 0, y0 = b ? Math.round(b.y / 10) * 10 + thick : 0;
  const ring = offsetOutline(interiorOutline(cfg.room), thick / 2).map(([x, y]) => [x0 + x, y0 + y]);
  let walls = 0;
  ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]; if (addWall(house, level, { x1: p[0], y1: p[1], x2: q[0], y2: q[1], thick })) walls++; });
  // Aberturas: cada una en el muro del lado que corresponde (los lados del rectángulo que contiene al ambiente).
  for (const o of cfg.openings) {
    const along = o.pos + o.width / 2;
    const [x, y] = { N: [x0 + along, y0 - thick / 2], S: [x0 + along, y0 + cfg.room.l + thick / 2], W: [x0 - thick / 2, y0 + along], E: [x0 + cfg.room.w + thick / 2, y0 + along] }[o.wall];
    const horiz = o.wall === 'N' || o.wall === 'S';
    const w = level.walls.find((q) => (horiz ? q.y1 === q.y2 && Math.abs(q.y1 - y) < 1 && x > q.x1 && x < q.x2 : q.x1 === q.x2 && Math.abs(q.x1 - x) < 1 && y > q.y1 && y < q.y2));
    if (w) placeOpening(house, level, w.id, horiz ? x : y, o.type, o.width);
  }
  const target = { levelId: level.id, x: x0, y: y0, w: cfg.room.w, l: cfg.room.l, name: USES[cfg.use]?.label ?? 'Ambiente' };
  level.labels.push({ id: nextId(house, 't'), x: Math.round(x0 + cfg.room.w / 2), y: Math.round(y0 + cfg.room.l / 2), text: target.name });
  return { target, walls, pieces: furnishRoom(house, level, target, pieces) };
}
