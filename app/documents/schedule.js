// Planilla de aberturas (puertas y ventanas): una fila por abertura y un resumen por medida. Sin DOM.
import { fmtM } from '../units.js';
import { buildLayout } from '../house/layout.js';

/**
 * Devuelve `{ rows: [{ level, tag, type, width, h, sill, where }], summary: [{ type, width, h, sill, count, tags }] }`.
 *   `where` dice sobre qué eje está y a qué distancia del eje de referencia (el mismo dato del plano de replanteo).
 */
export function openingSchedule(house) {
  const rows = [];
  house.levels.forEach((level) => {
    for (const o of buildLayout(level).openings) {
      rows.push({
        level: level.name, tag: o.tag, type: o.type, width: o.width, h: o.h, sill: o.sill,
        where: o.free ? `muro ${o.free}, a ${fmtM(o.fromStart)} de su inicio` : `eje ${o.axis}${o.ref ? `, a ${fmtM(o.fromRef ?? 0)} del eje ${o.ref}` : ''}`,
      });
    }
  });
  const groups = new Map();
  for (const r of rows) {
    const key = `${r.type}:${r.width}x${r.h}:${r.sill}`;
    const g = groups.get(key) ?? { type: r.type, width: r.width, h: r.h, sill: r.sill, count: 0, tags: [] };
    g.count++; g.tags.push(`${r.level === house.levels[0].name ? '' : `${r.level} `}${r.tag}`.trim());
    groups.set(key, g);
  }
  const summary = [...groups.values()].sort((a, b) => a.type.localeCompare(b.type) || a.width - b.width || a.h - b.h);
  return { rows, summary };
}

export const typeName = (t) => (t === 'door' ? 'Puerta' : 'Ventana');

export function scheduleToCsv({ rows }) {
  const cell = (v) => `"${String(v).replace(/"/g, '""')}"`;
  const num = (cm) => String(cm / 100).replace('.', ',');
  const lines = [['Nivel', 'Marca', 'Tipo', 'Ancho (m)', 'Alto (m)', 'Antepecho (m)', 'Ubicacion'].map(cell).join(';')];
  for (const r of rows) lines.push([cell(r.level), cell(r.tag), cell(typeName(r.type)), num(r.width), num(r.h), num(r.sill), cell(r.where)].join(';'));
  return `﻿${lines.join('\r\n')}\r\n`;
}
