// Verificación de la casa dentro del terreno: que entre, que respete los retiros y los índices (FOS/FOT) que cargó el usuario.
import { fmtM } from '../units.js';
import { houseBounds, sideSetbacks, SIDES, SIDE_NAME } from './model.js';

export const SLOPE_WARN = 15; // % a partir del cual el terreno ya pide un estudio de suelos y contención (criterio de ORVEX)

/**
 * Movimiento de suelo para apoyar la casa en una plataforma horizontal a la altura del centro de la huella.
 * El terreno se supone un plano inclinado: la mitad alta se excava y la baja se rellena (cm→m³).
 * Devuelve { cutM3, fillM3, dropM, wallM } (dropM = desnivel entre el lado alto y el bajo de la casa; wallM = alto de contención), o null.
 */
export function earthworks(house) {
  const slope = house.lot?.slope, b = houseBounds(house);
  if (!slope || !b) return null;
  const along = slope.high === 'N' || slope.high === 'S' ? b.h : b.w; // largo de la casa en el sentido de la pendiente
  const across = slope.high === 'N' || slope.high === 'S' ? b.w : b.h;
  const s = slope.pct / 100;
  const half = (s * along) / 2; // cm de corte (o relleno) en el borde
  const vol = (across * along * half) / 4 / 1e6; // cuña: ancho × (largo/2) × alto/2, en m³
  return { cutM3: vol, fillM3: vol, dropM: (s * along) / 100, wallM: half / 100 };
}

const fmt = fmtM;
const m2 = (v) => `${v.toFixed(1).replace('.', ',')} m²`;
const pct = (v) => `${v.toFixed(1).replace('.', ',')} %`;

/** Distancia desde la casa hasta cada límite del lote (negativa si se sale). null sin lote o sin casa. */
export function siteDistances(house) {
  const lot = house.lot, b = houseBounds(house);
  if (!lot || !b) return null;
  return { N: b.y - lot.y, S: lot.y + lot.h - (b.y + b.h), W: b.x - lot.x, E: lot.x + lot.w - (b.x + b.w), bounds: b };
}

// Área de la unión de rectángulos (los de varios niveles se pisan).
export function unionArea(rects) {
  const xs = [...new Set(rects.flatMap((r) => [r.x, r.x + r.w]))].sort((a, b) => a - b);
  let area = 0;
  for (let i = 0; i < xs.length - 1; i++) {
    const spans = rects.filter((r) => r.x < xs[i + 1] && r.x + r.w > xs[i]).map((r) => [r.y, r.y + r.h]).sort((a, b) => a[0] - b[0]);
    let end = -Infinity, len = 0;
    for (const [a, b] of spans) {
      if (b <= end) continue;
      len += b - Math.max(a, end);
      end = b;
    }
    area += len * (xs[i + 1] - xs[i]);
  }
  return area / 1e4;
}

/**
 * @param analyses  análisis de cada nivel (analyzeLevel)
 * @returns null sin terreno; si no, { lotM2, occupiedM2, coveredM2, fos, fot, distances, checks[] } con fos en % y fot como veces el lote.
 */
export function checkSite(house, analyses) {
  const lot = house.lot;
  if (!lot) return null;
  const lotM2 = (lot.w * lot.h) / 1e4;
  const rects = analyses.flatMap((a) => a.footprint);
  const base = { lotM2, occupiedM2: 0, coveredM2: 0, fos: 0, fot: 0, distances: null };
  if (!rects.length) return { ...base, checks: [{ severity: 'info', text: 'Dibujá la casa para ver cómo queda dentro del terreno.' }] };
  const occupiedM2 = unionArea(rects);
  const coveredM2 = analyses.reduce((s, a) => s + a.coveredM2, 0);
  const fos = (occupiedM2 / lotM2) * 100, fot = coveredM2 / lotM2;
  const distances = siteDistances(house);
  const sb = sideSetbacks(lot);
  const checks = [];
  for (const side of SIDES) {
    const d = distances[side];
    if (d < 0) checks.push({ severity: 'error', text: `La casa se sale del terreno por el lado ${SIDE_NAME[side]} (${fmt(-d)}).` });
    else if (d < sb[side]) checks.push({ severity: 'warn', text: `Lado ${SIDE_NAME[side]}: la casa queda a ${fmt(d)} del límite y el retiro es de ${fmt(sb[side])} (invade ${fmt(sb[side] - d)}).` });
  }
  if (lot.maxFos != null && fos > lot.maxFos) checks.push({ severity: 'warn', text: `Ocupación del suelo (FOS) ${pct(fos)}: pasa el máximo de ${pct(lot.maxFos)}.` });
  if (lot.maxFot != null && fot > lot.maxFot) checks.push({ severity: 'warn', text: `Superficie total (FOT) ${fot.toFixed(2).replace('.', ',')}: pasa el máximo de ${lot.maxFot.toFixed(2).replace('.', ',')}.` });
  if (!checks.length) checks.push({ severity: 'ok', text: 'La casa entra en el terreno y respeta los retiros cargados.' });
  const ew = earthworks(house);
  if (ew) {
    checks.push({ severity: 'info', text: `Terreno con pendiente de ${pct(lot.slope.pct)} (sube hacia el ${SIDE_NAME[lot.slope.high]}): la casa tiene ${fmt(Math.round(ew.dropM * 100))} de desnivel; con la plataforma a nivel del centro se mueven unos ${ew.cutM3.toFixed(1).replace('.', ',')} m³ de excavación y otros tantos de relleno.` });
    if (lot.slope.pct >= SLOPE_WARN) checks.push({ severity: 'warn', text: `Con ${pct(lot.slope.pct)} de pendiente conviene un estudio de suelos y un muro de contención de unos ${fmt(Math.round(ew.wallM * 100))} del lado alto; considerá escalonar la casa por niveles.` });
  }
  checks.push({ severity: 'info', text: `Terreno ${m2(lotM2)} · ocupado ${m2(occupiedM2)} (FOS ${pct(fos)}) · construido ${m2(coveredM2)} (FOT ${fot.toFixed(2).replace('.', ',')}).` });
  return { lotM2, occupiedM2, coveredM2, fos, fot, distances, checks };
}
