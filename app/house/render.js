// Dibujo 2D de una planta de casa como SVG (para el editor). `px` = cm de plano por píxel de pantalla,
// así los textos, manijas y líneas guía mantienen su tamaño al acercar o alejar.
import { esc, r1, fmtM } from '../render/format.js';
import { lotSvg } from '../site/render.js';
import { INK, WALL, SOFT, PAPER, ACCENT } from '../render/theme.js';
import { wallRect } from './rooms.js';
import { openingGeometry, wallLength, isFree, wallOf } from './model.js';
import { elementDefs, listOf } from './elements.js';

const FLOOR = '#f6f1e7';
const GHOST = '#d6d3d1';

const rectAttrs = (r) => `x="${r1(r.x)}" y="${r1(r.y)}" width="${r1(r.w)}" height="${r1(r.h)}"`;
const m2 = (v) => `${v.toFixed(1).replace('.', ',')} m²`;

function gridSvg(view, px) {
  const step = px * 20 > 100 ? 100 : 50; // una línea cada 0,5 o 1 m según el zoom
  const x0 = Math.floor(view.x / step) * step, y0 = Math.floor(view.y / step) * step;
  const lines = [];
  for (let x = x0; x <= view.x + view.w; x += step) lines.push(`M${x} ${r1(view.y)}V${r1(view.y + view.h)}`);
  for (let y = y0; y <= view.y + view.h; y += step) lines.push(`M${r1(view.x)} ${y}H${r1(view.x + view.w)}`);
  return `<path d="${lines.join('')}" stroke="rgba(120,113,108,0.18)" stroke-width="${r1(px)}" fill="none"/>`;
}

// Líneas de corte (rojo, a trazos) con la letra de cada extremo y la flecha hacia donde se mira.
export function cutLinesSvg(cuts, b, px) {
  return cuts.map((c) => {
    const ew = c.axis === 'EW';
    const a = ew ? [b.x - 90, c.at] : [c.at, b.y - 90], e = ew ? [b.x + b.w + 90, c.at] : [c.at, b.y + b.h + 90];
    const dir = ew ? [0, -1] : [-1, 0];
    const arrow = (p) => `<path d="M${p[0]} ${p[1]}L${p[0] + dir[0] * 45} ${p[1] + dir[1] * 45}" stroke="#dc2626" stroke-width="${r1(px * 2.5)}"/><text x="${p[0] + dir[0] * 70}" y="${p[1] + dir[1] * 70 + px * 5}" text-anchor="middle" font-size="${r1(px * 15)}" font-weight="700" fill="#dc2626">${c.label}</text>`;
    return `<g pointer-events="none"><path d="M${a[0]} ${a[1]}L${e[0]} ${e[1]}" stroke="#dc2626" stroke-width="${r1(px * 1.5)}" stroke-dasharray="${r1(px * 14)} ${r1(px * 4)} ${r1(px * 3)} ${r1(px * 4)}"/>${arrow(a)}${arrow(e)}</g>`;
  }).join('');
}

