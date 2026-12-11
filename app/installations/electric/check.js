// Verificaciones orientativas de la instalación eléctrica. Cada aviso dice si viene de la reglamentación (AEA 90364)
// o es un criterio de ORVEX. Las cifras de la norma deben confirmarse con el texto oficial vigente.
import { KEY, POINT_TYPES, CIRCUIT_KINDS } from './model.js';

// Grados de electrificación de viviendas por superficie (AEA 90364-7-771, edición 2006; 770 en la edición 2016).
export const GRADES = [
  { name: 'Mínimo', maxM2: 60, minCircuits: 2 },
  { name: 'Medio', maxM2: 130, minCircuits: 3 },
  { name: 'Elevado', maxM2: 200, minCircuits: 5 },
  { name: 'Superior', maxM2: Infinity, minCircuits: null },
];
const M2_PER_LIGHT_LIVING = 18; // sala de estar y comedor: una boca de luz cada 18 m² o fracción (grado Mínimo)
const LIVING = /living|estar|comedor|sala/i;
const BATH = /ba[ñn]o|toilette|lavadero/i;

export const gradeFor = (m2) => GRADES.find((g) => m2 <= g.maxM2);

// `analyses`: resultado de analyzeLevel de cada nivel, en el mismo orden.
export function checkElectric(house, analyses) {
  const out = [];
  const warn = (text, source = 'criterio') => out.push({ severity: 'warn', text, source });
  const info = (text, source = 'criterio') => out.push({ severity: 'info', text, source });
  const covered = analyses.reduce((s, a) => s + a.coveredM2, 0);
  const total = house.levels.reduce((s, l) => s + l[KEY].points.length, 0);
  if (!total) return [{ severity: 'info', text: 'Todavía no hay puntos eléctricos. Empezá poniendo el tablero y las bocas de luz.', source: 'criterio' }];

  const grade = gradeFor(covered);
  const general = house.levels.flatMap((l) => l[KEY].circuits).filter((c) => c.kind !== 'especial').length;
  info(`Superficie cubierta ${covered.toFixed(0)} m²: grado de electrificación ${grade.name}.`, 'AEA');
  if (grade.minCircuits && general < grade.minCircuits) {
    warn(`El grado ${grade.name} pide al menos ${grade.minCircuits} circuitos de uso general (iluminación y tomas) y hay ${general}.`, 'AEA');
  }
  if (!grade.minCircuits) info('Para más de 200 m² consultá el grado Superior en el reglamento.', 'AEA');

  house.levels.forEach((level, i) => {
    const e = level[KEY];
    const where = house.levels.length > 1 ? ` (${level.name})` : '';
    if (e.points.length && !e.points.some((p) => p.type === 'tablero')) warn(`Falta el tablero${where}: sin él no se puede calcular el recorrido.`);
    for (const c of e.circuits) {
      const n = e.points.filter((p) => p.circuit === c.id).length;
      if (n > CIRCUIT_KINDS[c.kind].max) warn(`${c.name}${where} tiene ${n} puntos; ORVEX recomienda hasta ${CIRCUIT_KINDS[c.kind].max}.`);
    }
    for (const room of analyses[i].rooms) {
      const inside = e.points.filter((p) => roomOfPoint(level, analyses[i], p)?.zone === room.zone);
      const label = `${room.name || 'Un ambiente sin nombre'}${where}`;
      const lights = inside.filter((p) => p.type === 'luz').length;
      const sockets = inside.filter((p) => p.type === 'toma' || p.type === 'toma20').length;
      if (!lights) warn(`${label} no tiene boca de luz.`);
      else if (LIVING.test(room.name) && lights < Math.ceil(room.area / M2_PER_LIGHT_LIVING)) {
        warn(`${label}: la norma pide una boca de luz cada ${M2_PER_LIGHT_LIVING} m² o fracción (necesita ${Math.ceil(room.area / M2_PER_LIGHT_LIVING)}).`, 'AEA');
      }
      if (!sockets && !BATH.test(room.name)) warn(`${label} no tiene tomacorrientes.`);
      if (room.area > 4 && lights && !inside.some((p) => p.type === 'llave')) warn(`${label} tiene luz pero ninguna llave que la encienda.`);
    }
  });
  info('Toda la instalación necesita disyuntor diferencial, protección termomagnética por circuito y puesta a tierra: lo define y firma un electricista matriculado.', 'AEA');
  return out;
}

// Ambiente al que pertenece un punto. Las llaves y tomas están sobre la cara de un muro: el ambiente es el que queda
// del lado opuesto al eje del muro, así que se mira unos centímetros hacia ese lado.
function roomOfPoint(level, analysis, p) {
  if (POINT_TYPES[p.type].height == null) return analysis.roomAt(p.x, p.y);
  for (const w of level.walls) {
    const half = w.thick / 2;
    const horiz = w.y1 === w.y2;
    const across = horiz ? p.y : p.x, center = horiz ? w.y1 : w.x1, along = horiz ? p.x : p.y;
    const [a, b] = horiz ? [w.x1, w.x2] : [w.y1, w.y2];
    if (Math.abs(Math.abs(across - center) - half) > 1 || along < a - half || along > b + half) continue;
    const dir = across < center ? -1 : 1;
    const probe = across + dir * 8;
    return horiz ? analysis.roomAt(p.x, probe) : analysis.roomAt(probe, p.y);
  }
  return analysis.roomAt(p.x, p.y);
}
