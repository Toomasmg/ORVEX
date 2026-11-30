// Dibuja el plano como SVG autónomo (solo atributos de presentación, sin CSS externo),
// así se puede descargar y abrir en cualquier lado.
import { STYLES } from './catalog.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const r1 = (n) => Math.round(n * 10) / 10;
export const fmtM = (cm) => `${(cm / 100).toFixed(2).replace('.', ',')} m`;

const INK = '#1c1917';
const WALL = '#292524';
const SOFT = '#57534e';
const ACCENT = '#7c3aed';

// Coordenadas locales del mueble: u a lo largo del respaldo, v desde el respaldo hacia el frente.
function lrect(p, u, v, du, dv) {
  const b = p.body;
  let pts;
  switch (p.facing) {
    case 'S': pts = [[b.x + u, b.y + v], [b.x + u + du, b.y + v + dv]]; break;
    case 'N': pts = [[b.x + b.w - u, b.y + b.h - v], [b.x + b.w - u - du, b.y + b.h - v - dv]]; break;
    case 'E': pts = [[b.x + v, b.y + u], [b.x + v + dv, b.y + u + du]]; break;
    default: pts = [[b.x + b.w - v, b.y + b.h - u], [b.x + b.w - v - dv, b.y + b.h - u - du]]; break;
  }
  const [[x1, y1], [x2, y2]] = pts;
  return { x: r1(Math.min(x1, x2)), y: r1(Math.min(y1, y2)), w: r1(Math.abs(x2 - x1)), h: r1(Math.abs(y2 - y1)) };
}

const rect = (r, attrs) => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" ${attrs}/>`;

function details(p, st) {
  const out = [];
  const shade = 'fill="rgba(0,0,0,0.13)"';
  if (p.id.startsWith('sofa')) {
    out.push(rect(lrect(p, 0, 0, p.w, 18), `${shade} rx="3"`));
    out.push(rect(lrect(p, 0, 0, 16, p.d), `${shade} rx="3"`));
    out.push(rect(lrect(p, p.w - 16, 0, 16, p.d), `${shade} rx="3"`));
  } else if (p.id === 'sillon') {
    out.push(rect(lrect(p, 0, 0, p.w, 16), `${shade} rx="3"`));
    out.push(rect(lrect(p, 0, 0, 14, p.d), `${shade} rx="3"`));
    out.push(rect(lrect(p, p.w - 14, 0, 14, p.d), `${shade} rx="3"`));
  } else if (p.bed) {
    out.push(rect(lrect(p, 0, p.d * 0.4, p.w, p.d * 0.6), 'fill="rgba(255,255,255,0.45)" rx="3"'));
    const pw = p.w >= 130 ? p.w / 2 - 14 : p.w - 20;
    out.push(rect(lrect(p, 7, 8, pw, 32), 'fill="#fff" stroke="#78716c" stroke-width="0.8" rx="5"'));
    if (p.w >= 130) out.push(rect(lrect(p, p.w / 2 + 7, 8, pw, 32), 'fill="#fff" stroke="#78716c" stroke-width="0.8" rx="5"'));
  } else if (p.id === 'rackTv') {
    out.push(rect(lrect(p, p.w * 0.12, 2, p.w * 0.76, 4), 'fill="#292524" rx="1"'));
  } else if (p.chair) {
    out.push(rect(lrect(p, p.w / 2 - 22, p.d + 12, 44, 44), `fill="${st.colors.tapizado}" stroke="#44403c" stroke-width="1" rx="9"`));
  }
  if (p.chairs) {
    for (const c of p.chairs) out.push(rect(c, `fill="${st.colors.tapizado}" stroke="#44403c" stroke-width="1" rx="8"`));
  }
  return out.join('');
}

