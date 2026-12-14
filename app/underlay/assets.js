// Contenido pesado de los planos de fondo (la imagen o las líneas del DXF). Vive FUERA de la casa para no inflar el
// historial de deshacer: la casa solo guarda una referencia (`assetId`). Se guarda en localStorage y viaja dentro del archivo.

const PREFIX = 'orvex.asset.v1.';
const MAX_IMAGE_CHARS = 2_500_000; // ~1,8 MB de imagen
const MAX_SEGS = 40_000;
const memory = new Map();

export const isAssetId = (id) => typeof id === 'string' && /^[a-z0-9]{4,24}$/.test(id);
export const newAssetId = () => `a${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;

const finite = (v) => Number.isFinite(v) && Math.abs(v) < 1e9;

/** Deja un contenido en forma segura, o null si no sirve. */
export function sanitizeAsset(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const w = Number(raw.w), h = Number(raw.h);
  if (!(w > 0 && h > 0 && finite(w) && finite(h))) return null;
  if (raw.kind === 'image') {
    const src = String(raw.src ?? '');
    return /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(src) && src.length <= MAX_IMAGE_CHARS ? { kind: 'image', src, w, h } : null;
  }
  if (raw.kind === 'dxf') {
    if (!Array.isArray(raw.segs)) return null;
    const segs = [];
    for (const s of raw.segs.slice(0, MAX_SEGS)) {
      if (Array.isArray(s) && s.length === 4 && s.every((n) => typeof n === 'number' && finite(n))) segs.push(s);
    }
    return segs.length ? { kind: 'dxf', segs, w, h } : null;
  }
  return null;
}

export function putAsset(id, asset) {
  const clean = sanitizeAsset(asset);
  if (!isAssetId(id) || !clean) return false;
  memory.set(id, clean);
  try { localStorage.setItem(PREFIX + id, JSON.stringify(clean)); } catch { return 'memory'; } // sin lugar en disco: dura mientras la app está abierta
  return true;
}

export function getAsset(id) {
  if (memory.has(id)) return memory.get(id);
  try {
    const clean = sanitizeAsset(JSON.parse(localStorage.getItem(PREFIX + id)));
    if (clean) memory.set(id, clean);
    return clean ?? null;
  } catch { return null; }
}

/** Referencias a contenidos que usa una casa. */
export const assetIdsOf = (house) => house.levels.map((l) => l.underlay?.assetId).filter(Boolean);

/** Contenidos de una casa listos para ir dentro del archivo: { id: asset }. */
export function bundleAssets(house) {
  const out = {};
  for (const id of assetIdsOf(house)) { const a = getAsset(id); if (a) out[id] = a; }
  return out;
}

/** Guarda los contenidos que trae un archivo abierto. Devuelve cuántos quedaron. */
export function restoreAssets(bundle) {
  let n = 0;
  if (bundle && typeof bundle === 'object') for (const [id, raw] of Object.entries(bundle).slice(0, 12)) if (putAsset(id, raw)) n++;
  return n;
}

/** Borra del disco los contenidos que ninguna casa usa (se llama al abrir la app). */
export function pruneAssets(house) {
  const keep = new Set(assetIdsOf(house));
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k?.startsWith(PREFIX) && !keep.has(k.slice(PREFIX.length))) localStorage.removeItem(k);
    }
  } catch { /* nada que limpiar */ }
}
