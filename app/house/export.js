// Planta de un nivel como dibujo técnico neutro (el mismo formato que usan export/dxf.js y export/pdf.js).
import { ascii } from '../export/drawing.js';
import { wallRect } from './rooms.js';
import { openingGeometry } from './model.js';
import { electricEntities, ELECTRIC_LEGEND } from '../installations/electric/export.js';
import { computeElectric } from '../installations/electric/compute.js';
import { sanitaryEntities, SANITARY_LEGEND } from '../installations/sanitary/export.js';
import { computeSanitary } from '../installations/sanitary/compute.js';

const WALL_FILL = [0.16, 0.16, 0.19];
const fmt = (cm) => `${(cm / 100).toFixed(2).replace('.', ',')} m`;
const m2 = (v) => `${v.toFixed(1).replace('.', ',')} m2`;
const poly = (layer, pts, closed = false, extra = {}) => ({ kind: 'poly', layer, pts, closed, ...extra });
const text = (layer, x, y, str, extra = {}) => ({ kind: 'text', layer, x, y, text: ascii(str), ...extra });
const rectPts = ({ x, y, w, h }) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

function openingEntities(wall, o) {
  const { a, b, n } = openingGeometry(wall, o);
  const t = wall.thick;
  const horiz = wall.y1 === wall.y2;
  const off = horiz ? [0, t / 2] : [t / 2, 0];
  const side = (p, sgn) => [p[0] + off[0] * sgn, p[1] + off[1] * sgn];
  if (o.type === 'window') {
    return [
      poly('ABERTURAS', [side(a, -1), side(b, -1), side(b, 1), side(a, 1)], true),
      poly('ABERTURAS', [a, b]),
    ];
  }
  const [hinge, closed] = o.flip ? [b, a] : [a, b];
  const open = [hinge[0] + n[0] * o.width, hinge[1] + n[1] * o.width];
  const arc = [];
  for (let i = 0; i <= 16; i++) {
    const k = (Math.PI / 2) * (i / 16);
    arc.push([
      hinge[0] + (closed[0] - hinge[0]) * Math.cos(k) + (open[0] - hinge[0]) * Math.sin(k),
      hinge[1] + (closed[1] - hinge[1]) * Math.cos(k) + (open[1] - hinge[1]) * Math.sin(k),
    ]);
  }
  return [poly('ABERTURAS', [side(a, -1), side(b, -1), side(b, 1), side(a, 1)], true), poly('ABERTURAS', [hinge, open]), poly('ABERTURAS', arc)];
}

// Cotas en cadena: una por tramo entre muros, a lo largo de un lado de la planta.
function chainDims(level, b, off) {
  const merge = (list) => [...new Set(list)].sort((p, q) => p - q).filter((v, i, a) => i === 0 || v - a[i - 1] > 5);
  const xs = merge([b.x, b.x + b.w, ...level.walls.filter((w) => w.x1 === w.x2).map((w) => w.x1)]);
  const ys = merge([b.y, b.y + b.h, ...level.walls.filter((w) => w.y1 === w.y2).map((w) => w.y1)]);
  const out = [];
  const tick = 5;
  xs.forEach((x, i) => {
    out.push(poly('COTAS', [[x, b.y - off - tick], [x, b.y - off + tick]]));
    if (i && x - xs[i - 1] >= 30) out.push(poly('COTAS', [[xs[i - 1], b.y - off], [x, b.y - off]]), text('COTAS', (x + xs[i - 1]) / 2, b.y - off - 7, fmt(x - xs[i - 1]), { size: 6, align: 'c', fit: x - xs[i - 1] - 4 }));
  });
  ys.forEach((y, i) => {
    out.push(poly('COTAS', [[b.x - off - tick, y], [b.x - off + tick, y]]));
    if (i && y - ys[i - 1] >= 30) out.push(poly('COTAS', [[b.x - off, ys[i - 1]], [b.x - off, y]]), text('COTAS', b.x - off - 7, (y + ys[i - 1]) / 2, fmt(y - ys[i - 1]), { size: 6, align: 'c', vertical: true, fit: y - ys[i - 1] - 4 }));
  });
  return out;
}

