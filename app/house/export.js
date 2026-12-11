// Planta de un nivel como dibujo técnico neutro (el mismo formato que usan export/dxf.js y export/pdf.js).
import { ascii } from '../export/drawing.js';
import { wallRect } from './rooms.js';
import { openingGeometry } from './model.js';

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

export function buildHouseDrawing({ level, analysis }) {
  const entities = [];
  for (const w of level.walls) entities.push(poly('PAREDES', rectPts(wallRect(w)), true, { fill: true, fillColor: WALL_FILL }));
  const byId = new Map(level.walls.map((w) => [w.id, w]));
  for (const o of level.openings) {
    const w = byId.get(o.wall);
    if (w) entities.push(...openingEntities(w, o));
  }
  for (const r of analysis.rooms) {
    const lines = [r.name || 'Ambiente', m2(r.area), ...(r.rect ? [`${fmt(r.bbox.w)} x ${fmt(r.bbox.h)}`] : [])];
    lines.forEach((l, i) => entities.push(text('TEXTOS', r.cx, r.cy + (i - (lines.length - 1) / 2) * 16, l, { size: i ? 7 : 9, align: 'c', fit: Math.max(60, r.bbox.w - 20) })));
  }
  const b = analysis.bounds || { x: 0, y: 0, w: 100, h: 100 };
  const off = 60, tick = 7;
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
  const bounds = { minX: b.x - 130, minY: b.y - 130, maxX: b.x + b.w + 40, maxY: b.y + b.h + 40 };
  const lines = [
    `ORVEX - Casa - ${ascii(level.name)}`,
    `Superficie util ${m2(useful)} - Cubierta total con muros ${m2(analysis.coveredM2)} - Altura ${fmt(level.height)}`,
    'Anteproyecto orientativo. Debe ser revisado y firmado por un profesional matriculado antes de usarse en obra.',
  ];
  return { entities, bounds, lines };
}
