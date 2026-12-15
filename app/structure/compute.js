// Cómputo de la estructura: hormigón por elemento, acero y materiales. Todas las cuantías son criterios de ORVEX
// (valores típicos de pre-dimensionado): sirven para presupuestar, no para calcular ni construir.
import { wallLength } from '../house/model.js';
import { analyzeLevel } from '../house/rooms.js';
import { BEAM, COLUMN_TYPES, STRUCT_DEFAULT } from './model.js';
import { BEAM_SIZES, beamLength } from './beams.js';
import { lengthOf } from '../freewalls/geometry.js';

export const REBAR = { columns: 150, beams: 110, slabs: 70, footings: 60, platea: 80 }; // kg de acero por m³ de hormigón
export const STRIP = { w: 40, h: 50 }; // cimiento corrido (cm)
export const FOOTING_H = 30; // zapata aislada (cm)
export const LOAD_PER_LEVEL = 1000; // kg por m² de planta y por nivel (peso propio + uso), criterio de ORVEX
export const MIX = { cementBags: 7, sandM3: 0.5, gravelM3: 0.8 }; // por m³ de hormigón H-21 (bolsas de 50 kg)
const r1 = (v) => Math.round(v * 10) / 10;
const cm3ToM3 = (v) => v / 1e6;

// Lado (cm) de la zapata cuadrada que reparte la carga de una columna sobre el suelo: múltiplo de 5, mínimo 60.
export function footingSide(loadKg, soilKgCm2) {
  return Math.max(60, Math.ceil(Math.sqrt(loadKg / soilKgCm2) / 5) * 5);
}

export function computeStructure(house, analyses = null) {
  const cfg = house.structure ?? STRUCT_DEFAULT;
  const m3 = { columns: 0, beams: 0, slabs: 0, footings: 0 };
  const counts = {};
  let columnCount = 0, beamM = 0, slabM2 = 0, stripM = 0, zapatas = 0;
  const handBeams = { count: 0, m: 0 };
  const lines = [];
  const levelCount = house.levels.length;
  const footprint = [];
  house.levels.forEach((level, i) => {
    const an = analyses?.[i] ?? analyzeLevel(level);
    for (const c of level.structure.points) {
      counts[c.type] = (counts[c.type] ?? 0) + 1;
      columnCount++;
      const s = COLUMN_TYPES[c.type].size;
      m3.columns += cm3ToM3(s * s * level.height);
    }
    for (const len of [...level.walls.map(wallLength), ...(level.freewalls ?? []).map(lengthOf)]) { // encadenado sobre todos los muros
      beamM += len / 100;
      m3.beams += cm3ToM3(BEAM.b * BEAM.h * len);
    }
    for (const v of level.beams ?? []) { // vigas dibujadas a mano
      const s = BEAM_SIZES[v.size], len = beamLength(v);
      handBeams.count++; handBeams.m += len / 100;
      m3.beams += cm3ToM3(s.b * s.h * len);
    }
    const isTop = i === levelCount - 1;
    const roofed = isTop && house.roof && house.roof.type !== 'flat'; // un techo inclinado no lleva losa de hormigón
    if (!roofed) { slabM2 += an.coveredM2; m3.slabs += (an.coveredM2 * cfg.slabCm) / 100; }
    if (i === 0) { footprint.push(an.coveredM2); stripM = (level.walls.reduce((s, w) => s + wallLength(w), 0) + (level.freewalls ?? []).reduce((s, w) => s + lengthOf(w), 0)) / 100; }
  });
  const baseArea = footprint[0] ?? 0;
  const baseCols = house.levels[0].structure.points;
  const perColumn = columnCount ? (baseArea * levelCount * LOAD_PER_LEVEL) / Math.max(baseCols.length, 1) : 0;
  let footing = null;
  if (cfg.foundation === 'platea') {
    m3.footings = (baseArea * 20) / 100; // platea de 20 cm
  } else {
    m3.footings += (stripM * STRIP.w * STRIP.h) / 1e4;
    if (baseCols.length) {
      const side = footingSide(perColumn, cfg.soil);
      zapatas = baseCols.length;
      footing = { side, count: zapatas, loadKg: Math.round(perColumn) };
      m3.footings += zapatas * cm3ToM3(side * side * FOOTING_H);
    }
  }
  const concrete = m3.columns + m3.beams + m3.slabs + m3.footings;
  const steel = m3.columns * REBAR.columns + m3.beams * REBAR.beams + m3.slabs * REBAR.slabs + m3.footings * (cfg.foundation === 'platea' ? REBAR.platea : REBAR.footings);
  const w = 1.05; // 5 % de desperdicio
  if (!concrete) return { counts, m3, concreteM3: 0, steelKg: 0, cementBags: 0, sandM3: 0, gravelM3: 0, columnCount, beamM, slabM2, stripM, footing, lines: [], pipes: [], elbows: 0, tees: 0, unrouted: [] };
  lines.push(`Hormigón total: ${r1(concrete * w)} m³ (columnas ${r1(m3.columns)}, vigas ${r1(m3.beams)}, losas ${r1(m3.slabs)}, fundaciones ${r1(m3.footings)})`);
  lines.push(`Acero: ~${Math.round(steel * w)} kg (cuantías típicas de pre-dimensionado)`);
  lines.push(`Cemento ${Math.ceil(concrete * w * MIX.cementBags)} bolsas · arena ${r1(concrete * w * MIX.sandM3)} m³ · piedra ${r1(concrete * w * MIX.gravelM3)} m³ (H-21)`);
  if (handBeams.count) lines.push(`Vigas dibujadas: ${handBeams.count} (${r1(handBeams.m)} m)`);
  if (footing) lines.push(`Zapatas: ${footing.count} de ${footing.side} × ${footing.side} cm (suelo de ${String(cfg.soil).replace('.', ',')} kg/cm²)`);
  return {
    counts, m3, concreteM3: concrete * w, steelKg: steel * w, cementBags: Math.ceil(concrete * w * MIX.cementBags), sandM3: concrete * w * MIX.sandM3, gravelM3: concrete * w * MIX.gravelM3,
    columnCount, beamM, slabM2, stripM, footing, handBeams, lines, pipes: [], elbows: 0, tees: 0, unrouted: [],
  };
}