function stairEntities(st) {
  const vertical = st.dir === 'N' || st.dir === 'S';
  const len = vertical ? st.h : st.w;
  const n = Math.max(2, Math.round(len / 28));
  const out = [poly('ESCALERAS', rectPts({ x: st.x, y: st.y, w: st.w, h: st.h }), true)];
  for (let i = 1; i < n; i++) {
    const t = (len * i) / n;
    out.push(poly('ESCALERAS', vertical ? [[st.x, st.y + t], [st.x + st.w, st.y + t]] : [[st.x + t, st.y], [st.x + t, st.y + st.h]]));
  }
  const cx = st.x + st.w / 2, cy = st.y + st.h / 2, half = len * 0.35;
  const [dx, dy] = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }[st.dir];
  const tip = [cx + dx * half, cy + dy * half];
  out.push(poly('ESCALERAS', [[cx - dx * half, cy - dy * half], tip]),
    poly('ESCALERAS', [[tip[0] - dx * 10 - dy * 6, tip[1] - dy * 10 + dx * 6], tip, [tip[0] - dx * 10 + dy * 6, tip[1] - dy * 10 - dx * 6]]));
  return out;
}

/** @param mode 'plano' (arquitectura completa) | 'electrico' | 'sanitario' (muros + esa capa, sin superficies) */
export function buildHouseDrawing({ level, analysis, mode = 'plano', house = null }) {
  const entities = [];
  for (const w of level.walls) entities.push(poly('PAREDES', rectPts(wallRect(w)), true, { fill: true, fillColor: WALL_FILL }));
  const byId = new Map(level.walls.map((w) => [w.id, w]));
  for (const o of level.openings) {
    const w = byId.get(o.wall);
    if (w) entities.push(...openingEntities(w, o));
  }
  for (const st of level.stairs) entities.push(...stairEntities(st));
  if (mode === 'electrico') entities.push(...electricEntities(level));
  if (mode === 'sanitario') entities.push(...sanitaryEntities(level));
  for (const r of analysis.rooms) {
    const lines = mode !== 'plano' ? [r.name || 'Ambiente'] : [r.name || 'Ambiente', m2(r.area), ...(r.rect ? [`${fmt(r.bbox.w)} x ${fmt(r.bbox.h)}`] : [])];
    lines.forEach((l, i) => entities.push(text('TEXTOS', r.cx, r.cy + (i - (lines.length - 1) / 2) * 16, l, { size: i ? 7 : 9, align: 'c', fit: Math.max(60, r.bbox.w - 20) })));
  }
  const b = analysis.bounds || { x: 0, y: 0, w: 100, h: 100 };
  const off = 75, tick = 7;
  if (mode === 'plano') entities.push(...chainDims(level, b, 40));
  entities.push(
    poly('COTAS', [[b.x, b.y - off], [b.x + b.w, b.y - off]]),
    poly('COTAS', [[b.x, b.y - off - tick], [b.x, b.y - off + tick]]),
    poly('COTAS', [[b.x + b.w, b.y - off - tick], [b.x + b.w, b.y - off + tick]]),
    text('COTAS', b.x + b.w / 2, b.y - off - 14, fmt(b.w), { size: 9, align: 'c' }),
    poly('COTAS', [[b.x - off, b.y], [b.x - off, b.y + b.h]]),
    poly('COTAS', [[b.x - off - tick, b.y], [b.x - off + tick, b.y]]),
    poly('COTAS', [[b.x - off - tick, b.y + b.h], [b.x - off + tick, b.y + b.h]]),
    text('COTAS', b.x - off - 14, b.y + b.h / 2, fmt(b.h), { size: 9, align: 'c', vertical: true }),
  );
  const useful = analysis.rooms.reduce((s, r) => s + r.area, 0);
  const bounds = { minX: b.x - 150, minY: b.y - 150, maxX: b.x + b.w + 40, maxY: b.y + b.h + 40 };
  const comp = mode === 'electrico' && house ? computeElectric(house) : null;
  const san = mode === 'sanitario' && house ? computeSanitary(house) : null;
  const lines = [
    `ORVEX - ${{ electrico: 'Plano electrico', sanitario: 'Plano sanitario' }[mode] ?? 'Casa'} - ${ascii(level.name)}`,
    ...(mode === 'electrico' ? ELECTRIC_LEGEND : []),
    ...(mode === 'sanitario' ? SANITARY_LEGEND : []),
    ...(san ? [`Canos aprox.: ${san.pipes.map((p) => `${ascii(p.label)} ${p.diameter} mm: ${p.m} m`).join(' - ')}`] : []),
    ...(comp ? [`Canalizacion aprox. ${comp.conduitM} m - ${comp.cable.map((c) => `cable ${c.section} mm2: ${c.m} m`).join(' - ')}`] : []),
    `Superficie util ${m2(useful)} - Cubierta total con muros ${m2(analysis.coveredM2)} - Altura ${fmt(level.height)}`,
    'Anteproyecto orientativo. Debe ser revisado y firmado por un profesional matriculado antes de usarse en obra.',
  ];
  return { entities, bounds, lines };
}
