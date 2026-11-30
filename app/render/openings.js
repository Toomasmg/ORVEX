// Puertas (con su giro) y ventanas dibujadas sobre el muro.
import { rect, r1, fmtM } from './format.js';

function frame(o, W, L, T) {
  const { wall, pos, width } = o;
  return {
    N: { gap: { x: pos, y: -T, w: width, h: T }, A: [pos, 0], B: [pos + width, 0], n: [0, 1] },
    S: { gap: { x: pos, y: L, w: width, h: T }, A: [pos, L], B: [pos + width, L], n: [0, -1] },
    W: { gap: { x: -T, y: pos, w: T, h: width }, A: [0, pos], B: [0, pos + width], n: [1, 0] },
    E: { gap: { x: W, y: pos, w: T, h: width }, A: [W, pos], B: [W, pos + width], n: [-1, 0] },
  }[wall];
}

function windowSvg(o, g, T) {
  const mid = (p) => [p[0] - (g.n[0] * T) / 2, p[1] - (g.n[1] * T) / 2];
  const a = mid(g.A), b = mid(g.B);
  return `<g><title>Ventana ${fmtM(o.width)}</title>${rect(g.gap, 'fill="#e0f2fe" stroke="#292524" stroke-width="1.2"')}`
    + `<line x1="${r1(a[0])}" y1="${r1(a[1])}" x2="${r1(b[0])}" y2="${r1(b[1])}" stroke="#0369a1" stroke-width="1.6"/></g>`;
}

function doorSvg(o, g, floor) {
  const [H, C] = [g.A, g.B]; // bisagra y extremo cerrado
  const O = [H[0] + g.n[0] * o.width, H[1] + g.n[1] * o.width]; // hoja abierta 90°
  const cross = (C[0] - H[0]) * (O[1] - H[1]) - (C[1] - H[1]) * (O[0] - H[0]);
  const sweep = cross > 0 ? 1 : 0;
  return `<g><title>Puerta ${fmtM(o.width)}</title>${rect(g.gap, `fill="${floor}"`)}`
    + `<line x1="${H[0]}" y1="${H[1]}" x2="${r1(O[0])}" y2="${r1(O[1])}" stroke="#292524" stroke-width="2.4" stroke-linecap="round"/>`
    + `<path d="M ${C[0]} ${C[1]} A ${o.width} ${o.width} 0 0 ${sweep} ${r1(O[0])} ${r1(O[1])}" fill="none" stroke="#78716c" stroke-width="1" stroke-dasharray="4 3"/></g>`;
}

export function openingSvg(o, W, L, T, floor) {
  const g = frame(o, W, L, T);
  return o.type === 'window' ? windowSvg(o, g, T) : doorSvg(o, g, floor);
}
