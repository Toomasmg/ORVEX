// Planta de un nivel como dibujo técnico neutro (el mismo formato que usan export/dxf.js y export/pdf.js).
import { fmtM } from '../units.js';
import { ascii } from '../export/drawing.js';
import { furnitureRect } from '../furniture/model.js';
import { FURNITURE } from '../furniture/catalog.js';
import { dimGeometry } from '../dims/model.js';
import { cutMarks } from '../documents/elevations.js';
import { effectiveCuts } from '../documents/project.js';
import { wallRect } from './rooms.js';
import { outline, radiusOf } from '../freewalls/geometry.js';
import { openingGeometry, wallOf } from './model.js';
import { buildLayout } from './layout.js';
import { electricEntities, ELECTRIC_LEGEND } from '../installations/electric/export.js';
import { computeElectric } from '../installations/electric/compute.js';
import { LAYERS } from '../installations/registry.js';
import { sanitaryEntities, SANITARY_LEGEND } from '../installations/sanitary/export.js';
import { computeSanitary } from '../installations/sanitary/compute.js';

const WALL_FILL = [0.16, 0.16, 0.19];
const fmt = fmtM;
const m2 = (v) => `${v.toFixed(1).replace('.', ',')} m2`;
const poly = (layer, pts, closed = false, extra = {}) => ({ kind: 'poly', layer, pts, closed, ...extra });
const text = (layer, x, y, str, extra = {}) => ({ kind: 'text', layer, x, y, text: ascii(str), ...extra });
const rectPts = ({ x, y, w, h }) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

