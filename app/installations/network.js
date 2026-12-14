// Fábrica de instalaciones por redes de cañerías (gas, calefacción, desagüe pluvial…): una lista de puntos por nivel
// (`level[key].points`), un recorrido sugerido desde las fuentes (o hacia el desagüe) y su cómputo. Cada instalación
// solo declara sus tipos de punto, sus redes y sus verificaciones; el resto (modelo, recorrido, dibujo, exportación, cómputo)
// es común. Todo es un esquema orientativo: el proyecto real lo firma un profesional matriculado.
import { registerLevelExtension, nextId, isHoriz } from '../house/model.js';
import { ascii } from '../export/drawing.js';
import { r1 } from '../render/format.js';

const LIMIT_POINTS = 300;
const SNAP = 5;
const WALL_FACE_TOL = 60;
const WASTE = 1.1;
const snap = (v) => Math.round(v / SNAP) * SNAP;

/**
 * @typedef {object} NetworkConfig
 * @property {string} key  clave del nivel y de la capa ('gas')
 * @property {string} label
 * @property {string} prefix  prefijo de los ids de punto
 * @property {Record<string, {label: string, color: string, layer: string, dash?: string, width?: number}>} nets
 * @property {Record<string, {label: string, short: string, code: string, role: 'source'|'fixture'|'sink', nets: string[], size: [number, number], wall: boolean, single?: boolean, color?: string}>} types
 * @property {Record<string, string>} toolKeys  tecla → tipo
 * @property {Record<string, string>} hints
 * @property {(net: string, seg: any, feeds: boolean) => number} diameter  diámetro (mm) de un tramo
 * @property {(house: any, analyses: any[]) => {severity: string, text: string, source: string}[]} check
 * @property {string[]} legend  líneas de referencias para el plano
 * @property {string} title  título del plano exportado
 * @property {number} [verticalCm]  bajada/subida por pared que se suma a cada artefacto
 * @property {string} layerPrefix  prefijo de las capas del dibujo (GAS → GAS_PUNTOS)
 * @property {string} [summaryHelp]  texto de ayuda del panel
 */

