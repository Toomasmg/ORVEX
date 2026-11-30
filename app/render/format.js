// Utilidades de formato para armar SVG como texto.
const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ENTITIES[c]);
export const r1 = (n) => Math.round(n * 10) / 10;
export const fmtM = (cm) => `${(cm / 100).toFixed(2).replace('.', ',')} m`;
export const rect = (r, attrs) => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" ${attrs}/>`;
