// Plano como dibujo técnico neutro: capas con polilíneas y textos en cm (y hacia abajo, como el plano en pantalla).
// Es la base común de los formatos exportables (DXF, PDF a escala): ninguno conoce el motor ni el DOM.
import { fmtM } from '../units.js';
import { roomVoids, wallSegments, areaOf } from '../engine/geometry.js';

const WALL_T = 14; // grosor de muro que se marca en las ventanas

export const LAYERS = {
  PAREDES: { dxf: 7, rgb: [0.1, 0.1, 0.12], width: 1.4 },
  COLUMNAS: { dxf: 7, rgb: [0.1, 0.1, 0.12], width: 1.4 },
  ABERTURAS: { dxf: 5, rgb: [0.02, 0.41, 0.63], width: 0.8 },
  MUEBLES: { dxf: 3, rgb: [0.27, 0.25, 0.22], width: 0.8 },
  ZONAS_USO: { dxf: 8, rgb: [0.55, 0.36, 0.96], width: 0.5, dash: true },
  ESCALERAS: { dxf: 6, rgb: [0.35, 0.3, 0.25], width: 0.8 },
  SAN_ARTEFACTOS: { dxf: 5, rgb: [0.12, 0.23, 0.54], width: 0.8 },
  SAN_AGUA_FRIA: { dxf: 5, rgb: [0.01, 0.52, 0.78], width: 0.9 },
  SAN_AGUA_CALIENTE: { dxf: 1, rgb: [0.86, 0.15, 0.15], width: 0.9 },
  SAN_CLOACA: { dxf: 6, rgb: [0.47, 0.2, 0.04], width: 1.1, dash: true },
  ELEC_PUNTOS: { dxf: 1, rgb: [0.8, 0.1, 0.1], width: 0.9 },
  ELEC_CANALIZACION: { dxf: 1, rgb: [0.8, 0.1, 0.1], width: 0.6, dash: true },
  EST_VIGAS: { dxf: 8, rgb: [0.4, 0.4, 0.45], width: 1.2, dash: true },
  EST_COLUMNAS: { dxf: 7, rgb: [0.1, 0.1, 0.15], width: 1 },
  GAS_CANERIA: { dxf: 2, rgb: [0.79, 0.54, 0.02], width: 1, },
  GAS_PUNTOS: { dxf: 2, rgb: [0.7, 0.33, 0.04], width: 0.8 },
  PLU_CANERIA: { dxf: 4, rgb: [0.03, 0.57, 0.7], width: 1, dash: true },
  PLU_PUNTOS: { dxf: 4, rgb: [0.08, 0.45, 0.55], width: 0.8 },
  CAL_IDA: { dxf: 1, rgb: [0.86, 0.15, 0.15], width: 1 },
  CAL_RETORNO: { dxf: 5, rgb: [0.15, 0.39, 0.92], width: 0.9, dash: true },
  CAL_PUNTOS: { dxf: 1, rgb: [0.73, 0.11, 0.11], width: 0.8 },
  TERRENO: { dxf: 3, rgb: [0.37, 0.54, 0.24], width: 1, },
  RETIRO: { dxf: 5, rgb: [0.15, 0.39, 0.92], width: 0.6, dash: true },
  REPLANTEO: { dxf: 4, rgb: [0.62, 0.18, 0.5], width: 0.4, dash: true },
  VISTA: { dxf: 8, rgb: [0.45, 0.45, 0.48], width: 0.5 },
  TECHO: { dxf: 1, rgb: [0.55, 0.22, 0.12], width: 1 },
  SUELO: { dxf: 3, rgb: [0.2, 0.4, 0.15], width: 1.6 },
  NIVELES: { dxf: 5, rgb: [0.15, 0.39, 0.92], width: 0.4, dash: true },
  CORTE: { dxf: 1, rgb: [0.85, 0.1, 0.1], width: 0.9, dash: true },
  COTAS: { dxf: 1, rgb: [0.4, 0.4, 0.4], width: 0.5 },
  TEXTOS: { dxf: 2, rgb: [0.1, 0.1, 0.12], width: 0.5 },
};

// Los formatos de salida usan solo ASCII: sin tildes, ñ ni símbolos.
export function ascii(s) {
  return String(s)
    .replace(/×/g, 'x').replace(/²/g, '2').replace(/[·•]/g, '-').replace(/[–—]/g, '-')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^\x20-\x7e]/g, '?');
}

