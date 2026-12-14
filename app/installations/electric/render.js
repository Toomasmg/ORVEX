// Dibujo de la capa eléctrica sobre el plano: recorrido de cada circuito y símbolos de los puntos.
import { r1 } from '../../render/format.js';
import { KEY, POINT_TYPES } from './model.js';
import { routeLevel } from './route.js';

export const ELEC = '#c2410c';
const KIND_COLOR = { iluminacion: '#d97706', tomas: '#c2410c', especial: '#be123c' };
const HIT = 9; // radio (px) de la zona donde se agarra un punto

// Símbolo en (x, y) con radio r; los símbolos siguen la costumbre de los planos eléctricos.
function symbol(p, r, px) {
  const sw = r1(px * 1.5);
  const base = `stroke="${ELEC}" stroke-width="${sw}" fill="#fff"`;
  switch (p.type) {
    case 'luz': // círculo con cruz: boca de luz en el techo
      return `<circle cx="${p.x}" cy="${p.y}" r="${r1(r)}" ${base}/><path d="M${r1(p.x - r * 0.7)} ${r1(p.y - r * 0.7)}L${r1(p.x + r * 0.7)} ${r1(p.y + r * 0.7)}M${r1(p.x - r * 0.7)} ${r1(p.y + r * 0.7)}L${r1(p.x + r * 0.7)} ${r1(p.y - r * 0.7)}" stroke="${ELEC}" stroke-width="${sw}"/>`;
    case 'llave': // círculo con trazo: llave de un punto
      return `<circle cx="${p.x}" cy="${p.y}" r="${r1(r * 0.6)}" ${base}/><path d="M${p.x} ${r1(p.y - r * 0.6)}L${r1(p.x + r * 0.9)} ${r1(p.y - r * 1.5)}" stroke="${ELEC}" stroke-width="${sw}"/>`;
    case 'toma':
      return `<circle cx="${p.x}" cy="${p.y}" r="${r1(r * 0.8)}" ${base}/><path d="M${r1(p.x - r * 0.5)} ${p.y}h${r1(r)}M${p.x} ${r1(p.y - r * 0.5)}v${r1(r)}" stroke="${ELEC}" stroke-width="${sw}"/>`;
    case 'toma20':
      return `<circle cx="${p.x}" cy="${p.y}" r="${r1(r * 0.9)}" ${base} stroke="#be123c"/><path d="M${r1(p.x - r * 0.55)} ${p.y}h${r1(r * 1.1)}M${p.x} ${r1(p.y - r * 0.55)}v${r1(r * 1.1)}" stroke="#be123c" stroke-width="${sw}"/><text x="${p.x}" y="${r1(p.y + r * 2.2)}" font-size="${r1(r * 1.1)}" text-anchor="middle" fill="#be123c">20A</text>`;
    default: // tablero
      return `<rect x="${r1(p.x - r * 1.1)}" y="${r1(p.y - r * 0.8)}" width="${r1(r * 2.2)}" height="${r1(r * 1.6)}" fill="${ELEC}" stroke="#fff" stroke-width="${r1(px)}"/><text x="${p.x}" y="${r1(p.y + r * 0.35)}" font-size="${r1(r * 1.1)}" text-anchor="middle" fill="#fff" font-weight="700">T</text>`;
  }
}

// Ícono de un tipo de punto para la barra de herramientas.
export const iconSvg = (type) => `<svg viewBox="0 0 40 40" aria-hidden="true">${symbol({ type, x: 20, y: type === 'toma20' ? 15 : 20 }, 11, 1)}</svg>`;

/**
 * @param level  nivel con su capa `electric`
 * @param px     cm por píxel de pantalla
 * @param sel    Set con los ids de los puntos elegidos
 * @param ghost  punto de vista previa { type, x, y } o null
 * @param active false: se dibuja tenue (otra capa en edición)
 */
export function electricSvg({ level, px, sel = new Set(), ghost = null, active = true }) {
  const e = level[KEY];
  const r = px * 7;
  const out = [];
  for (const route of routeLevel(level)) {
    const d = route.paths.map((path) => `M${path.map(([x, y]) => `${x} ${y}`).join('L')}`).join('');
    if (d) out.push(`<path d="${d}" fill="none" stroke="${KIND_COLOR[route.circuit.kind]}" stroke-width="${r1(px * 1.6)}" stroke-dasharray="${r1(px * 6)} ${r1(px * 3)}" opacity="0.85" pointer-events="none"/>`);
  }
  for (const p of e.points) {
    const hit = sel.has(p.id) ? `<circle cx="${p.x}" cy="${p.y}" r="${r1(r * 1.9)}" fill="none" stroke="#7c3aed" stroke-width="${r1(px * 2)}" pointer-events="none"/>` : '';
    out.push(`<g data-e="${p.id}">${hit}<circle cx="${p.x}" cy="${p.y}" r="${r1(px * HIT)}" fill="transparent"/>${symbol(p, r, px)}</g>`);
  }
  if (ghost) out.push(`<g opacity="0.55" pointer-events="none">${symbol(ghost, r, px)}</g>`);
  void POINT_TYPES;
  return `<g opacity="${active ? 1 : 0.35}">${out.join('')}</g>`;
}
