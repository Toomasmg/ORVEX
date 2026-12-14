// Dibujo de la capa sanitaria sobre el plano: cañerías de cada red y artefactos (a tamaño aproximado).
import { r1 } from '../../render/format.js';
import { KEY, NETS, POINT_TYPES, wallFaceNormal } from './model.js';
import { routeLevel } from './route.js';

const INK = '#1e3a8a';
const HIT = 9; // radio (px) de la zona donde se agarra un punto
const DASH = { fria: '', caliente: '', cloaca: '10 4 2 4' }; // la cloaca va a trazo y punto

// Caja del artefacto en el plano: se corre hacia el interior del ambiente si el punto está sobre la cara de un muro.
export function fixtureBox(level, p, px) {
  const def = POINT_TYPES[p.type];
  let [w, h] = def.size;
  w = Math.max(w, px * 12); h = Math.max(h, px * 12);
  const n = wallFaceNormal(level, p);
  // si el muro es vertical el artefacto gira para que su fondo quede contra el muro
  const rotated = n && n[0] !== 0;
  const bw = rotated ? h : w, bh = rotated ? w : h;
  const ox = n ? p.x + n[0] * bw / 2 : p.x, oy = n ? p.y + n[1] * bh / 2 : p.y;
  return { x: ox - bw / 2, y: oy - bh / 2, w: bw, h: bh, cx: ox, cy: oy };
}

function glyph(type, b, px) {
  const sw = r1(px * 1.3);
  const base = `fill="#eff6ff" stroke="${INK}" stroke-width="${sw}"`;
  const rect = `<rect x="${r1(b.x)}" y="${r1(b.y)}" width="${r1(b.w)}" height="${r1(b.h)}" rx="${r1(Math.min(b.w, b.h) * 0.12)}" ${base}/>`;
  const circle = (r, dy = 0) => `<circle cx="${r1(b.cx)}" cy="${r1(b.cy + dy)}" r="${r1(r)}" fill="none" stroke="${INK}" stroke-width="${sw}"/>`;
  const label = (t, size) => `<text x="${r1(b.cx)}" y="${r1(b.cy + size * 0.35)}" font-size="${r1(size)}" text-anchor="middle" fill="${INK}" font-weight="700">${t}</text>`;
  const m = Math.min(b.w, b.h);
  switch (type) {
    case 'inodoro': return `${rect}<ellipse cx="${r1(b.cx)}" cy="${r1(b.cy)}" rx="${r1(b.w * 0.32)}" ry="${r1(b.h * 0.32)}" fill="none" stroke="${INK}" stroke-width="${sw}"/>`;
    case 'bidet': return `${rect}<ellipse cx="${r1(b.cx)}" cy="${r1(b.cy)}" rx="${r1(b.w * 0.3)}" ry="${r1(b.h * 0.3)}" fill="none" stroke="${INK}" stroke-width="${sw}"/>`;
    case 'lavatorio': return `${rect}${circle(m * 0.3)}`;
    case 'ducha': return `${rect}<path d="M${r1(b.x)} ${r1(b.y)}L${r1(b.x + b.w)} ${r1(b.y + b.h)}M${r1(b.x + b.w)} ${r1(b.y)}L${r1(b.x)} ${r1(b.y + b.h)}" stroke="${INK}" stroke-width="${sw}"/>${circle(m * 0.1)}`;
    case 'banera': return `${rect}<rect x="${r1(b.x + m * 0.12)}" y="${r1(b.y + m * 0.12)}" width="${r1(b.w - m * 0.24)}" height="${r1(b.h - m * 0.24)}" rx="${r1(m * 0.25)}" fill="none" stroke="${INK}" stroke-width="${sw}"/>`;
    case 'pileta': return `${rect}<rect x="${r1(b.x + b.w * 0.08)}" y="${r1(b.y + b.h * 0.15)}" width="${r1(b.w * 0.38)}" height="${r1(b.h * 0.7)}" fill="none" stroke="${INK}" stroke-width="${sw}"/><rect x="${r1(b.x + b.w * 0.54)}" y="${r1(b.y + b.h * 0.15)}" width="${r1(b.w * 0.38)}" height="${r1(b.h * 0.7)}" fill="none" stroke="${INK}" stroke-width="${sw}"/>`;
    case 'lavarropas': return `${rect}${circle(m * 0.32)}`;
    case 'lavadero': return `${rect}<rect x="${r1(b.x + b.w * 0.15)}" y="${r1(b.y + b.h * 0.2)}" width="${r1(b.w * 0.7)}" height="${r1(b.h * 0.6)}" fill="none" stroke="${INK}" stroke-width="${sw}"/>`;
    case 'canilla': return `${circle(px * 5)}${label('C', px * 6)}`;
    case 'entrada': return `<rect x="${r1(b.x)}" y="${r1(b.y)}" width="${r1(b.w)}" height="${r1(b.h)}" fill="${NETS.fria.color}"/>${label('<tspan fill="#fff">A</tspan>', Math.max(m * 0.6, px * 10))}`;
    case 'calentador': return `<rect x="${r1(b.x)}" y="${r1(b.y)}" width="${r1(b.w)}" height="${r1(b.h)}" rx="${r1(m * 0.2)}" fill="${NETS.caliente.color}"/>${label('<tspan fill="#fff">C</tspan>', Math.max(m * 0.6, px * 10))}`;
    default: return `<rect x="${r1(b.x)}" y="${r1(b.y)}" width="${r1(b.w)}" height="${r1(b.h)}" fill="${NETS.cloaca.color}"/>${label('<tspan fill="#fff">CI</tspan>', Math.max(m * 0.45, px * 9))}`;
  }
}

