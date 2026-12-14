// Techo de la casa: tipo, pendiente, alero y dirección. Se apoya sobre el último nivel.
import { registerHouseExtension } from '../house/model.js';

export const ROOF_TYPES = { flat: 'Plano (terraza)', shed: 'Un agua', gable: 'Dos aguas', hip: 'Cuatro aguas' };
export const ROOF_DEFAULT = { type: 'gable', pitch: 30, overhang: 40, axis: 'auto', high: 'N' };
const AXES = ['auto', 'x', 'y'];
const HIGH = ['N', 'S', 'E', 'W'];

const int = (v, lo, hi) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= lo && n <= hi ? n : null;
};

export function sanitizeRoof(raw) {
  if (!raw || typeof raw !== 'object' || !(raw.type in ROOF_TYPES)) return null;
  return {
    type: raw.type,
    pitch: int(raw.pitch, 0, 150) ?? ROOF_DEFAULT.pitch, // % (30 % ≈ 17°)
    overhang: int(raw.overhang, 0, 150) ?? ROOF_DEFAULT.overhang,
    axis: AXES.includes(raw.axis) ? raw.axis : 'auto', // dirección de la cumbrera
    high: HIGH.includes(raw.high) ? raw.high : 'N', // lado alto del techo a un agua
  };
}

registerHouseExtension({ key: 'roof', empty: () => null, sanitize: (raw) => sanitizeRoof(raw) });

export function setRoof(house, patch) {
  const next = sanitizeRoof({ ...ROOF_DEFAULT, ...(house.roof ?? {}), ...patch });
  if (!next) return false;
  house.roof = next;
  return true;
}

export const removeRoof = (house) => { house.roof = null; };