const rectPts = ({ x, y, w, h }) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
/** @returns {Record<string, any>} */
export const poly = (layer, pts, closed = false, extra = {}) => ({ kind: 'poly', layer, pts, closed, ...extra });
/** @returns {Record<string, any>} */
export const text = (layer, x, y, str, extra = {}) => ({ kind: 'text', layer, x, y, text: ascii(str), ...extra });
const fmt = fmtM;

// Extremos A y B de una abertura sobre su pared y la normal n hacia adentro del ambiente.
function openingFrame(room, o) {
  const { wall, pos, width } = o;
  return {
    N: { A: [pos, 0], B: [pos + width, 0], n: [0, 1] },
    S: { A: [pos, room.l], B: [pos + width, room.l], n: [0, -1] },
    W: { A: [0, pos], B: [0, pos + width], n: [1, 0] },
    E: { A: [room.w, pos], B: [room.w, pos + width], n: [-1, 0] },
  }[wall];
}

function openingEntities(room, o) {
  const g = openingFrame(room, o);
  if (o.type === 'window') {
    const out = (p, t) => [p[0] - g.n[0] * t, p[1] - g.n[1] * t]; // hacia el espesor del muro
    return [
      poly('ABERTURAS', [g.A, g.B, out(g.B, WALL_T), out(g.A, WALL_T)], true),
      poly('ABERTURAS', [out(g.A, WALL_T / 2), out(g.B, WALL_T / 2)]),
    ];
  }
  const [H, C] = [g.A, g.B]; // bisagra y extremo cerrado
  const O = [H[0] + g.n[0] * o.width, H[1] + g.n[1] * o.width]; // hoja abierta a 90°
  const arc = [];
  for (let i = 0; i <= 16; i++) {
    const t = (Math.PI / 2) * (i / 16);
    arc.push([
      H[0] + (C[0] - H[0]) * Math.cos(t) + (O[0] - H[0]) * Math.sin(t),
      H[1] + (C[1] - H[1]) * Math.cos(t) + (O[1] - H[1]) * Math.sin(t),
    ]);
  }
  return [poly('ABERTURAS', [H, O]), poly('ABERTURAS', arc)];
}

function dimensions(room) {
  const { w, l } = room;
  const off = 45, tick = 6;
  return [
    poly('COTAS', [[0, -off], [w, -off]]),
    poly('COTAS', [[0, -off - tick], [0, -off + tick]]),
    poly('COTAS', [[w, -off - tick], [w, -off + tick]]),
    text('COTAS', w / 2, -off - 12, fmt(w), { size: 8, align: 'c' }),
    poly('COTAS', [[-off, 0], [-off, l]]),
    poly('COTAS', [[-off - tick, 0], [-off + tick, 0]]),
    poly('COTAS', [[-off - tick, l], [-off + tick, l]]),
    text('COTAS', -off - 12, l / 2, fmt(l), { size: 8, align: 'c', vertical: true }),
  ];
}

// `variant` es una propuesta del motor (placed: muebles con body, front, name, w, d).
export function buildDrawing({ room, openings, variant }) {
  const entities = [];
  for (const s of wallSegments(room)) {
    const horizontal = s.wall === 'N' || s.wall === 'S';
    entities.push(poly('PAREDES', horizontal ? [[s.from, s.fixed], [s.to, s.fixed]] : [[s.fixed, s.from], [s.fixed, s.to]]));
  }
  for (const v of roomVoids(room)) if (v.kind === 'columna') entities.push(poly('COLUMNAS', rectPts(v), true));
  openings.forEach((o) => entities.push(...openingEntities(room, o)));
  for (const p of variant.placed) if (p.front0 > 0) entities.push(poly('ZONAS_USO', rectPts(p.front), true));
  for (const p of variant.placed) {
    entities.push(poly('MUEBLES', rectPts(p.body), true, { fill: true }));
    for (const c of p.chairs || []) entities.push(poly('MUEBLES', rectPts(c), true));
    const b = p.body;
    entities.push(text('TEXTOS', b.x + b.w / 2, b.y + b.h / 2, p.name, {
      size: 7, align: 'c', fit: Math.max(b.w, b.h) - 6, vertical: b.h > b.w * 1.5,
    }));
  }
  entities.push(...dimensions(room));

  const bounds = { minX: -80, minY: -80, maxX: room.w + 20, maxY: room.l + 20 };
  const lines = [
    `ORVEX - ${ascii(`${variant.label} - ${variant.title}`)}`,
    `Ambiente de ${fmt(room.w)} x ${fmt(room.l)} - Superficie ${(areaOf(room) / 10000).toFixed(1).replace('.', ',')} m2`,
    'Esquema orientativo. No apto para obra ni tramites; consulte a un profesional matriculado.',
  ];
  return { entities, bounds, lines };
}