function label(p, fs) {
  const b = p.body;
  const dims = `${p.w}×${p.d}`;
  const vertical = b.h > b.w * 1.5;
  const availL = (vertical ? b.h : b.w) - 8;
  const availT = vertical ? b.w : b.h;
  let name = p.name;
  const longest = Math.max(name.length, dims.length);
  let size = Math.min(fs, availL / (longest * 0.56));
  if (size < 6.5) {
    size = 6.5;
    const max = Math.max(3, Math.floor(availL / (size * 0.56)));
    if (name.length > max) name = `${name.slice(0, max - 1)}…`;
  }
  const lines = availT >= size * 2.6 ? [name, dims] : [name];
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const tr = vertical ? ` transform="rotate(-90 ${r1(cx)} ${r1(cy)})"` : '';
  const lh = size * 1.15;
  const y0 = cy - ((lines.length - 1) * lh) / 2 + size * 0.34;
  const t = lines
    .map((l, i) => `<text x="${r1(cx)}" y="${r1(y0 + i * lh)}" font-size="${r1(i ? size * 0.85 : size)}" fill="${i ? SOFT : INK}" ${i ? '' : 'font-weight="600"'}>${esc(l)}</text>`)
    .join('');
  return `<g text-anchor="middle"${tr}>${t}</g>`;
}

function openingSvg(o, W, L, T, floor) {
  const { wall, pos, width, type } = o;
  const g = {
    N: { gap: { x: pos, y: -T, w: width, h: T }, A: [pos, 0], B: [pos + width, 0], n: [0, 1] },
    S: { gap: { x: pos, y: L, w: width, h: T }, A: [pos, L], B: [pos + width, L], n: [0, -1] },
    W: { gap: { x: -T, y: pos, w: T, h: width }, A: [0, pos], B: [0, pos + width], n: [1, 0] },
    E: { gap: { x: W, y: pos, w: T, h: width }, A: [W, pos], B: [W, pos + width], n: [-1, 0] },
  }[wall];
  if (type === 'window') {
    const mid = (p) => [p[0] - (g.n[0] * T) / 2, p[1] - (g.n[1] * T) / 2];
    const a = mid(g.A), b = mid(g.B);
    return `<g><title>Ventana ${fmtM(width)}</title>${rect(g.gap, 'fill="#e0f2fe" stroke="#292524" stroke-width="1.2"')}<line x1="${r1(a[0])}" y1="${r1(a[1])}" x2="${r1(b[0])}" y2="${r1(b[1])}" stroke="#0369a1" stroke-width="1.6"/></g>`;
  }
  const H = g.A, C = g.B;
  const O = [H[0] + g.n[0] * width, H[1] + g.n[1] * width];
  const cross = (C[0] - H[0]) * (O[1] - H[1]) - (C[1] - H[1]) * (O[0] - H[0]);
  const sweep = cross > 0 ? 1 : 0;
  return `<g><title>Puerta ${fmtM(width)}</title>${rect(g.gap, `fill="${floor}"`)}`
    + `<line x1="${H[0]}" y1="${H[1]}" x2="${r1(O[0])}" y2="${r1(O[1])}" stroke="#292524" stroke-width="2.4" stroke-linecap="round"/>`
    + `<path d="M ${C[0]} ${C[1]} A ${width} ${width} 0 0 ${sweep} ${r1(O[0])} ${r1(O[1])}" fill="none" stroke="#78716c" stroke-width="1" stroke-dasharray="4 3"/></g>`;
}

