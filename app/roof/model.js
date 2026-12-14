// Techo de la casa: tipo, pendiente, alero y dirección. Se apoya sobre el último nivel.
import { registerHouseExtension } from '../house/model.js';

export const ROOF_TYPES = { flat: 'Plano (terraza)', shed: 'Un agua', gable: 'Dos aguas', gambrel: 'Dos aguas quebrado (mansarda)', hip: 'Cuatro aguas' };
export const ROOF_DEFAULT = { type: 'gable', pitch: 30, overhang: 40, overhangEnd: null, axis: 'auto', high: 'N', pitch2: 15, breakAt: 40, dormers: [] };
export const MAX_DORMERS = 8;
export const DORMER_SIDES = ['A', 'B']; // A = lado de menor coordenada (norte u oeste), B = el opuesto
const AXES = ['auto', 'x', 'y'];
const HIGH = ['N', 'S', 'E', 'W'];

const int = (v, lo, hi) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= lo && n <= hi ? n : null;
};

function sanitizeDormers(raw) {
  const out = [];
  for (const d of (Array.isArray(raw) ? raw : []).slice(0, MAX_DORMERS)) {
    const pos = int(d?.pos, 5, 95), width = int(d?.width, 60, 300);
    if (pos == null || width == null || !DORMER_SIDES.includes(d?.side)) continue;
    out.push({ side: d.side, pos, width }); // pos = % a lo largo de la cumbrera
  }
  return out;
}

export function sanitizeRoof(raw) {
  if (!raw || typeof raw !== 'object' || !(raw.type in ROOF_TYPES)) return null;
  return {
    type: raw.type,
    pitch: int(raw.pitch, 0, 150) ?? ROOF_DEFAULT.pitch, // % (30 % ≈ 17°)
    overhang: int(raw.overhang, 0, 150) ?? ROOF_DEFAULT.overhang,
    axis: AXES.includes(raw.axis) ? raw.axis : 'auto', // dirección de la cumbrera
    high: HIGH.includes(raw.high) ? raw.high : 'N', // lado alto del techo a un agua
    overhangEnd: raw.overhangEnd == null || raw.overhangEnd === '' ? null : int(raw.overhangEnd, 0, 150), // alero de los frentes (hastiales); null = el mismo que el lateral
    pitch2: int(raw.pitch2, 0, 150) ?? ROOF_DEFAULT.pitch2, // tramo alto del techo quebrado (%)
    breakAt: int(raw.breakAt, 15, 85) ?? ROOF_DEFAULT.breakAt, // dónde quiebra: % de la mitad del ancho, contado desde el alero
    dormers: sanitizeDormers(raw.dormers),
  };
}

registerHouseExtension({ key: 'roof', empty: () => null, sanitize: (raw) => sanitizeRoof(raw) });

export function setRoof(house, patch) {
  const next = sanitizeRoof({ ...ROOF_DEFAULT, ...(house.roof ?? {}), ...patch });
  if (!next) return false;
  house.roof = next;
  return true;
}

export function addDormer(house, dormer) {
  if (!house.roof) return false;
  const next = sanitizeRoof({ ...house.roof, dormers: [...house.roof.dormers, { side: 'A', pos: 50, width: 120, ...dormer }] });
  if (!next || next.dormers.length === house.roof.dormers.length) return false;
  house.roof = next;
  return true;
}

export function removeDormer(house, index) {
  if (!house.roof) return false;
  house.roof = { ...house.roof, dormers: house.roof.dormers.filter((_, i) => i !== index) };
  return true;
}

export const removeRoof = (house) => { house.roof = null; };
