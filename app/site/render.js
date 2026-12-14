// Dibujo del terreno en el plano 2D (debajo de la casa): lote, zona edificable, calle y distancias a los límites.
import { buildableRect, SIDE_NAME } from './model.js';

const r1 = (n) => Math.round(n * 10) / 10;
const fmtM = (cm) => `${(cm / 100).toFixed(2).replace('.', ',')} m`;
const GRASS = '#e6eedb', EDGE = '#5f8a3c', SETBACK = '#2563eb', ROAD = '#cfccc4', INK = '#4b5563';

const label = (x, y, text, px, extra = '') => `<text x="${r1(x)}" y="${r1(y)}" text-anchor="middle" font-size="${r1(px * 12)}" fill="${INK}" paint-order="stroke" stroke="#fff" stroke-width="${r1(px * 3)}" pointer-events="none"${extra}>${text}</text>`;

export function lotSvg(lot, px, dist = null) {
  if (!lot) return '';
  const { x, y, w, h } = lot;
  const out = [`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${GRASS}" stroke="${EDGE}" stroke-width="${r1(px * 2)}" pointer-events="none"/>`];
  const road = 140;
  const bar = { N: [x, y - road, w, road], S: [x, y + h, w, road], E: [x + w, y, road, h], W: [x - road, y, road, h] }[lot.street];
  out.push(`<rect x="${bar[0]}" y="${bar[1]}" width="${bar[2]}" height="${bar[3]}" fill="${ROAD}" pointer-events="none"/>`);
  const mid = [bar[0] + bar[2] / 2, bar[1] + bar[3] / 2];
  out.push(label(mid[0], mid[1] + px * 4, 'CALLE', px));
  const b = buildableRect(lot);
  if (b.w > 0 && b.h > 0) out.push(`<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="none" stroke="${SETBACK}" stroke-width="${r1(px * 1.5)}" stroke-dasharray="${r1(px * 8)} ${r1(px * 5)}" pointer-events="none"/>`);
  out.push(label(x + w / 2, y + px * 16, `Terreno ${fmtM(w)} × ${fmtM(h)}`, px));
  if (dist) {
    const bb = dist.bounds, cx = bb.x + bb.w / 2, cy = bb.y + bb.h / 2;
    const seg = (x1, y1, x2, y2, d, side) => {
      if (d <= 0) return '';
      const horiz = y1 === y2;
      return `<path d="M${r1(x1)} ${r1(y1)}L${r1(x2)} ${r1(y2)}" stroke="${SETBACK}" stroke-width="${r1(px)}" pointer-events="none"/>`
        + label((x1 + x2) / 2, (y1 + y2) / 2 - (horiz ? px * 4 : 0), `${fmtM(d)}`, px, horiz ? '' : ` transform="rotate(-90 ${r1((x1 + x2) / 2)} ${r1((y1 + y2) / 2)}) translate(0 ${r1(-px * 4)})"`) + `<title>${SIDE_NAME[side]}</title>`;
    };
    out.push(seg(cx, lot.y, cx, bb.y, dist.N, 'N'), seg(cx, bb.y + bb.h, cx, lot.y + lot.h, dist.S, 'S'),
      seg(lot.x, cy, bb.x, cy, dist.W, 'W'), seg(bb.x + bb.w, cy, lot.x + lot.w, cy, dist.E, 'E'));
  }
  return out.join('');
}
