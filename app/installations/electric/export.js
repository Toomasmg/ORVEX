// Capa eléctrica como entidades del dibujo neutro (mismas que usan el PDF y el DXF).
import { ascii } from '../../export/drawing.js';
import { KEY } from './model.js';
import { routeLevel } from './route.js';

const R = 9; // radio de los símbolos en el plano a escala (cm)
const poly = (layer, pts, closed = false, extra = {}) => ({ kind: 'poly', layer, pts, closed, ...extra });
const circle = (x, y, r, n = 14) => Array.from({ length: n }, (_, i) => [x + r * Math.cos((2 * Math.PI * i) / n), y + r * Math.sin((2 * Math.PI * i) / n)]);
const L = 'ELEC_PUNTOS';

function symbol(p) {
  const { x, y } = p;
  switch (p.type) {
    case 'luz':
      return [poly(L, circle(x, y, R), true), poly(L, [[x - R * 0.7, y - R * 0.7], [x + R * 0.7, y + R * 0.7]]), poly(L, [[x - R * 0.7, y + R * 0.7], [x + R * 0.7, y - R * 0.7]])];
    case 'llave':
      return [poly(L, circle(x, y, R * 0.6), true), poly(L, [[x, y - R * 0.6], [x + R * 0.9, y - R * 1.5]])];
    case 'toma':
    case 'toma20': {
      /** @type {Record<string, any>[]} */
      const out = [poly(L, circle(x, y, R * 0.8), true), poly(L, [[x - R * 0.5, y], [x + R * 0.5, y]]), poly(L, [[x, y - R * 0.5], [x, y + R * 0.5]])];
      if (p.type === 'toma20') out.push({ kind: 'text', layer: L, x, y: y + R * 2.2, text: '20A', size: 7, align: 'c' });
      return out;
    }
    default:
      return [poly(L, [[x - R, y - R * 0.7], [x + R, y - R * 0.7], [x + R, y + R * 0.7], [x - R, y + R * 0.7]], true, { fill: true, fillColor: [0.8, 0.1, 0.1] }),
        { kind: 'text', layer: L, x, y: y + 4, text: 'T', size: 9, align: 'c' }];
  }
}

export function electricEntities(level) {
  const out = [];
  for (const r of routeLevel(level)) for (const path of r.paths) out.push(poly('ELEC_CANALIZACION', path));
  for (const p of level[KEY].points) out.push(...symbol(p));
  return out;
}

export const ELECTRIC_LEGEND = [
  'Referencias: circulo con cruz = boca de luz; circulo con trazo = llave; circulo con cruz fina = tomacorriente (20A = uso especial); T = tablero.',
  'Lineas de trazos = recorrido sugerido de la canalizacion (esquema).',
].map(ascii);