/** @param {NetworkConfig} cfg */
export function defineNetwork(cfg) {
  const { key, types, nets } = cfg;
  const empty = () => ({ points: [] });

  // Normal (hacia el interior del ambiente) de la cara de muro sobre la que está un punto.
  function faceNormal(level, p) {
    for (const w of level.walls) {
      const half = w.thick / 2, horiz = isHoriz(w);
      const across = horiz ? p.y : p.x, center = horiz ? w.y1 : w.x1, along = horiz ? p.x : p.y;
      const [a, b] = horiz ? [w.x1, w.x2] : [w.y1, w.y2];
      if (Math.abs(Math.abs(across - center) - half) > 1 || along < a - half || along > b + half) continue;
      const dir = across < center ? -1 : 1;
      return horiz ? [0, dir] : [dir, 0];
    }
    return null;
  }

  function snapPosition(level, type, x, y) {
    const def = types[type];
    if (!def.wall) return { x: snap(x), y: snap(y) };
    let best = null;
    for (const w of level.walls) {
      const half = w.thick / 2, horiz = isHoriz(w);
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

  function addPoint(house, level, { type, x, y }) {
    const def = types[type];
    const s = level[key];
    if (!def || s.points.length >= LIMIT_POINTS) return null;
    if (def.single) s.points = s.points.filter((p) => p.type !== type);
    const point = { id: nextId(house, cfg.prefix), type, ...snapPosition(level, type, x, y) };
    s.points.push(point);
    return point;
  }
  const removePoint = (level, id) => { level[key].points = level[key].points.filter((p) => p.id !== id); };
  function movePoint(level, id, x, y) {
    const p = level[key].points.find((q) => q.id === id);
    if (!p) return false;
    Object.assign(p, snapPosition(level, p.type, x, y));
    return true;
  }

  registerLevelExtension({
    key,
    empty,
    sanitize(raw, { fresh, num }) {
      const out = empty();
      const singles = new Set();
      for (const p of (Array.isArray(raw?.points) ? raw.points : []).slice(0, LIMIT_POINTS)) {
        const def = types[p?.type];
        const x = num(p?.x, -6000, 6000), y = num(p?.y, -6000, 6000);
        if (!def || x == null || y == null) continue;
        if (def.single) { if (singles.has(p.type)) continue; singles.add(p.type); }
        out.points.push({ id: fresh(cfg.prefix, p?.id), type: p.type, x, y });
      }
      return out;
    },
  });

  /* ---------- Recorrido ---------- */
  const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  function routeNet(level, net) {
    const pts = level[key].points;
    const roots = pts.filter((p) => types[p.type].nets.includes(net) && (types[p.type].role === 'source' || types[p.type].role === 'sink'));
    const targets = pts.filter((p) => types[p.type].nets.includes(net) && types[p.type].role === 'fixture');
    if (!roots.length || !targets.length) return { net, segments: [], length: 0, rooted: roots.length > 0 };
    const nodes = roots.map((p) => ({ p, run: 0 }));
    const left = [...targets];
    const segments = [];
    let length = 0;
    while (left.length) {
      let best = null;
      for (const t of left) for (const n of nodes) { const d = dist(t, n.p); if (!best || d < best.d) best = { t, n, d }; }
      const { t, n, d } = best;
      const path = [[n.p.x, n.p.y]];
      if (t.x !== n.p.x && t.y !== n.p.y) path.push([t.x, n.p.y]);
      path.push([t.x, t.y]);
      const run = n.run + d;
      segments.push({ path, length: d, to: t, from: n.p, run });
      nodes.push({ p: t, run });
      length += d;
      left.splice(left.indexOf(t), 1);
    }
    return { net, segments, length, rooted: true };
  }
  const routeLevel = (level) => Object.keys(nets).map((net) => routeNet(level, net));

  /* ---------- Cómputo ---------- */
  function compute(house) {
    const counts = {};
    const pipes = {};
    let elbows = 0, tees = 0;
    const unrouted = new Set();
    for (const level of house.levels) {
      for (const p of level[key].points) counts[p.type] = (counts[p.type] ?? 0) + 1;
      for (const r of routeLevel(level)) {
        const fixtures = level[key].points.filter((p) => types[p.type].nets.includes(r.net) && types[p.type].role === 'fixture');
        if (fixtures.length && !r.rooted) unrouted.add(r.net);
        const feeding = new Set(r.segments.map((q) => q.from.id));
        for (const seg of r.segments) {
          const k = `${r.net}|${cfg.diameter(r.net, seg, feeding.has(seg.to.id))}`;
          pipes[k] = (pipes[k] ?? 0) + seg.length + (cfg.verticalCm ?? 0);
          elbows += seg.path.length - 1;
          if (types[seg.from.type].role === 'fixture') tees++;
        }
      }
    }
    return {
      counts, elbows, tees, unrouted: [...unrouted],
      pipes: Object.entries(pipes).map(([k, cm]) => {
        const [net, diameter] = k.split('|');
        return { net, label: nets[net].label, diameter: Number(diameter), m: Math.ceil((cm * WASTE) / 100) };
      }).sort((a, b) => a.net.localeCompare(b.net) || b.diameter - a.diameter),
    };
  }

  /* ---------- Dibujo ---------- */
  function box(level, p, px) {
    const def = types[p.type];
    let [w, h] = def.size;
    w = Math.max(w, px * 12); h = Math.max(h, px * 12);
    const n = faceNormal(level, p);
    const rotated = n && n[0] !== 0;
    const bw = rotated ? h : w, bh = rotated ? w : h;
    const ox = n ? p.x + (n[0] * bw) / 2 : p.x, oy = n ? p.y + (n[1] * bh) / 2 : p.y;
    return { x: ox - bw / 2, y: oy - bh / 2, w: bw, h: bh, cx: ox, cy: oy };
  }
  const glyph = (type, b, px) => {
    const def = types[type];
    const color = def.color ?? '#475569';
    const fs = Math.max(Math.min(b.w, b.h) * 0.5, px * 8);
    return `<rect x="${r1(b.x)}" y="${r1(b.y)}" width="${r1(b.w)}" height="${r1(b.h)}" rx="${r1(Math.min(b.w, b.h) * 0.15)}" fill="${color}" fill-opacity="0.18" stroke="${color}" stroke-width="${r1(px * 1.4)}"/>`
      + `<text x="${r1(b.cx)}" y="${r1(b.cy + fs * 0.35)}" font-size="${r1(fs)}" text-anchor="middle" fill="${color}" font-weight="700">${def.code}</text>`;
  };
  const iconSvg = (type) => `<svg viewBox="0 0 40 40" aria-hidden="true">${glyph(type, { x: 5, y: 8, w: 30, h: 24, cx: 20, cy: 20 }, 0.6)}</svg>`;
  function overlay({ level, px, sel = new Set(), ghost = null }) {
    const out = [];
    for (const r of routeLevel(level)) {
      const d = r.segments.map((s) => `M${s.path.map(([x, y]) => `${x} ${y}`).join('L')}`).join('');
      if (!d) continue;
      const n = nets[r.net];
      const dash = n.dash ? ` stroke-dasharray="${n.dash.split(' ').map((v) => r1(Number(v) * px)).join(' ')}"` : '';
      out.push(`<path d="${d}" fill="none" stroke="${n.color}" stroke-width="${r1(px * (n.width ?? 1.8))}"${dash} opacity="0.9" pointer-events="none"/>`);
    }
    for (const p of level[key].points) {
      const b = box(level, p, px);
      const hit = sel.has(p.id) ? `<rect x="${r1(b.x - 4)}" y="${r1(b.y - 4)}" width="${r1(b.w + 8)}" height="${r1(b.h + 8)}" fill="none" stroke="#7c3aed" stroke-width="${r1(px * 2)}" pointer-events="none"/>` : '';
      out.push(`<g data-e="${p.id}">${hit}<rect x="${r1(b.x)}" y="${r1(b.y)}" width="${r1(b.w)}" height="${r1(b.h)}" fill="transparent" stroke="transparent" stroke-width="${r1(px * 9)}"/>${glyph(p.type, b, px)}</g>`);
    }
    if (ghost) out.push(`<g opacity="0.55" pointer-events="none">${glyph(ghost.type, box(level, ghost, px), px)}</g>`);
    return out.join('');
  }

  /* ---------- Exportación (dibujo neutro) ---------- */
  function entities(level) {
    const out = [];
    for (const r of routeLevel(level)) for (const s of r.segments) out.push({ kind: 'poly', layer: nets[r.net].layer, pts: s.path, closed: false });
    for (const p of level[key].points) {
      const b = box(level, p, 1);
      out.push({ kind: 'poly', layer: `${cfg.layerPrefix}_PUNTOS`, pts: [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]], closed: true },
        { kind: 'text', layer: `${cfg.layerPrefix}_PUNTOS`, x: b.cx, y: b.cy + 3, text: ascii(types[p.type].code), size: 6, align: 'c', fit: Math.max(8, b.w - 2) });
    }
    return out;
  }

  return {
    key, label: cfg.label, title: cfg.title, types, nets, toolKeys: cfg.toolKeys, hints: cfg.hints,
    legend: cfg.legend.map(ascii), layerPrefix: cfg.layerPrefix, summaryHelp: cfg.summaryHelp ?? '',
    points: (level) => level[key].points, add: addPoint, move: movePoint, remove: removePoint,
    snap: (level, type, x, y) => snapPosition(level, type, x, y),
    overlay, icon: iconSvg, entities, compute, routeNet, routeLevel, check: cfg.check, faceNormal,
  };
}

/** Ambiente al que pertenece un punto (el del lado del interior si está sobre la cara de un muro). */
export function roomOfPoint(net, level, analysis, p) {
  const n = net.faceNormal(level, p);
  return n ? analysis.roomAt(p.x + n[0] * 20, p.y + n[1] * 20) : analysis.roomAt(p.x, p.y);
}
