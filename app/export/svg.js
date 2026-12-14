// Vista previa de un dibujo técnico neutro como SVG (el mismo contenido que el PDF y el DXF). Sin DOM: devuelve texto.
import { LAYERS, ascii } from './drawing.js';

const r1 = (n) => Math.round(n * 10) / 10;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const color = (c) => `rgb(${c.map((v) => Math.round(v * 255)).join(',')})`;

/** SVG de un dibujo `{ entities, bounds }`; `width` = ancho en píxeles (el alto sale de las proporciones). */
export function drawingToSvg({ entities, bounds }, { width = 360 } = {}) {
  const w = bounds.maxX - bounds.minX, h = bounds.maxY - bounds.minY;
  const k = w / width; // cm por píxel
  const parts = [];
  for (const e of entities) {
    const L = LAYERS[e.layer];
    if (e.kind === 'poly') {
      const d = e.pts.map(([x, y], i) => `${i ? 'L' : 'M'}${r1(x)} ${r1(y)}`).join('') + (e.closed ? 'Z' : '');
      if (e.fillOnly) parts.push(`<path d="${d}" fill="${color(e.fillColor || [0.95, 0.94, 0.92])}" stroke="none"/>`);
      else parts.push(`<path d="${d}" fill="${e.fill ? color(e.fillColor || [0.95, 0.94, 0.92]) : 'none'}" stroke="${color(L.rgb)}" stroke-width="${r1(Math.max(0.6, (e.width ?? L.width) * 0.6) * k)}"${L.dash ? ` stroke-dasharray="${r1(4 * k)} ${r1(3 * k)}"` : ''} stroke-linejoin="round"/>`);
    } else {
      const size = e.fit ? Math.max(3, Math.min(e.size, e.fit / (e.text.length * 0.6))) : e.size;
      const a = e.angle ?? (e.vertical ? -90 : 0);
      const rot = a ? ` transform="rotate(${r1(a)} ${r1(e.x)} ${r1(e.y)})"` : '';
      parts.push(`<text x="${r1(e.x)}" y="${r1(e.y + size * 0.35)}" font-size="${r1(Math.max(size, 6 * k))}" text-anchor="${e.align === 'c' ? 'middle' : 'start'}" fill="${color(L.rgb)}" font-family="Helvetica, Arial, sans-serif"${rot}>${esc(ascii(e.text))}</text>`);
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${r1(bounds.minX)} ${r1(bounds.minY)} ${r1(w)} ${r1(h)}" role="img"><rect x="${r1(bounds.minX)}" y="${r1(bounds.minY)}" width="${r1(w)}" height="${r1(h)}" fill="#fff"/>${parts.join('')}</svg>`;
}