function openingEntities(wall, o) {
  const { a, b, n } = openingGeometry(wall, o);
  const t = wall.thick;
  const c = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const off = [(-(b[1] - a[1]) / c) * (t / 2), ((b[0] - a[0]) / c) * (t / 2)]; // perpendicular a la abertura (sirve también en muros libres)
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

// Mueble: su contorno y el nombre adentro si entra.
function furnitureEntities(f) {
  const r = furnitureRect(f), def = FURNITURE[f.type];
  /** @type {Record<string, any>[]} */
  const out = [poly("MUEBLES", rectPts(r), true)];
  if (def.short && def.short.length * 5 < Math.max(r.w, r.h)) out.push(text('MUEBLES', r.x + r.w / 2, r.y + r.h / 2, def.short, { size: 6, align: 'c' }));
  return out;
}

// Cota manual: línea paralela al segmento medido, con líneas de referencia, marcas en los extremos y el texto.
function dimEntities(d) {
  const g = dimGeometry(d);
  const tick = (p) => poly('COTAS', [[p[0] - g.u[0] * 5 - g.n[0] * 5, p[1] - g.u[1] * 5 - g.n[1] * 5], [p[0] + g.u[0] * 5 + g.n[0] * 5, p[1] + g.u[1] * 5 + g.n[1] * 5]]);
  const sgn = Math.sign(d.off) || 1;
  const rad = (g.angle * Math.PI) / 180;
  return [
    poly('COTAS', [[d.x1, d.y1], [g.a[0] + g.n[0] * sgn * 4, g.a[1] + g.n[1] * sgn * 4]]), poly('COTAS', [[d.x2, d.y2], [g.b[0] + g.n[0] * sgn * 4, g.b[1] + g.n[1] * sgn * 4]]),
    poly('COTAS', [g.a, g.b]), tick(g.a), tick(g.b),
    text('COTAS', g.mid[0] + Math.sin(rad) * 7, g.mid[1] - Math.cos(rad) * 7, g.label, { size: 6, align: 'c', angle: g.angle }), // 7 cm por encima de la línea, según como se lee
  ];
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

// Plano de replanteo: ejes con burbujas, cotas acumuladas desde el primer eje y cuadro de aberturas.
function layoutEntities(level, b) {
  const lay = buildLayout(level);
  const out = [];
  const R = 12, top = b.y - 135, left = b.x - 135, bottom = b.y + b.h + 40, right = b.x + b.w + 40;
  const bubble = (cx, cy, label) => {
    const pts = Array.from({ length: 24 }, (_, i) => [cx + R * Math.cos((i / 24) * 2 * Math.PI), cy + R * Math.sin((i / 24) * 2 * Math.PI)]);
    out.push(poly('REPLANTEO', pts, true), text('TEXTOS', cx, cy, label, { size: 8, align: 'c' }));
  };
  const x0 = lay.xs[0]?.pos ?? 0, y0 = lay.ys[0]?.pos ?? 0;
  for (const ax of lay.xs) {
    out.push(poly('REPLANTEO', [[ax.pos, top + R], [ax.pos, bottom]]));
    bubble(ax.pos, top, ax.label);
    out.push(poly('COTAS', [[ax.pos, b.y - 100 - 5], [ax.pos, b.y - 100 + 5]]), text('COTAS', ax.pos, b.y - 100 + 14, fmt(ax.pos - x0), { size: 6, align: 'c' }));
  }
  for (const ay of lay.ys) {
    out.push(poly('REPLANTEO', [[left + R, ay.pos], [right, ay.pos]]));
    bubble(left, ay.pos, ay.label);
    out.push(poly('COTAS', [[b.x - 100 - 5, ay.pos], [b.x - 100 + 5, ay.pos]]), text('COTAS', b.x - 100 + 20, ay.pos, fmt(ay.pos - y0), { size: 6, align: 'l', vertical: true }));
  }
  if (lay.xs.length > 1) out.push(poly('COTAS', [[lay.xs[0].pos, b.y - 100], [lay.xs.at(-1).pos, b.y - 100]]));
  if (lay.ys.length > 1) out.push(poly('COTAS', [[b.x - 100, lay.ys[0].pos], [b.x - 100, lay.ys.at(-1).pos]]));
  for (const o of lay.openings) {
    const w = wallOf(level, o.wall);
    const side = o.horiz ? [0, -(w.thick / 2 + 10)] : [-(w.thick / 2 + 10), 0];
    out.push(text('TEXTOS', o.mid[0] + side[0], o.mid[1] + side[1], o.tag, { size: 6, align: 'c' }));
  }
  // Cuadro de aberturas debajo de la planta
  const rows = lay.openings.map((o) => `${o.tag}  ${o.type === 'door' ? 'Puerta' : 'Ventana'} ${fmt(o.width)} x ${fmt(o.h)}${o.sill ? ` (antepecho ${fmt(o.sill)})` : ''}  ${o.free ? `sobre el muro ${o.free}, a ${fmt(o.fromStart)} de su inicio` : `sobre eje ${o.axis}, a ${fmt(o.fromRef ?? 0)} del eje ${o.ref ?? '-'}`}`);
  if (rows.length) {
    out.push(text('TEXTOS', b.x, bottom + 40, 'Cuadro de aberturas (medidas del vano, el hueco libre del muro)', { size: 8 }));
    rows.forEach((r, i) => out.push(text('TEXTOS', b.x, bottom + 60 + i * 16, r, { size: 7 })));
  }
  // Muros en diagonal y curvos: no siguen ejes, así que se replantean por las coordenadas de sus puntas (desde los ejes A y 1)
  const free = level.freewalls ?? [];
  let h = rows.length ? 60 + rows.length * 16 : 0;
  if (free.length) {
    const at = (x, y) => `(${fmt(x - x0)} ; ${fmt(y - y0)})`;
    out.push(text('TEXTOS', b.x, bottom + h + 30, `Muros libres: puntas medidas desde el eje ${lay.xs[0]?.label ?? 'A'} (x) y el eje ${lay.ys[0]?.label ?? '1'} (y)`, { size: 8 }));
    free.forEach((w, i) => {
      const tag = `M${i + 1}`;
      for (const [x, y] of [[w.x1, w.y1], [w.x2, w.y2]]) out.push(poly('REPLANTEO', [[x - 8, y - 8], [x + 8, y + 8]]), poly('REPLANTEO', [[x - 8, y + 8], [x + 8, y - 8]]));
      out.push(text('TEXTOS', (w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2 - w.thick, tag, { size: 7, align: 'c' }));
      const curve = Math.abs(w.sag) >= 1 ? ` - curvo: flecha ${fmt(Math.abs(w.sag))}, radio ${fmt(Math.round(radiusOf(w)))}` : ' - recto';
      out.push(text('TEXTOS', b.x, bottom + h + 50 + i * 16, `${tag}  de ${at(w.x1, w.y1)} a ${at(w.x2, w.y2)}, espesor ${fmt(w.thick)}${curve}`, { size: 7 }));
    });
    h += 50 + free.length * 16;
  }
  return { entities: out, tableHeight: h };
}

/** @param mode 'plano' (arquitectura completa) | 'replanteo' (ejes y medidas para marcar la obra) | 'electrico' | 'sanitario' | 'gas' | 'pluvial' | 'heating' | 'structure' (muros + esa capa, sin superficies) */
export function buildHouseDrawing({ level, analysis, mode = 'plano', house = null }) {
  const entities = [];
  for (const w of level.walls) entities.push(poly('PAREDES', rectPts(wallRect(w)), true, { fill: true, fillColor: WALL_FILL }));
  for (const w of level.freewalls ?? []) entities.push(poly('PAREDES', outline(w), true, { fill: true, fillColor: WALL_FILL }));
  for (const o of level.openings) {
    const w = wallOf(level, o.wall);
    if (w) entities.push(...openingEntities(w, o));
  }
  for (const st of level.stairs) entities.push(...stairEntities(st));
  if (mode === 'plano') for (const f of level.furniture ?? []) entities.push(...furnitureEntities(f));
  if (mode === 'plano' || mode === 'replanteo') for (const d of level.dims ?? []) entities.push(...dimEntities(d));
  if (mode === 'electrico') entities.push(...electricEntities(level));
  if (mode === 'sanitario') entities.push(...sanitaryEntities(level));
  const net = LAYERS[mode] ?? null; // gas, pluvial, calefacción, estructura
  if (net) entities.push(...net.entities(level));
  for (const r of analysis.rooms) {
    const lines = mode === 'electrico' || mode === 'sanitario' || mode === 'replanteo' || net ? [r.name || 'Ambiente'] : [r.name || 'Ambiente', m2(r.area), ...(r.rect ? [`${fmt(r.bbox.w)} x ${fmt(r.bbox.h)}`] : [])];
    lines.forEach((l, i) => entities.push(text('TEXTOS', r.cx, r.cy + (i - (lines.length - 1) / 2) * 16, l, { size: i ? 7 : 9, align: 'c', fit: Math.max(60, r.bbox.w - 20) })));
  }
  const b = analysis.bounds || { x: 0, y: 0, w: 100, h: 100 };
  const off = 75, tick = 7;
  const rep = mode === 'replanteo' ? layoutEntities(level, b) : null;
  if (rep) entities.push(...rep.entities);
  if (mode === 'plano') entities.push(...chainDims(level, b, 40));
  const hasCuts = mode === 'plano' && !!house && house.levels[0] === level && effectiveCuts(house).length > 0;
  if (hasCuts) entities.push(...cutMarks(effectiveCuts(house), b)); // dónde pasan los cortes
  if (mode !== 'replanteo') entities.push(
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
  const bounds = mode === 'replanteo'
    ? { minX: b.x - 170, minY: b.y - 170, maxX: Math.max(b.x + b.w + 60, b.x + 560), maxY: b.y + b.h + 60 + rep.tableHeight }
    : { minX: b.x - 150, minY: b.y - 150, maxX: b.x + b.w + (hasCuts ? 150 : 40), maxY: b.y + b.h + (hasCuts ? 150 : 40) }; // con cortes, lugar para sus marcas
  const comp = mode === 'electrico' && house ? computeElectric(house) : null;
  const san = mode === 'sanitario' && house ? computeSanitary(house) : null;
  const netComp = net && house ? net.compute(house) : null;
  const lines = [
    `ORVEX - ${net ? net.title : ({ electrico: 'Plano electrico', sanitario: 'Plano sanitario', replanteo: 'Plano de replanteo' }[mode] ?? 'Casa')} - ${ascii(level.name)}`,
    ...(net ? net.legend : []),
    ...(netComp?.pipes.length ? [`Canos aprox.: ${netComp.pipes.map((p) => `${ascii(p.label)} ${p.diameter} mm: ${p.m} m`).join(' - ')}`] : []),
    ...(mode === 'electrico' ? ELECTRIC_LEGEND : []),
    ...(mode === 'sanitario' ? SANITARY_LEGEND : []),
    ...(san ? [`Canos aprox.: ${san.pipes.map((p) => `${ascii(p.label)} ${p.diameter} mm: ${p.m} m`).join(' - ')}`] : []),
    ...(comp ? [`Canalizacion aprox. ${comp.conduitM} m - ${comp.cable.map((c) => `cable ${c.section} mm2: ${c.m} m`).join(' - ')}`] : []),
    `Superficie util ${m2(useful)} - Cubierta total con muros ${m2(analysis.coveredM2)} - Altura ${fmt(level.height)}`,
    'Anteproyecto orientativo. Debe ser revisado y firmado por un profesional matriculado antes de usarse en obra.',
  ];
  return { entities, bounds, lines };
}
