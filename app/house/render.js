// Dibujo 2D de una planta de casa como SVG (para el editor). `px` = cm de plano por píxel de pantalla,
// así los textos, manijas y líneas guía mantienen su tamaño al acercar o alejar.
import { esc, r1, fmtM } from '../render/format.js';
import { INK, WALL, SOFT, PAPER, ACCENT } from '../render/theme.js';
import { wallRect } from './rooms.js';
import { openingGeometry, wallLength } from './model.js';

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

// Puerta (hoja y giro) o ventana sobre su muro. El hueco se pinta del color del piso.
function openingSvg(wall, o, px, selected) {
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

function roomLabel(room, px) {
  const fs = px * 13;
  const dims = room.rect ? `${fmtM(room.bbox.w)} × ${fmtM(room.bbox.h)}` : '';
  const lines = [room.name || 'Ambiente', m2(room.area), dims].filter(Boolean);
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
 * @param view       { x, y, w, h } en cm
 * @param px         cm por píxel
 * @param ui         { sel: {type,id}|null, draft: {x1,y1,x2,y2,thick}|null, ghostOpening: {...}|null, handles: bool }
 */
export function renderHouse({ level, below, analysis, view, px, ui = {} }) {
  const out = [`<rect x="${r1(view.x)}" y="${r1(view.y)}" width="${r1(view.w)}" height="${r1(view.h)}" fill="${PAPER}"/>`, gridSvg(view, px)];
  if (below) out.push(`<g fill="${GHOST}" opacity="0.55">${below.walls.map((w) => `<rect ${rectAttrs(wallRect(w))}/>`).join('')}</g>`);
  out.push(`<g fill="${FLOOR}">${analysis.footprint.map((r) => `<rect ${rectAttrs(r)}/>`).join('')}</g>`);

  const selWall = ui.sel?.type === 'wall' ? ui.sel.id : null;
  out.push(`<g fill="${WALL}">${level.walls.map((w) => `<rect data-w="${w.id}" ${rectAttrs(wallRect(w))}/>`).join('')}</g>`);
  if (selWall) {
    const w = level.walls.find((x) => x.id === selWall);
    if (w) out.push(`<rect ${rectAttrs(wallRect(w))} fill="none" stroke="${ACCENT}" stroke-width="${r1(px * 2)}" pointer-events="none"/>`);
  }
  const wallsById = new Map(level.walls.map((w) => [w.id, w]));
  for (const o of level.openings) {
    const w = wallsById.get(o.wall);
    if (w) out.push(openingSvg(w, o, px, ui.sel?.type === 'opening' && ui.sel.id === o.id));
  }
  if (ui.ghostOpening) {
    const { wall, opening } = ui.ghostOpening;
    out.push(`<g opacity="0.55" pointer-events="none">${openingSvg(wall, opening, px, false)}</g>`);
  }
  out.push(...analysis.rooms.map((r) => roomLabel(r, px)));
  for (const l of level.labels) {
    const sel = ui.sel?.type === 'label' && ui.sel.id === l.id;
    if (sel) out.push(`<circle cx="${l.x}" cy="${l.y}" r="${r1(px * 6)}" fill="none" stroke="${ACCENT}" stroke-width="${r1(px * 2)}" pointer-events="none"/>`);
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
  if (ui.cursor) out.push(`<circle cx="${ui.cursor.x}" cy="${ui.cursor.y}" r="${r1(px * 4)}" fill="none" stroke="${ACCENT}" stroke-width="${r1(px * 1.5)}" pointer-events="none"/>`);
  return out.join('');
}
