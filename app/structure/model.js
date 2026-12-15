// Estructura de hormigón armado: columnas (se ubican a mano o con una sugerencia), vigas de encadenado sobre los muros,
// losas por planta y fundaciones. Todo es un pre-dimensionado ORIENTATIVO para cómputo y presupuesto: el cálculo
// y los planos de armaduras los hace y firma un ingeniero/a matriculado/a.
//
//   level.structure = { points: [{ id, type, x, y }] }          columnas del nivel
//   house.structure = { foundation, slabCm, soil }               criterios generales
import { registerHouseExtension, isHoriz, nextId } from '../house/model.js';
import { defineNetwork } from '../installations/network.js';
import './beams.js'; // vigas dibujadas a mano (elementos de la capa Estructura)

export const FOUNDATIONS = { corrido: 'Cimiento corrido bajo los muros + zapatas bajo las columnas', platea: 'Platea de fundación (toda la planta)' };
export const STRUCT_DEFAULT = { foundation: 'corrido', slabCm: 12, soil: 1.0 }; // soil = tensión admisible del suelo (kg/cm²)
export const COLUMN_TYPES = {
  col20: { size: 20, label: 'Columna de 20 × 20 cm', code: 'C20' },
  col25: { size: 25, label: 'Columna de 25 × 25 cm', code: 'C25' },
  col30: { size: 30, label: 'Columna de 30 × 30 cm', code: 'C30' },
};
export const BEAM = { b: 20, h: 20 }; // encadenado sobre los muros (cm)
export const MAX_SPAN = 400; // cm entre columnas a lo largo de un muro: criterio de ORVEX para sugerir

const int = (v, lo, hi) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };

export function sanitizeStructure(raw) {
  const soil = Number(raw?.soil);
  return {
    foundation: raw?.foundation in FOUNDATIONS ? raw.foundation : STRUCT_DEFAULT.foundation,
    slabCm: int(raw?.slabCm, 8, 30) ?? STRUCT_DEFAULT.slabCm,
    soil: Number.isFinite(soil) && soil >= 0.3 && soil <= 6 ? Math.round(soil * 100) / 100 : STRUCT_DEFAULT.soil,
  };
}
registerHouseExtension({ key: 'structure', empty: () => ({ ...STRUCT_DEFAULT }), sanitize: (raw) => sanitizeStructure(raw) });

export function setStructure(house, patch) {
  house.structure = sanitizeStructure({ ...(house.structure ?? STRUCT_DEFAULT), ...patch });
}

export const STRUCTURE_NET = defineNetwork({
  key: 'structure', label: 'Estructura', title: 'Plano de estructura (esquema)', prefix: 'c', layerPrefix: 'EST',
  nets: {},
  types: Object.fromEntries(Object.entries(COLUMN_TYPES).map(([k, t]) => [k, { label: t.label, short: t.code, code: t.code, role: 'fixture', nets: [], size: [t.size, t.size], wall: false, color: '#475569' }])),
  toolKeys: { c: 'col20', v: 'col25', x: 'col30', b: 'beam' },
  hints: {
    col20: 'Hacé clic donde va una columna de 20 × 20 (en una esquina o cruce de muros).', col25: 'Hacé clic donde va una columna de 25 × 25.', col30: 'Hacé clic donde va una columna de 30 × 30.',
    beam: 'Viga: hacé clic donde empieza y donde termina (cerca de una columna se engancha a ella). El alto se sugiere por su luz y se cambia en el panel. Esc cancela.',
  },
  extraTools: [{ tool: 'beam', label: 'Viga', key: 'B', icon: '<svg viewBox="0 0 40 40" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4"><rect x="3" y="15" width="8" height="10" fill="currentColor"/><rect x="29" y="15" width="8" height="10" fill="currentColor"/><path d="M11 17h18M11 23h18" stroke-dasharray="4 3"/></svg>' }],
  diameter: () => 0,
  legend: ['Referencias: C20/C25/C30 columna de hormigon armado de 20/25/30 cm - Vigas de encadenado de 20 x 20 sobre todos los muros.', 'Pre-dimensionado orientativo: el calculo y la armadura los firma un ingeniero matriculado.'],
  check: () => [],
});

/** Esquinas, cruces y extremos de muros (puntos donde conviene una columna). Solo muros horizontales y verticales. */
export function cornerPoints(level) {
  const pts = [];
  const add = (x, y) => { if (!pts.some((p) => Math.abs(p.x - x) < 8 && Math.abs(p.y - y) < 8)) pts.push({ x, y }); };
  for (const w of level.walls) { add(w.x1, w.y1); add(w.x2, w.y2); }
  const hs = level.walls.filter(isHoriz), vs = level.walls.filter((w) => !isHoriz(w));
  for (const h of hs) for (const v of vs) {
    if (v.x1 >= h.x1 - 1 && v.x1 <= h.x2 + 1 && h.y1 >= v.y1 - 1 && h.y1 <= v.y2 + 1) add(v.x1, h.y1);
  }
  return pts;
}

/**
 * Columnas sugeridas: en las esquinas y cruces de muros y, donde un muro pasa de MAX_SPAN entre columnas, repartidas en partes iguales.
 * @returns [{ x, y }]
 */
export function suggestColumns(level) {
  const pts = cornerPoints(level);
  const out = [...pts];
  for (const w of level.walls) {
    const horiz = isHoriz(w);
    const key = horiz ? w.y1 : w.x1;
    const [a, b] = horiz ? [w.x1, w.x2] : [w.y1, w.y2];
    const along = pts.filter((p) => Math.abs((horiz ? p.y : p.x) - key) < 8 && (horiz ? p.x : p.y) >= a - 8 && (horiz ? p.x : p.y) <= b + 8).map((p) => (horiz ? p.x : p.y)).sort((m, n) => m - n);
    for (let i = 0; i < along.length - 1; i++) {
      const gap = along[i + 1] - along[i];
      if (gap <= MAX_SPAN) continue;
      const n = Math.ceil(gap / MAX_SPAN);
      for (let k = 1; k < n; k++) {
        const t = Math.round((along[i] + (gap * k) / n) / 5) * 5;
        const p = horiz ? { x: t, y: key } : { x: key, y: t };
        if (!out.some((q) => Math.abs(q.x - p.x) < 8 && Math.abs(q.y - p.y) < 8)) out.push(p);
      }
    }
  }
  return out;
}

/** Reemplaza las columnas del nivel por las sugeridas (de 20 × 20 hasta 4 m, de 25 × 25 en muros largos y esquinas con más cargas no se distingue). */
export function applySuggestedColumns(house, level) {
  level.structure.points = suggestColumns(level).map((p) => ({ id: nextId(house, 'c'), type: 'col20', x: p.x, y: p.y }));
  return level.structure.points.length;
}

