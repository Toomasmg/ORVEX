// Validación de datos que vienen de afuera (localStorage, hash de la URL).
// Regla: nada externo se usa sin pasar por acá.
import { USES, STYLES, PIECES, CORNERS } from './catalog.js';

const FACINGS = ['N', 'E', 'S', 'W'];
const MAX_OPENINGS = 12;
const MAX_PIECES = 40;
const ROOM_CM = [150, 1200];
const OPENING_WIDTH_CM = [50, 400];

const int = (v, [lo, hi]) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= lo && n <= hi ? n : null;
};

function sanitizeOpening(o) {
  const type = o?.type === 'window' ? 'window' : o?.type === 'door' ? 'door' : null;
  const wall = FACINGS.includes(o?.wall) ? o.wall : null;
  const pos = int(o?.pos, [0, ROOM_CM[1]]);
  const width = int(o?.width, OPENING_WIDTH_CM);
  return type && wall && pos != null && width != null ? { type, wall, pos, width } : null;
}

const MIN_NOTCH_CM = 50;
const MIN_LEFT_CM = 100; // el recorte tiene que dejar al menos 1 m de ambiente

// Recorte de esquina de una L; null si no sirve (el ambiente queda rectangular).
function sanitizeNotch(n, w, l) {
  if (!n || !Object.hasOwn(CORNERS, n.corner)) return null;
  const nw = int(n.w, [MIN_NOTCH_CM, ROOM_CM[1]]);
  const nl = int(n.l, [MIN_NOTCH_CM, ROOM_CM[1]]);
  return nw != null && nl != null && nw <= w - MIN_LEFT_CM && nl <= l - MIN_LEFT_CM
    ? { corner: n.corner, w: nw, l: nl }
    : null;
}

export function sanitizeConfig(raw) {
  try {
    const use = USES[raw?.use];
    if (!use) return null;
    const w = int(raw.room?.w, ROOM_CM);
    const l = int(raw.room?.l, ROOM_CM);
    if (w == null || l == null) return null;
    const notch = sanitizeNotch(raw.room?.notch, w, l);
    const extraIds = new Set(use.extras.map((e) => e.id));
    return {
      use: raw.use,
      main: use.main.some((m) => m.id === raw.main) ? raw.main : (use.defMain || use.main[0].id),
      extras: [...new Set(Array.isArray(raw.extras) ? raw.extras : [])].filter((id) => extraIds.has(id)),
      style: STYLES[raw.style] ? raw.style : 'nordico',
      room: notch ? { w, l, notch } : { w, l },
      openings: (Array.isArray(raw.openings) ? raw.openings : []).slice(0, MAX_OPENINGS).map(sanitizeOpening).filter(Boolean),
    };
  } catch {
    return null;
  }
}

// Muebles guardados como { id, cx, cy, facing }; el resto se reconstruye desde el catálogo.
export function sanitizePieces(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, MAX_PIECES).map((p) => {
    const cx = Number(p?.cx), cy = Number(p?.cy);
    const ok = PIECES[p?.id] && Number.isFinite(cx) && Number.isFinite(cy) && Math.abs(cx) <= 3000 && Math.abs(cy) <= 3000;
    return ok ? { id: p.id, cx, cy, facing: FACINGS.includes(p.facing) ? p.facing : 'S' } : null;
  }).filter(Boolean);
}

/* ---------- Archivo de proyecto (.orvex) ---------- */

const PROJECT_FORMAT = 'orvex-project';
const PROJECT_VERSION = 1;
const MAX_VARIANTS = 3;
const clip = (v, max) => String(v ?? '').slice(0, max);

// Deja un proyecto (de localStorage o de un archivo) en forma segura, o null si no sirve.
export function sanitizeProject(raw) {
  const cfg = sanitizeConfig(raw?.cfg);
  if (!cfg) return null;
  const variants = (Array.isArray(raw.variants) ? raw.variants : []).slice(0, MAX_VARIANTS).map((v) => ({
    label: clip(v?.label || 'Propuesta', 30),
    title: clip(v?.title, 80),
    edited: !!v?.edited,
    pieces: sanitizePieces(v?.pieces),
    orig: sanitizePieces(v?.orig),
  })).filter((v) => v.pieces.length || v.orig.length);
  const current = Math.min(Math.max(Math.trunc(Number(raw.current)) || 0, 0), Math.max(variants.length - 1, 0));
  const savedAt = Number.isFinite(Number(raw.savedAt)) ? Number(raw.savedAt) : Date.now();
  return { name: clip(raw.name || 'Sin nombre', 60), savedAt, cfg, current, variants };
}

export const projectToFileText = (project) => JSON.stringify({ format: PROJECT_FORMAT, version: PROJECT_VERSION, project }, null, 2);

export function projectFromFileText(text) {
  try {
    const data = JSON.parse(text);
    return data?.format === PROJECT_FORMAT && data?.version === PROJECT_VERSION ? sanitizeProject(data.project) : null;
  } catch {
    return null;
  }
}

/* ---------- Enlace compartible ---------- */

export function encodeCfg(cfg) {
  let bin = '';
  new TextEncoder().encode(JSON.stringify(cfg)).forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeCfg(str) {
  try {
    const b64 = str.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
    return sanitizeConfig(JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)))));
  } catch {
    return null;
  }
}
