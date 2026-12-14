// Instalación sanitaria de una casa: artefactos y puntos de conexión, nivel por nivel (`level.sanitary`).
// Tres redes: agua fría, agua caliente y desagüe cloacal. Cada artefacto sabe a qué redes se conecta.
//
//   sanitary = { points: [{ id, type, x, y }] }
import { registerLevelExtension, nextId, isHoriz } from '../../house/model.js';

export const KEY = 'sanitary';

export const NETS = {
  fria: { label: 'Agua fría', color: '#0284c7' },
  caliente: { label: 'Agua caliente', color: '#dc2626' },
  cloaca: { label: 'Desagüe cloacal', color: '#78350f' },
};

// role: 'fixture' consume/descarga | 'source' alimenta una red (entrada de agua, calentador) | 'sink' recibe la cloaca.
// nets: redes que toca el artefacto; drain: diámetro del desagüe (mm); size: tamaño dibujado en el plano (cm, ancho × fondo).
// Diámetros y tamaños son orientativos (criterio de ORVEX): el proyecto real sigue el reglamento de la prestadora local.
export const POINT_TYPES = {
  inodoro: { label: 'Inodoro', short: 'Inodoro', role: 'fixture', nets: ['fria', 'cloaca'], drain: 110, size: [38, 65], wall: true },
  bidet: { label: 'Bidet', short: 'Bidet', role: 'fixture', nets: ['fria', 'caliente', 'cloaca'], drain: 40, size: [36, 55], wall: true },
  lavatorio: { label: 'Lavatorio', short: 'Lavatorio', role: 'fixture', nets: ['fria', 'caliente', 'cloaca'], drain: 40, size: [55, 45], wall: true },
  ducha: { label: 'Ducha', short: 'Ducha', role: 'fixture', nets: ['fria', 'caliente', 'cloaca'], drain: 50, size: [80, 80], wall: false },
  banera: { label: 'Bañera', short: 'Bañera', role: 'fixture', nets: ['fria', 'caliente', 'cloaca'], drain: 50, size: [170, 70], wall: true },
  pileta: { label: 'Pileta de cocina', short: 'Pileta', role: 'fixture', nets: ['fria', 'caliente', 'cloaca'], drain: 50, size: [120, 55], wall: true },
  lavarropas: { label: 'Lavarropas', short: 'Lavarropas', role: 'fixture', nets: ['fria', 'cloaca'], drain: 50, size: [60, 60], wall: true },
  lavadero: { label: 'Pileta de lavadero', short: 'Lavadero', role: 'fixture', nets: ['fria', 'caliente', 'cloaca'], drain: 50, size: [60, 50], wall: true },
  canilla: { label: 'Canilla de servicio', short: 'Canilla', role: 'fixture', nets: ['fria'], drain: 0, size: [14, 14], wall: true },
  entrada: { label: 'Entrada de agua (tanque o medidor)', short: 'Entrada', role: 'source', nets: ['fria'], size: [30, 30], wall: true, single: true },
  calentador: { label: 'Calefón o termotanque', short: 'Calefón', role: 'source', nets: ['caliente', 'fria'], size: [40, 40], wall: true },
  camara: { label: 'Cámara o columna de desagüe', short: 'Cámara', role: 'sink', nets: ['cloaca'], size: [40, 40], wall: false, single: true },
};

export const COLLECTOR_DIAMETER = 110; // mm: colector hacia la cámara
export const WATER_DIAMETER = { main: 25, branch: 20 }; // mm (3/4" y 1/2")

const LIMIT_POINTS = 300;
const SNAP = 5;
const WALL_FACE_TOL = 60;

export const emptySanitary = () => ({ points: [] });
const snap = (v) => Math.round(v / SNAP) * SNAP;

// Normal (hacia el interior del ambiente) de la cara de muro sobre la que está el punto, o null si no está sobre un muro.
export function wallFaceNormal(level, p) {
  for (const w of level.walls) {
    const half = w.thick / 2;
    const horiz = isHoriz(w);
    const across = horiz ? p.y : p.x, center = horiz ? w.y1 : w.x1, along = horiz ? p.x : p.y;
    const [a, b] = horiz ? [w.x1, w.x2] : [w.y1, w.y2];
    if (Math.abs(Math.abs(across - center) - half) > 1 || along < a - half || along > b + half) continue;
    const dir = across < center ? -1 : 1;
    return horiz ? [0, dir] : [dir, 0];
  }
  return null;
}

// Los artefactos de pared se apoyan en la cara del muro más cercano (como llaves y tomas); el resto queda donde se puso.
export function snapPosition(level, type, x, y) {
  const def = POINT_TYPES[type];
  if (!def.wall) return { x: snap(x), y: snap(y) };
  let best = null;
  for (const w of level.walls) {
    const half = w.thick / 2;
    const horiz = isHoriz(w);
    const along = horiz ? x : y, across = horiz ? y : x;
    const [a, b] = horiz ? [w.x1, w.x2] : [w.y1, w.y2];
    const center = horiz ? w.y1 : w.x1;
    const dist = Math.abs(across - center) - half;
    if (along < a - half || along > b + half || dist > WALL_FACE_TOL) continue;
    if (!best || dist < best.dist) {
      const face = center + (across < center ? -half : half);
      best = { dist, x: horiz ? snap(along) : face, y: horiz ? face : snap(along) };
    }
  }
  return best ? { x: best.x, y: best.y } : { x: snap(x), y: snap(y) };
}

export function addPoint(house, level, { type, x, y }) {
  const def = POINT_TYPES[type];
  const s = level[KEY];
  if (!def || s.points.length >= LIMIT_POINTS) return null;
  if (def.single) s.points = s.points.filter((p) => p.type !== type); // uno por nivel: se reemplaza
  const point = { id: nextId(house, 'q'), type, ...snapPosition(level, type, x, y) };
  s.points.push(point);
  return point;
}

export function removePoint(level, id) {
  level[KEY].points = level[KEY].points.filter((p) => p.id !== id);
}

export function movePoint(level, id, x, y) {
  const p = level[KEY].points.find((q) => q.id === id);
  if (!p) return false;
  Object.assign(p, snapPosition(level, p.type, x, y));
  return true;
}

function sanitize(raw, { fresh, num }) {
  const out = emptySanitary();
  const singles = new Set();
  for (const p of (Array.isArray(raw?.points) ? raw.points : []).slice(0, LIMIT_POINTS)) {
    const def = POINT_TYPES[p?.type];
    const x = num(p?.x, -6000, 6000), y = num(p?.y, -6000, 6000);
    if (!def || x == null || y == null) continue;
    if (def.single) { if (singles.has(p.type)) continue; singles.add(p.type); }
    out.points.push({ id: fresh('q', p?.id), type: p.type, x, y });
  }
  return out;
}

registerLevelExtension({ key: KEY, empty: emptySanitary, sanitize });
