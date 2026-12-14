// Plano de implantación: el terreno con la casa adentro, los retiros, la calle y las distancias a los límites.
import { ascii, poly, text } from '../export/drawing.js';
import { buildableRect, SIDE_NAME } from './model.js';
import { checkSite } from './check.js';

const fmt = (cm) => `${(cm / 100).toFixed(2).replace('.', ',')} m`;
const rectPts = ({ x, y, w, h }) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

export function buildImplantacion(house, analyses) {
  const lot = house.lot;
  const info = checkSite(house, analyses);
  const entities = [poly('TERRENO', rectPts(lot), true)];
  const b = buildableRect(lot);
  if (b.w > 0 && b.h > 0) entities.push(poly('RETIRO', rectPts(b), true));
  analyses.forEach((a, i) => {
    for (const r of a.footprint) entities.push(i === 0 ? poly('PAREDES', rectPts(r), true, { fill: true, fillColor: [0.78, 0.75, 0.7] }) : poly('ZONAS_USO', rectPts(r), true));
  });
  const road = 140;
  const bar = { N: [lot.x, lot.y - road, lot.w, road], S: [lot.x, lot.y + lot.h, lot.w, road], E: [lot.x + lot.w, lot.y, road, lot.h], W: [lot.x - road, lot.y, road, lot.h] }[lot.street];
  entities.push(poly('TERRENO', rectPts({ x: bar[0], y: bar[1], w: bar[2], h: bar[3] }), true), text('TEXTOS', bar[0] + bar[2] / 2, bar[1] + bar[3] / 2, 'CALLE', { size: 14, align: 'c' }));
  entities.push(
    text('COTAS', lot.x + lot.w / 2, lot.y - 40 - (lot.street === 'N' ? road : 0), fmt(lot.w), { size: 12, align: 'c' }),
    text('COTAS', lot.x - 40 - (lot.street === 'W' ? road : 0), lot.y + lot.h / 2, fmt(lot.h), { size: 12, align: 'c', vertical: true }),
  );
  const d = info.distances;
  if (d) {
    const bb = d.bounds, cx = bb.x + bb.w / 2, cy = bb.y + bb.h / 2;
    const dim = (x1, y1, x2, y2, v, vertical) => {
      if (v <= 0) return;
      entities.push(poly('COTAS', [[x1, y1], [x2, y2]]), text('COTAS', (x1 + x2) / 2 + (vertical ? 12 : 0), (y1 + y2) / 2 - (vertical ? 0 : 8), fmt(v), { size: 8, align: 'c', vertical }));
    };
    dim(cx, lot.y, cx, bb.y, d.N, true); dim(cx, bb.y + bb.h, cx, lot.y + lot.h, d.S, true);
    dim(lot.x, cy, bb.x, cy, d.W, false); dim(bb.x + bb.w, cy, lot.x + lot.w, cy, d.E, false);
  }
  entities.push(poly('COTAS', [[lot.x + lot.w + 60, lot.y + 80], [lot.x + lot.w + 60, lot.y + 20]]), text('TEXTOS', lot.x + lot.w + 60, lot.y, 'N', { size: 12, align: 'c' }));
  const sb = lot.setbacks;
  const lines = [
    'ORVEX - Plano de implantacion',
    ascii(info.checks.at(-1).text.replace('Terreno', 'Terreno').replace(/FOS /, 'FOS ')),
    `Retiros: frente ${fmt(sb.front)} - fondo ${fmt(sb.back)} - lateral izq. ${fmt(sb.left)} - lateral der. ${fmt(sb.right)} - calle al ${SIDE_NAME[lot.street]}`,
    ...info.checks.filter((c) => c.severity === 'warn' || c.severity === 'error').map((c) => ascii(c.text)),
    'Anteproyecto orientativo: los retiros y los indices los define el codigo de edificacion de cada municipio.',
  ];
  const m = 150;
  return { entities, bounds: { minX: lot.x - m - (lot.street === 'W' ? road : 0), minY: lot.y - m - (lot.street === 'N' ? road : 0), maxX: lot.x + lot.w + m + (lot.street === 'E' ? road : 0), maxY: lot.y + lot.h + m + (lot.street === 'S' ? road : 0) }, lines };
}