// Ícono de un tipo de artefacto para la barra de herramientas.
export const iconSvg = (type) => `<svg viewBox="0 0 40 40" aria-hidden="true">${glyph(type, { x: 5, y: 8, w: 30, h: 24, cx: 20, cy: 20 }, 0.6)}</svg>`;

/**
 * @param level  nivel con su capa `sanitary`
 * @param px     cm por píxel
 * @param sel    Set con los ids de los puntos elegidos
 * @param ghost  `{ type, x, y } de vista previa o null`
 */
export function sanitarySvg({ level, px, sel = new Set(), ghost = null }) {
  const out = [];
  for (const r of routeLevel(level)) {
    const d = r.segments.map((s) => `M${s.path.map(([x, y]) => `${x} ${y}`).join('L')}`).join('');
    if (!d) continue;
    const dash = DASH[r.net] ? ` stroke-dasharray="${DASH[r.net].split(' ').map((v) => r1(Number(v) * px)).join(' ')}"` : '';
    out.push(`<path d="${d}" fill="none" stroke="${NETS[r.net].color}" stroke-width="${r1(px * (r.net === 'cloaca' ? 2.4 : 1.6))}"${dash} opacity="0.9" pointer-events="none"/>`);
  }
  for (const p of level[KEY].points) {
    const b = fixtureBox(level, p, px);
    const hit = sel.has(p.id) ? `<rect x="${r1(b.x - 4)}" y="${r1(b.y - 4)}" width="${r1(b.w + 8)}" height="${r1(b.h + 8)}" fill="none" stroke="#7c3aed" stroke-width="${r1(px * 2)}" pointer-events="none"/>` : '';
    out.push(`<g data-e="${p.id}">${hit}<rect x="${r1(b.x)}" y="${r1(b.y)}" width="${r1(b.w)}" height="${r1(b.h)}" fill="transparent" stroke="transparent" stroke-width="${r1(px * HIT)}"/>${glyph(p.type, b, px)}</g>`);
  }
  if (ghost) out.push(`<g opacity="0.55" pointer-events="none">${glyph(ghost.type, fixtureBox(level, ghost, px), px)}</g>`);
  return out.join('');
}
