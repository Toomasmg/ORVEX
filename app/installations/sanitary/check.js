// Verificaciones orientativas de la instalación sanitaria. Todas son criterios de ORVEX: las reglas reales
// (diámetros, pendientes, ventilaciones, distancias a la cámara) las fija el reglamento de la prestadora y del municipio.
import { KEY, POINT_TYPES, wallFaceNormal } from './model.js';
import { routeNet } from './route.js';

const BATH = /ba[ñn]o|toilette/i;
const KITCHEN = /cocina/i;
const LAUNDRY = /lavadero/i;
export const SLOPE_CM_PER_M = 1.7; // 1:60 para 110 mm (ex-OSN); criterio, verificar con la prestadora local
const LONG_RUN_CM = 1200;

// Ambiente al que pertenece un artefacto: el que queda del lado del interior si está sobre la cara de un muro.
function roomOf(level, analysis, p) {
  const n = wallFaceNormal(level, p);
  return n ? analysis.roomAt(p.x + n[0] * 20, p.y + n[1] * 20) : analysis.roomAt(p.x, p.y);
}

export function checkSanitary(house, analyses) {
  const out = [];
  const warn = (text) => out.push({ severity: 'warn', text, source: 'criterio' });
  const info = (text) => out.push({ severity: 'info', text, source: 'criterio' });
  const total = house.levels.reduce((s, l) => s + l[KEY].points.length, 0);
  if (!total) return [{ severity: 'info', text: 'Todavía no hay artefactos. Empezá con la entrada de agua, la cámara de desagüe y los artefactos de cada baño.', source: 'criterio' }];

  house.levels.forEach((level, i) => {
    const pts = level[KEY].points;
    const where = house.levels.length > 1 ? ` (${level.name})` : '';
    const has = (t) => pts.some((p) => p.type === t);
    const needs = (net) => pts.some((p) => POINT_TYPES[p.type].role === 'fixture' && POINT_TYPES[p.type].nets.includes(net));
    if (needs('fria') && !has('entrada')) warn(`Falta la entrada de agua${where}: sin ella no se puede trazar el agua fría.`);
    if (needs('caliente') && !has('calentador')) warn(`Hay artefactos con agua caliente pero no hay calefón ni termotanque${where}.`);
    if (needs('cloaca') && !has('camara')) warn(`Falta la cámara o columna de desagüe${where}: sin ella no se puede trazar la cloaca.`);

    const cloaca = routeNet(level, 'cloaca');
    for (const seg of cloaca.segments) {
      if (seg.run > LONG_RUN_CM) {
        warn(`${POINT_TYPES[seg.to.type].label}${where} está a ${(seg.run / 100).toFixed(1).replace('.', ',')} m de la cámara: necesita unos ${Math.ceil((seg.run / 100) * SLOPE_CM_PER_M)} cm de caída; evaluá una cámara intermedia.`);
      }
    }
    for (const room of analyses[i].rooms) {
      const inside = pts.filter((p) => roomOf(level, analyses[i], p)?.zone === room.zone).map((p) => p.type);
      const label = `${room.name || 'Un ambiente sin nombre'}${where}`;
      if (BATH.test(room.name)) {
        const missing = [];
        if (!inside.includes('inodoro')) missing.push('inodoro');
        if (!inside.includes('lavatorio')) missing.push('lavatorio');
        if (!inside.includes('ducha') && !inside.includes('banera')) missing.push('ducha o bañera');
        if (missing.length) warn(`${label} no tiene ${missing.join(', ')}.`);
      } else if (KITCHEN.test(room.name) && !inside.includes('pileta')) warn(`${label} no tiene pileta.`);
      else if (LAUNDRY.test(room.name) && !inside.some((t) => t === 'lavadero' || t === 'lavarropas')) warn(`${label} no tiene pileta de lavadero ni lavarropas.`);
    }
  });
  if (house.levels.length > 1 && house.levels.some((l) => l[KEY].points.some((p) => POINT_TYPES[p.type].role === 'fixture'))) {
    info('Entre plantas los desagües y el agua suben o bajan por columnas: en cada planta marcá dónde llegan con la cámara/columna y la entrada de agua.');
  }
  info('Cada artefacto lleva sifón y ventilación; los desagües van con pendiente continua. El proyecto lo firma un profesional matriculado y lo aprueba la prestadora.');
  info('El gas no se proyecta en ORVEX: lo diseña y habilita un gasista matriculado.');
  return out;
}