// Puerta (hoja y giro) o ventana sobre su muro. El hueco se pinta del color del piso.
// En un muro libre se dibuja igual que en uno horizontal, pero girado sobre la cuerda de la abertura.
function openingSvg(wall, o, px, selected) {
  if (isFree(wall)) {
    const g = openingGeometry(wall, o);
    const deg = (Math.atan2(g.b[1] - g.a[1], g.b[0] - g.a[0]) * 180) / Math.PI;
    const width = Math.hypot(g.b[0] - g.a[0], g.b[1] - g.a[1]);
    const local = { x1: 0, y1: 0, x2: width, y2: 0, thick: wall.thick };
    return `<g transform="translate(${r1(g.a[0])} ${r1(g.a[1])}) rotate(${r1(deg)})">${openingSvg(local, { ...o, pos: 0, width, side: -o.side }, px, selected)}</g>`;
  }
  const { a, b, n } = openingGeometry(wall, o);
  const t = wall.thick;
  const horiz = wall.y1 === wall.y2;
  const gap = horiz
    ? { x: a[0], y: a[1] - t / 2 - 0.5, w: o.width, h: t + 1 }
    : { x: a[0] - t / 2 - 0.5, y: a[1], w: t + 1, h: o.width };
  const hl = selected ? `<rect ${rectAttrs({ x: gap.x - 3, y: gap.y - 3, w: gap.w + 6, h: gap.h + 6 })} fill="none" stroke="${ACCENT}" stroke-width="${r1(px * 2)}"/>` : '';
  if (o.type === 'window') {
    const lines = horiz
      ? [[a[0], a[1] - t / 2, b[0], b[1] - t / 2], [a[0], a[1] + t / 2, b[0], b[1] + t / 2], [a[0], a[1], b[0], b[1]]]
      : [[a[0] - t / 2, a[1], b[0] - t / 2, b[1]], [a[0] + t / 2, a[1], b[0] + t / 2, b[1]], [a[0], a[1], b[0], b[1]]];
    return `<g data-o="${o.id}"><rect ${rectAttrs(gap)} fill="#e0f2fe"/>${lines.map(([x1, y1, x2, y2], i) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${i === 2 ? '#0369a1' : INK}" stroke-width="${r1(px * (i === 2 ? 1.6 : 1.2))}"/>`).join('')}${hl}</g>`;
  }
  const hinge = o.flip ? b : a, closed = o.flip ? a : b;
  const open = [hinge[0] + n[0] * o.width, hinge[1] + n[1] * o.width];
  const cross = (closed[0] - hinge[0]) * (open[1] - hinge[1]) - (closed[1] - hinge[1]) * (open[0] - hinge[0]);
  return `<g data-o="${o.id}"><rect ${rectAttrs(gap)} fill="${FLOOR}"/>`
    + `<line x1="${hinge[0]}" y1="${hinge[1]}" x2="${r1(open[0])}" y2="${r1(open[1])}" stroke="${INK}" stroke-width="${r1(px * 2)}" stroke-linecap="round"/>`
    + `<path d="M${closed[0]} ${closed[1]}A${o.width} ${o.width} 0 0 ${cross > 0 ? 1 : 0} ${r1(open[0])} ${r1(open[1])}" fill="none" stroke="${SOFT}" stroke-width="${r1(px)}" stroke-dasharray="${r1(px * 4)} ${r1(px * 3)}"/>${hl}</g>`;
}

const ELEMENT_GHOST = (g, px) => (g.type ? (elementDefs().find((d) => d.type === g.type)?.svg(g.item, { px, selected: false }) ?? '') : '');

// Escalón de la escalera: una línea cada ~28 cm, perpendicular a la subida, y una flecha con "sube".
export const STAIR_TREAD = 28;
function stairSvg(st, px, selected) {
  const vertical = st.dir === 'N' || st.dir === 'S';
  const len = vertical ? st.h : st.w;
  const n = Math.max(2, Math.round(len / STAIR_TREAD));
  const lines = [];
  for (let i = 1; i < n; i++) {
    const t = (len * i) / n;
    lines.push(vertical ? `M${st.x} ${r1(st.y + t)}h${st.w}` : `M${r1(st.x + t)} ${st.y}v${st.h}`);
  }
  const cx = st.x + st.w / 2, cy = st.y + st.h / 2;
  const half = (len / 2) * 0.7;
  const [dx, dy] = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }[st.dir];
  const tip = [cx + dx * half, cy + dy * half], tail = [cx - dx * half, cy - dy * half];
  const head = px * 8;
  const wing = (s2) => [tip[0] - dx * head - dy * head * s2 * 0.6, tip[1] - dy * head + dx * head * s2 * 0.6];
  const sel = selected ? `<rect ${rectAttrs({ x: st.x - 3, y: st.y - 3, w: st.w + 6, h: st.h + 6 })} fill="none" stroke="${ACCENT}" stroke-width="${r1(px * 2)}" pointer-events="none"/>` : '';
  return `<g data-s="${st.id}"><rect ${rectAttrs(st)} fill="#faf7f0" stroke="${INK}" stroke-width="${r1(px * 1.4)}"/>`
    + `<path d="${lines.join('')}" stroke="${SOFT}" stroke-width="${r1(px)}" fill="none"/>`
    + `<path d="M${r1(tail[0])} ${r1(tail[1])}L${r1(tip[0])} ${r1(tip[1])}M${r1(wing(1)[0])} ${r1(wing(1)[1])}L${r1(tip[0])} ${r1(tip[1])}L${r1(wing(-1)[0])} ${r1(wing(-1)[1])}" stroke="${INK}" stroke-width="${r1(px * 1.4)}" fill="none"/>`
    + `<text x="${r1(tail[0])}" y="${r1(tail[1] + px * 12)}" text-anchor="middle" font-size="${r1(px * 10)}" fill="${SOFT}" pointer-events="none">sube</text>${sel}</g>`;
}

// Los textos de un ambiente se achican o se descartan si no entran: un cuarto chico no se llena de letras.
function roomLabel(room, px) {
  const fs = px * 13;
  const dims = room.rect ? `${fmtM(room.bbox.w)} × ${fmtM(room.bbox.h)}` : '';
  const all = [room.name || 'Ambiente', m2(room.area), dims].filter(Boolean);
  const fits = (list) => Math.max(...list.map((t) => t.length)) * fs * 0.55 <= room.bbox.w - px * 6;
  const lines = [all, all.slice(0, 2), all.slice(1, 2)].find(fits) ?? all.slice(1, 2);
  const y0 = room.cy - ((lines.length - 1) * fs * 1.2) / 2;
  return `<g text-anchor="middle" pointer-events="none">${lines.map((t, i) => `<text x="${r1(room.cx)}" y="${r1(y0 + i * fs * 1.2 + fs * 0.35)}" font-size="${r1(i ? fs * 0.85 : fs)}" fill="${i === 0 ? INK : SOFT}"${i === 0 ? ' font-weight="600"' : ''} paint-order="stroke" stroke="${FLOOR}" stroke-width="${r1(px * 3)}">${esc(t)}</text>`).join('')}</g>`;
}

// Cota de un muro seleccionado: su largo, paralela al muro y separada.
function wallDim(w, px) {
  const len = wallLength(w);
  const horiz = w.y1 === w.y2;
  const off = w.thick / 2 + px * 14;
  const fs = px * 12;
  return horiz
    ? `<g pointer-events="none"><line x1="${w.x1}" y1="${w.y1 - off}" x2="${w.x2}" y2="${w.y1 - off}" stroke="${ACCENT}" stroke-width="${r1(px)}"/><text x="${(w.x1 + w.x2) / 2}" y="${r1(w.y1 - off - px * 4)}" text-anchor="middle" font-size="${r1(fs)}" fill="${ACCENT}">${fmtM(len)}</text></g>`
    : `<g pointer-events="none"><line x1="${w.x1 - off}" y1="${w.y1}" x2="${w.x1 - off}" y2="${w.y2}" stroke="${ACCENT}" stroke-width="${r1(px)}"/><text transform="rotate(-90 ${r1(w.x1 - off - px * 4)} ${(w.y1 + w.y2) / 2})" x="${r1(w.x1 - off - px * 4)}" y="${(w.y1 + w.y2) / 2}" text-anchor="middle" font-size="${r1(fs)}" fill="${ACCENT}">${fmtM(len)}</text></g>`;
}

/**
 * @param level      nivel a dibujar
 * @param below      nivel de abajo (se dibuja tenue) o null
 * @param analysis   resultado de analyzeLevel(level)
 * @param view       `{ x, y, w, h } en cm`
 * @param px         cm por píxel
 * @param ui         `{ sel: {type,id}|null, draft: {x1,y1,x2,y2,thick}|null, ghostOpening: {...}|null, handles: bool }`
 */
export function renderHouse({ level, below, analysis, view, px, ui = /** @type {Record<string, any>} */ ({}), lot = null, lotDist = null, floors = [], underlay = '' }) {
  const out = [`<rect x="${r1(view.x)}" y="${r1(view.y)}" width="${r1(view.w)}" height="${r1(view.h)}" fill="${PAPER}"/>`, underlay, gridSvg(view, px), lotSvg(lot, px, lotDist)];
  if (below) out.push(`<g fill="${GHOST}" opacity="0.55">${below.walls.map((w) => `<rect ${rectAttrs(wallRect(w))}/>`).join('')}</g>`);
  out.push(`<g fill="${FLOOR}">${analysis.footprint.map((r) => `<rect ${rectAttrs(r)}/>`).join('')}</g>`);
  for (const f of floors) out.push(`<g fill="${f.color}" opacity="0.75" pointer-events="none">${f.room.rects.map((r) => `<rect ${rectAttrs(r)}/>`).join('')}</g>`);

  const sel = ui.sel ?? [];
  const picked = (type, id) => sel.some((s) => s.type === type && s.id === id);
  const selWall = sel.length === 1 && sel[0].type === 'wall' ? sel[0].id : null; // los extremos y la cota solo con un muro elegido
  const selWalls = sel.filter((s) => s.type === 'wall').map((s) => s.id);
  out.push(`<g fill="${WALL}">${level.walls.map((w) => `<rect data-w="${w.id}" ${rectAttrs(wallRect(w))}/>`).join('')}</g>`);
  for (const id of selWalls) {
    const w = level.walls.find((x) => x.id === id);
    if (w) out.push(`<rect ${rectAttrs(wallRect(w))} fill="none" stroke="${ACCENT}" stroke-width="${r1(px * 2)}" pointer-events="none"/>`);
  }
  const wallsById = new Map(level.walls.map((w) => [w.id, w]));
  const openingsOn = (free) => {
    for (const o of level.openings) {
      const w = wallOf(level, o.wall);
      if (w && isFree(w) === free) out.push(openingSvg(w, o, px, picked('opening', o.id)));
    }
    if (ui.ghostOpening && isFree(ui.ghostOpening.wall) === free) {
      const { wall, opening } = ui.ghostOpening;
      out.push(`<g opacity="0.55" pointer-events="none">${openingSvg(wall, opening, px, false)}</g>`);
    }
  };
  openingsOn(false);
  for (const st of level.stairs) out.push(stairSvg(st, px, picked('stair', st.id)));
  for (const def of elementDefs()) {
    if (def.layer && !ui.layers?.[def.layer]) continue; // los de una capa (vigas…) solo se ven con esa capa
    const own = (def.layer ?? 'arq') === (ui.activeLayer ?? 'arq');
    const svgs = listOf(level, def).map((o) => def.svg(o, { px, selected: picked(def.type, o.id) })).join('');
    out.push(own ? svgs : `<g pointer-events="none"${def.layer ? ' opacity="0.5"' : ''}>${svgs}</g>`);
  }
  openingsOn(true); // las de muros libres van encima de esos muros (que se dibujan como elementos)
  out.push(...analysis.rooms.map((r) => roomLabel(r, px))); // los nombres, encima de los muebles (no atrapan clics)
  if (ui.ghostElement) out.push(`<g opacity="0.55" pointer-events="none">${ELEMENT_GHOST(ui.ghostElement, px)}</g>`);
  for (const l of level.labels) {
    if (picked('label', l.id)) out.push(`<circle cx="${l.x}" cy="${l.y}" r="${r1(px * 6)}" fill="none" stroke="${ACCENT}" stroke-width="${r1(px * 2)}" pointer-events="none"/>`);
    out.push(`<circle data-t="${l.id}" cx="${l.x}" cy="${l.y}" r="${r1(px * 4)}" fill="${ACCENT}" opacity="0.35"/>`);
  }
  if (selWall) {
    const w = wallsById.get(selWall);
    if (w) {
      out.push(wallDim(w, px));
      for (const [i, [x, y]] of [[w.x1, w.y1], [w.x2, w.y2]].entries()) {
        out.push(`<circle data-h="${i}" cx="${x}" cy="${y}" r="${r1(px * 6)}" fill="#fff" stroke="${ACCENT}" stroke-width="${r1(px * 2)}"/>`);
      }
    }
  }
  if (ui.draft) {
    const d = ui.draft;
    const t = d.thick;
    const r = d.x1 === d.x2 ? { x: d.x1 - t / 2, y: Math.min(d.y1, d.y2) - t / 2, w: t, h: Math.abs(d.y2 - d.y1) + t } : { x: Math.min(d.x1, d.x2) - t / 2, y: d.y1 - t / 2, w: Math.abs(d.x2 - d.x1) + t, h: t };
    const len = Math.abs(d.x2 - d.x1) + Math.abs(d.y2 - d.y1);
    out.push(`<rect ${rectAttrs(r)} fill="${ACCENT}" opacity="0.45" pointer-events="none"/>`
      + `<text x="${r1((d.x1 + d.x2) / 2)}" y="${r1((d.y1 + d.y2) / 2 - t / 2 - px * 8)}" text-anchor="middle" font-size="${r1(px * 13)}" fill="${ACCENT}" font-weight="700" paint-order="stroke" stroke="${PAPER}" stroke-width="${r1(px * 3)}" pointer-events="none">${fmtM(len)}</text>`);
  }
  if (ui.overlay) out.push(ui.overlay);
  if (ui.selBox) out.push(`<rect ${rectAttrs(ui.selBox)} fill="none" stroke="${ACCENT}" stroke-width="${r1(px)}" stroke-dasharray="${r1(px * 5)} ${r1(px * 3)}" pointer-events="none"/>`);
  if (ui.marquee) {
    const m = ui.marquee, color = m.crossing ? '#16a34a' : ACCENT; // verde y a trazos: elige lo que toca; violeta: lo que queda adentro
    out.push(`<rect ${rectAttrs(m)} fill="${color}" fill-opacity="0.12" stroke="${color}" stroke-width="${r1(px * 1.5)}"${m.crossing ? ` stroke-dasharray="${r1(px * 6)} ${r1(px * 4)}"` : ''} pointer-events="none"/>`);
  }
  if (ui.ghostStair) out.push(`<g opacity="0.5" pointer-events="none">${stairSvg(ui.ghostStair, px, false)}</g>`);
  if (ui.cursor) out.push(`<circle cx="${ui.cursor.x}" cy="${ui.cursor.y}" r="${r1(px * 4)}" fill="none" stroke="${ACCENT}" stroke-width="${r1(px * 1.5)}" pointer-events="none"/>`);
  return out.join('');
}
