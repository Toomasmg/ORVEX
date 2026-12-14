// Plano de fondo para calcar (una imagen escaneada o un DXF): uno por nivel, con posición, escala y transparencia.
// La casa guarda solo { assetId, x, y, scale… }; el contenido está en assets.js.
import { registerLevelExtension } from '../house/model.js';
import { isAssetId } from './assets.js';

export const KEY = 'underlay';

registerLevelExtension({
  key: KEY,
  empty: () => null,
  sanitize(raw, { num }) {
    if (!raw || typeof raw !== 'object' || !isAssetId(raw.assetId)) return null;
    const scale = Number(raw.scale), opacity = Number(raw.opacity);
    const w = Number(raw.srcW), h = Number(raw.srcH);
    const x = num(raw.x, -50000, 50000), y = num(raw.y, -50000, 50000);
    if (!(scale >= 0.001 && scale <= 5000) || !(w > 0 && h > 0) || x == null || y == null) return null;
    return {
      assetId: raw.assetId, kind: raw.kind === 'dxf' ? 'dxf' : 'image', name: String(raw.name ?? '').slice(0, 60),
      x, y, scale, srcW: w, srcH: h, opacity: opacity >= 0.1 && opacity <= 1 ? Math.round(opacity * 20) / 20 : 0.5, locked: raw.locked === true,
    };
  },
});

/** Rectángulo que ocupa el fondo en el plano (cm). */
export const underlayRect = (u) => ({ x: u.x, y: u.y, w: u.srcW * u.scale, h: u.srcH * u.scale });

/** Pone un fondo nuevo, de 10 m de ancho al principio (se calibra después). */
export function setUnderlay(level, { assetId, kind, name, srcW, srcH, scale = null, x = 0, y = 0 }) {
  level[KEY] = { assetId, kind, name: String(name).slice(0, 60), x, y, scale: scale ?? 1000 / srcW, srcW, srcH, opacity: 0.5, locked: false };
  return level[KEY];
}

export function patchUnderlay(level, patch) {
  const u = level[KEY];
  if (!u) return false;
  if ('scale' in patch && !(patch.scale >= 0.001 && patch.scale <= 5000)) return false;
  if ('opacity' in patch) patch = { ...patch, opacity: Math.min(1, Math.max(0.1, Math.round(patch.opacity * 20) / 20)) };
  Object.assign(u, patch);
  return true;
}

export const removeUnderlay = (level) => { level[KEY] = null; };

/**
 * Calibra la escala: `p1` y `p2` son dos puntos del PLANO (cm) que, sobre el dibujo, están a `realCm` de distancia en la realidad.
 * El punto `p1` queda quieto. Devuelve false si los puntos coinciden o la distancia no es válida.
 */
export function calibrate(level, p1, p2, realCm) {
  const u = level[KEY];
  const measured = Math.hypot(p2.x - p1.x, p2.y - p1.y);
  if (!u || !(measured > 1) || !(realCm > 1)) return false;
  const k = realCm / measured;
  if (!(u.scale * k >= 0.001 && u.scale * k <= 5000)) return false;
  u.x = Math.round(p1.x + (u.x - p1.x) * k);
  u.y = Math.round(p1.y + (u.y - p1.y) * k);
  u.scale *= k;
  return true;
}

const r1 = (n) => Math.round(n * 10) / 10;

/** Dibujo del fondo en el editor (no se puede tocar con el puntero: solo se mueve con su herramienta). */
export function underlaySvg(u, asset, px) {
  if (!u) return '';
  const r = underlayRect(u);
  if (!asset) return `<g pointer-events="none"><rect x="${r.x}" y="${r.y}" width="${r1(r.w)}" height="${r1(r.h)}" fill="none" stroke="#dc2626" stroke-dasharray="${r1(px * 6)}" stroke-width="${r1(px * 1.5)}"/></g>`;
  if (asset.kind === 'image') {
    return `<image href="${asset.src}" x="${r.x}" y="${r.y}" width="${r1(r.w)}" height="${r1(r.h)}" opacity="${u.opacity}" preserveAspectRatio="none" pointer-events="none"/>`;
  }
  const d = asset.segs.map(([a, b, c, e]) => `M${r1(u.x + a * u.scale)} ${r1(u.y + b * u.scale)}L${r1(u.x + c * u.scale)} ${r1(u.y + e * u.scale)}`).join('');
  return `<path d="${d}" fill="none" stroke="#64748b" stroke-width="${r1(px * 1.1)}" opacity="${Math.max(0.35, u.opacity)}" pointer-events="none"/>`;
}