export function renderPlan({ room, openings, variant, styleId }) {
  const st = STYLES[styleId] || STYLES.nordico;
  const W = room.w, L = room.l, T = 14;
  const fs = Math.max(9, Math.min(20, Math.max(W, L) / 34));
  const vx = -110, vy = -100, vw = W + 170, vh = L + 215;
  const parts = [];

  parts.push(`<rect x="${vx}" y="${vy}" width="${vw}" height="${vh}" fill="#fbfaf7"/>`);
  parts.push(`<rect x="0" y="0" width="${W}" height="${L}" fill="${st.floor}"/>`);

  // Zonas de uso (primero, para que queden debajo de los muebles)
  for (const p of variant.placed) {
    if (p.front0 > 0) {
      parts.push(rect(p.front, `fill="rgba(124,58,237,0.09)" stroke="${ACCENT}" stroke-opacity="0.5" stroke-width="1" stroke-dasharray="5 4"`));
    }
  }
  for (const p of variant.placed) {
    const fill = st.colors[p.cat] || '#ddd';
    parts.push(
      `<g><title>${esc(p.name)} · ${p.w}×${p.d} cm</title>`
      + rect(p.body, `fill="${fill}" stroke="#44403c" stroke-width="1.5" rx="4"`)
      + details(p, st) + label(p, fs) + '</g>',
    );
  }

  // Paredes
  const wallAttrs = `fill="${WALL}"`;
  parts.push(rect({ x: -T, y: -T, w: W + 2 * T, h: T }, wallAttrs));
  parts.push(rect({ x: -T, y: L, w: W + 2 * T, h: T }, wallAttrs));
  parts.push(rect({ x: -T, y: -T, w: T, h: L + 2 * T }, wallAttrs));
  parts.push(rect({ x: W, y: -T, w: T, h: L + 2 * T }, wallAttrs));
  for (const o of openings) parts.push(openingSvg(o, W, L, T, st.floor));

  // Cotas
  const dim = `stroke="${SOFT}" stroke-width="1"`;
  const dy = -T - 34, dx = -T - 34;
  parts.push(`<g ${dim}><line x1="0" y1="${dy}" x2="${W}" y2="${dy}"/><line x1="0" y1="${dy - 6}" x2="0" y2="${dy + 6}"/><line x1="${W}" y1="${dy - 6}" x2="${W}" y2="${dy + 6}"/>`
    + `<line x1="${dx}" y1="0" x2="${dx}" y2="${L}"/><line x1="${dx - 6}" y1="0" x2="${dx + 6}" y2="0"/><line x1="${dx - 6}" y1="${L}" x2="${dx + 6}" y2="${L}"/></g>`);
  parts.push(`<text x="${W / 2}" y="${dy - 9}" text-anchor="middle" font-size="${r1(fs * 1.05)}" fill="${SOFT}">${fmtM(W)}</text>`);
  parts.push(`<text transform="rotate(-90 ${dx - 9} ${L / 2})" x="${dx - 9}" y="${L / 2}" text-anchor="middle" font-size="${r1(fs * 1.05)}" fill="${SOFT}">${fmtM(L)}</text>`);

  // Escala y aviso
  const sy = L + T + 44;
  parts.push(`<g stroke="${INK}" stroke-width="2"><line x1="0" y1="${sy}" x2="100" y2="${sy}"/><line x1="0" y1="${sy - 5}" x2="0" y2="${sy + 5}"/><line x1="100" y1="${sy - 5}" x2="100" y2="${sy + 5}"/></g>`);
  parts.push(`<text x="110" y="${sy + fs * 0.35}" font-size="${r1(fs)}" fill="${INK}">1 m</text>`);
  parts.push(`<text x="${W}" y="${sy + fs * 0.35}" text-anchor="end" font-size="${r1(fs)}" fill="${INK}" font-weight="600">${(W * L / 10000).toFixed(1).replace('.', ',')} m²</text>`);
  parts.push(`<text x="0" y="${sy + fs * 2.2}" font-size="${r1(fs * 0.8)}" fill="${SOFT}">Esquema orientativo. No apto para obra ni trámites; consultá a un profesional matriculado.</text>`);

  const aria = `Plano de ${fmtM(W)} por ${fmtM(L)} con ${variant.placed.length} muebles. ${variant.title}.`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vx} ${vy} ${vw} ${vh}" width="${vw}" height="${vh}" font-family="system-ui, 'Segoe UI', Roboto, Arial, sans-serif" role="img" aria-label="${esc(aria)}"><title>${esc(variant.label)} · ${esc(variant.title)}</title>${parts.join('')}</svg>`;
}
