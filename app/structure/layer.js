// Capa «Estructura» del editor: la fábrica de puntos (columnas) más el cómputo, las verificaciones y el dibujo propios.
import { isHoriz } from '../house/model.js';
import { ascii } from '../export/drawing.js';
import { STRUCTURE_NET, COLUMN_TYPES, BEAM, MAX_SPAN, STRUCT_DEFAULT, applySuggestedColumns } from './model.js';
import { computeStructure } from './compute.js';

const MAX_GAP_NO_COLUMN = 500; // cm de muro sin columna a partir de los cuales se avisa
const near = (a, b, tol = 10) => Math.abs(a.x - b.x) <= tol && Math.abs(a.y - b.y) <= tol;

function check(house, analyses) {
  const out = [];
  const warn = (text) => out.push({ severity: 'warn', text, source: 'criterio' });
  const info = (text) => out.push({ severity: 'info', text, source: 'criterio' });
  const cfg = house.structure ?? STRUCT_DEFAULT;
  const total = house.levels.reduce((s, l) => s + l.structure.points.length, 0);
  if (!total) {
    return [{ severity: 'info', text: 'Todavía no hay columnas. Usá «Sugerir columnas» para ubicarlas en las esquinas y cruces de muros, o ponelas con la herramienta.', source: 'criterio' }];
  }
  house.levels.forEach((level, i) => {
    const where = house.levels.length > 1 ? ` (${level.name})` : '';
    const cols = level.structure.points;
    if (i > 0) {
      const below = house.levels[i - 1].structure.points;
      const loose = cols.filter((c) => !below.some((b) => near(b, c)));
      if (loose.length) warn(`${loose.length} ${loose.length === 1 ? 'columna' : 'columnas'}${where} no ${loose.length === 1 ? 'tiene' : 'tienen'} otra debajo: las columnas tienen que continuar hasta la fundación.`);
    }
    for (const w of level.walls) {
      const horiz = isHoriz(w);
      const key = horiz ? w.y1 : w.x1;
      const [a, b] = horiz ? [w.x1, w.x2] : [w.y1, w.y2];
      const stops = [a, b, ...cols.filter((c) => Math.abs((horiz ? c.y : c.x) - key) <= 20).map((c) => (horiz ? c.x : c.y)).filter((t) => t > a && t < b)].sort((m, n) => m - n);
      let worst = 0;
      for (let k = 0; k < stops.length - 1; k++) worst = Math.max(worst, stops[k + 1] - stops[k]);
      if (worst > MAX_GAP_NO_COLUMN) { warn(`Un muro${where} tiene ${(worst / 100).toFixed(1).replace('.', ',')} m sin columna: el encadenado necesita apoyos cada ${MAX_SPAN / 100} m o menos (o una viga más alta).`); break; }
    }
    const slabbed = !(i === house.levels.length - 1 && house.roof && house.roof.type !== 'flat');
    if (slabbed) {
      for (const r of analyses[i].rooms) {
        const span = Math.min(r.bbox.w, r.bbox.h);
        const needed = Math.ceil(span / 35);
        if (cfg.slabCm < needed) warn(`${r.name || 'Un ambiente'}${where}: con una luz de ${(span / 100).toFixed(1).replace('.', ',')} m la losa de ${cfg.slabCm} cm queda justa; el criterio sugiere al menos ${needed} cm (luz/35).`);
      }
    }
  });
  if (cfg.foundation === 'platea') info('La platea reparte la carga en todo el suelo: conviene sobre suelos blandos. El espesor y la armadura salen del cálculo.');
  info('Pre-dimensionado orientativo (columnas de 20–30 cm, encadenados de 20 × 20, losa y fundación con cuantías típicas). El cálculo, los planos de armadura y las fundaciones los firma un ingeniero/a matriculado/a, con estudio de suelos.');
  return out;
}

function entities(level) {
  const out = [];
  for (const w of level.walls) {
    out.push({ kind: 'poly', layer: 'EST_VIGAS', pts: [[w.x1, w.y1], [w.x2, w.y2]], closed: false });
  }
  for (const c of level.structure.points) {
    const s = COLUMN_TYPES[c.type].size / 2;
    out.push({ kind: 'poly', layer: 'EST_COLUMNAS', pts: [[c.x - s, c.y - s], [c.x + s, c.y - s], [c.x + s, c.y + s], [c.x - s, c.y + s]], closed: true, fill: true, fillColor: [0.2, 0.2, 0.25] },
      { kind: 'text', layer: 'EST_COLUMNAS', x: c.x + s + 4, y: c.y - s - 4, text: ascii(COLUMN_TYPES[c.type].code), size: 6, align: 'l' });
  }
  return out;
}

export const STRUCTURE = {
  ...STRUCTURE_NET,
  check,
  entities,
  compute: (house, analyses) => computeStructure(house, analyses),
  summaryHelp: `Las vigas de encadenado (${BEAM.b} × ${BEAM.h} cm) van sobre todos los muros. Las cantidades usan cuantías típicas: sirven para presupuestar, no para calcular.`,
  actions: [
    { label: 'Sugerir columnas en este nivel', run: (house, level) => { applySuggestedColumns(house, level); } },
    { label: 'Quitar las columnas de este nivel', run: (_house, level) => { level.structure.points = []; } },
  ],
};
