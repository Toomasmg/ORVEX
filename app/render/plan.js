// Arma el plano completo como SVG autónomo (solo atributos de presentación, sin CSS externo).
import { STYLES } from '../catalog.js';
import { esc, r1, fmtM, rect } from './format.js';
import { INK, WALL, SOFT, PAPER } from './theme.js';
import { furnitureSvg, zoneSvg } from './furniture.js';
import { openingSvg } from './openings.js';
import { roomVoids, areaOf } from '../engine/geometry.js';

const T = 14; // grosor de muro dibujado

function wallsSvg(W, L) {
  const a = `fill="${WALL}"`;
  return [
    rect({ x: -T, y: -T, w: W + 2 * T, h: T }, a),
    rect({ x: -T, y: L, w: W + 2 * T, h: T }, a),
    rect({ x: -T, y: -T, w: T, h: L + 2 * T }, a),
    rect({ x: W, y: -T, w: T, h: L + 2 * T }, a),
  ].join('');
}

function dimensionsSvg(W, L, fs) {
  const dim = `stroke="${SOFT}" stroke-width="1"`;
  const dy = -T - 34, dx = -T - 34;
  const size = r1(fs * 1.05);
  return `<g ${dim}><line x1="0" y1="${dy}" x2="${W}" y2="${dy}"/><line x1="0" y1="${dy - 6}" x2="0" y2="${dy + 6}"/><line x1="${W}" y1="${dy - 6}" x2="${W}" y2="${dy + 6}"/>`
    + `<line x1="${dx}" y1="0" x2="${dx}" y2="${L}"/><line x1="${dx - 6}" y1="0" x2="${dx + 6}" y2="0"/><line x1="${dx - 6}" y1="${L}" x2="${dx + 6}" y2="${L}"/></g>`
    + `<text x="${W / 2}" y="${dy - 9}" text-anchor="middle" font-size="${size}" fill="${SOFT}">${fmtM(W)}</text>`
    + `<text transform="rotate(-90 ${dx - 9} ${L / 2})" x="${dx - 9}" y="${L / 2}" text-anchor="middle" font-size="${size}" fill="${SOFT}">${fmtM(L)}</text>`;
}

// Lo que no es ambiente (recorte de una L, columnas) se dibuja como masa de muro.
function voidsSvg(room) {
  return roomVoids(room)
    .map((v) => `<g><title>${v.kind === 'columna' ? 'Columna' : 'Recorte'} de ${fmtM(v.w)} × ${fmtM(v.h)}</title>${rect(v, `fill="${WALL}" stroke="${WALL}" stroke-width="1"`)}</g>`)
    .join('');
}

function footerSvg(room, fs) {
  const { w: W, l: L } = room;
  const sy = L + T + 44;
  const area = (areaOf(room) / 10000).toFixed(1).replace('.', ',');
  return `<g stroke="${INK}" stroke-width="2"><line x1="0" y1="${sy}" x2="100" y2="${sy}"/><line x1="0" y1="${sy - 5}" x2="0" y2="${sy + 5}"/><line x1="100" y1="${sy - 5}" x2="100" y2="${sy + 5}"/></g>`
    + `<text x="110" y="${sy + fs * 0.35}" font-size="${r1(fs)}" fill="${INK}">1 m</text>`
    + `<text x="${W}" y="${sy + fs * 0.35}" text-anchor="end" font-size="${r1(fs)}" fill="${INK}" font-weight="600">${area} m²</text>`
    + `<text x="0" y="${sy + fs * 2.2}" font-size="${r1(fs * 0.8)}" fill="${SOFT}">Esquema orientativo. No apto para obra ni trámites; consultá a un profesional matriculado.</text>`;
}

export function renderPlan({ room, openings, variant, styleId, edit = null }) {
  const st = STYLES[styleId] || STYLES.nordico;
  const W = room.w, L = room.l;
  const fs = Math.max(9, Math.min(20, Math.max(W, L) / 34));
  const vx = -110, vy = -100, vw = W + 170, vh = L + 215;

  const parts = [
    `<rect x="${vx}" y="${vy}" width="${vw}" height="${vh}" fill="${PAPER}"/>`,
    `<rect x="0" y="0" width="${W}" height="${L}" fill="${st.floor}"/>`,
    voidsSvg(room),
    variant.placed.map(zoneSvg).join(''), // las zonas de uso van debajo de los muebles
    variant.placed.map((p, i) => furnitureSvg(p, i, st, fs, edit)).join(''),
    wallsSvg(W, L),
    openings.map((o) => openingSvg(o, W, L, T, st.floor)).join(''),
    dimensionsSvg(W, L, fs),
    footerSvg(room, fs),
  ];

  const shape = room.notch ? ' con forma de L' : '';
  const aria = `Plano de ${fmtM(W)} por ${fmtM(L)}${shape} con ${variant.placed.length} muebles. ${variant.title}.`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vx} ${vy} ${vw} ${vh}" width="${vw}" height="${vh}" font-family="system-ui, 'Segoe UI', Roboto, Arial, sans-serif" role="img" aria-label="${esc(aria)}"><title>${esc(variant.label)} · ${esc(variant.title)}</title>${parts.join('')}</svg>`;
}
