// Capa sanitaria como entidades del dibujo neutro (PDF y DXF): artefactos y cañerías por red.
import { ascii } from '../../export/drawing.js';
import { KEY, POINT_TYPES } from './model.js';
import { routeLevel } from './route.js';
import { fixtureBox } from './render.js';

const LAYER_OF = { fria: 'SAN_AGUA_FRIA', caliente: 'SAN_AGUA_CALIENTE', cloaca: 'SAN_CLOACA' };
const poly = (layer, pts, closed = false, extra = {}) => ({ kind: 'poly', layer, pts, closed, ...extra });
const rectPts = (b) => [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]];
const CODE = { inodoro: 'I', bidet: 'B', lavatorio: 'L', ducha: 'D', banera: 'BA', pileta: 'P', lavarropas: 'LR', lavadero: 'LV', canilla: 'C', entrada: 'A', calentador: 'CF', camara: 'CI' };

export function sanitaryEntities(level) {
  const out = [];
  for (const r of routeLevel(level)) for (const s of r.segments) out.push(poly(LAYER_OF[r.net], s.path));
  for (const p of level[KEY].points) {
    const b = fixtureBox(level, p, 1);
    out.push(poly('SAN_ARTEFACTOS', rectPts(b), true), { kind: 'text', layer: 'SAN_ARTEFACTOS', x: b.cx, y: b.cy + 3, text: CODE[p.type], size: 6, align: 'c', fit: Math.max(8, b.w - 2) });
  }
  return out;
}

export const SANITARY_LEGEND = [
  'Referencias: I inodoro - B bidet - L lavatorio - D ducha - BA banera - P pileta de cocina - LR lavarropas - LV lavadero - C canilla - A entrada de agua - CF calefon - CI camara.',
  'Azul = agua fria - Rojo = agua caliente - Marron a trazo y punto = desague cloacal. Recorrido esquematico.',
].map(ascii);
void POINT_TYPES;
