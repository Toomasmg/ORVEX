// Dibujo de muebles: cuerpo, detalles (respaldos, almohadas, sillas), etiqueta y zona de uso.
import { rect, r1, esc } from './format.js';
import { INK, SOFT, ACCENT, DANGER } from './theme.js';

// Coordenadas locales: u a lo largo del respaldo, v desde el respaldo hacia el frente.
function lrect(p, u, v, du, dv) {
  const b = p.body;
  let pts;
  switch (p.facing) {
    case 'S': pts = [[b.x + u, b.y + v], [b.x + u + du, b.y + v + dv]]; break;
    case 'N': pts = [[b.x + b.w - u, b.y + b.h - v], [b.x + b.w - u - du, b.y + b.h - v - dv]]; break;
    case 'E': pts = [[b.x + v, b.y + u], [b.x + v + dv, b.y + u + du]]; break;
    default: pts = [[b.x + b.w - v, b.y + b.h - u], [b.x + b.w - v - dv, b.y + b.h - u - du]]; break;
  }
  const [[x1, y1], [x2, y2]] = pts;
  return { x: r1(Math.min(x1, x2)), y: r1(Math.min(y1, y2)), w: r1(Math.abs(x2 - x1)), h: r1(Math.abs(y2 - y1)) };
}

const SHADE = 'fill="rgba(0,0,0,0.13)" rx="3"';
const BASIN = 'fill="rgba(255,255,255,0.6)" stroke="#78716c" stroke-width="0.8"';

// Círculo en coordenadas locales del mueble (centro u, v y radio r).
function dot(p, u, v, r) {
  const q = lrect(p, u - r, v - r, 2 * r, 2 * r);
  return `<circle cx="${r1(q.x + q.w / 2)}" cy="${r1(q.y + q.h / 2)}" r="${r1(r)}" fill="none" stroke="#44403c" stroke-width="1"/>`;
}
const chairAttrs = (st, r) => `fill="${st.colors.tapizado}" stroke="#44403c" stroke-width="1" rx="${r}"`;

// Cada detalle recibe el mueble y devuelve una lista de rectángulos SVG.
const DETAILS = {
  sofa: (p) => [
    rect(lrect(p, 0, 0, p.w, 18), SHADE),
    rect(lrect(p, 0, 0, 16, p.d), SHADE),
    rect(lrect(p, p.w - 16, 0, 16, p.d), SHADE),
  ],
  // Sofá en L: la chaise ocupa el último tramo del ancho y todo el fondo; el resto del cuadro queda libre.
  sofaL: (p) => {
    const seat = 92;
    const chaise = 90;
    return [
      rect(lrect(p, 0, seat, p.w - chaise, p.d - seat), 'fill="rgba(255,255,255,0.55)" stroke="#a8a29e" stroke-width="0.8" stroke-dasharray="4 3"'),
      rect(lrect(p, 0, 0, p.w, 18), SHADE),
      rect(lrect(p, 0, 0, 16, seat), SHADE),
      rect(lrect(p, p.w - 16, 0, 16, p.d), SHADE),
    ];
  },
  sillon: (p) => [
    rect(lrect(p, 0, 0, p.w, 16), SHADE),
    rect(lrect(p, 0, 0, 14, p.d), SHADE),
    rect(lrect(p, p.w - 14, 0, 14, p.d), SHADE),
  ],
  bed: (p) => {
    const pw = p.w >= 130 ? p.w / 2 - 14 : p.w - 20;
    const pillow = 'fill="#fff" stroke="#78716c" stroke-width="0.8" rx="5"';
    const out = [
      rect(lrect(p, 0, p.d * 0.4, p.w, p.d * 0.6), 'fill="rgba(255,255,255,0.45)" rx="3"'),
      rect(lrect(p, 7, 8, pw, 32), pillow),
    ];
    if (p.w >= 130) out.push(rect(lrect(p, p.w / 2 + 7, 8, pw, 32), pillow));
    return out;
  },
  tv: (p) => [rect(lrect(p, p.w * 0.12, 2, p.w * 0.76, 4), 'fill="#292524" rx="1"')],
  desk: (p, st) => [rect(lrect(p, p.w / 2 - 22, p.d + 12, 44, 44), chairAttrs(st, 9))],
  // Hornallas en las esquinas, para no pisar la etiqueta del centro.
  burners: (p) => [[0.24, 0.2], [0.76, 0.2], [0.24, 0.8], [0.76, 0.8]].map(([u, v]) => dot(p, p.w * u, p.d * v, 5.5)),
  sink: (p) => [
    rect(lrect(p, 8, 9, p.w * 0.55, p.d - 18), BASIN),
    dot(p, p.w * 0.9, p.d * 0.8, 3.5), // grifo, fuera de la etiqueta
  ],
  fridge: (p) => [rect(lrect(p, p.w - 10, 6, 3, p.d * 0.5), 'fill="#44403c" rx="1"')],
  toilet: (p) => [
    rect(lrect(p, 4, 0, p.w - 8, 16), SHADE),
    rect(lrect(p, 5, 18, p.w - 10, p.d - 22), `${BASIN} rx="14"`),
  ],
  bidet: (p) => [rect(lrect(p, 5, 8, p.w - 10, p.d - 14), `${BASIN} rx="12"`)],
  basin: (p) => [rect(lrect(p, p.w * 0.2, 6, p.w * 0.6, p.d - 14), `${BASIN} rx="9"`)],
  shower: (p) => [
    rect(lrect(p, 6, 6, p.w - 12, p.d - 12), `${BASIN} rx="3"`),
    dot(p, p.w * 0.8, p.d * 0.8, 4), // desagüe, lejos de la etiqueta
  ],
  tub: (p) => [rect(lrect(p, 8, 8, p.w - 16, p.d - 16), `${BASIN} rx="22"`)],
  washer: (p) => [dot(p, p.w / 2, p.d / 2, p.w * 0.3)],
};

// Qué detalle lleva cada mueble.
/** @type {[(p: any) => any, string][]} */
const DETAIL_OF = [
  [(p) => p.id === 'sofaL', 'sofaL'],
  [(p) => p.id.startsWith('sofa'), 'sofa'],
  [(p) => p.id === 'sillon', 'sillon'],
  [(p) => p.bed, 'bed'],
  [(p) => p.id === 'rackTv', 'tv'],
  [(p) => p.id.startsWith('cocina'), 'burners'],
  [(p) => p.id === 'pileta' || p.id.startsWith('piletaLavar'), 'sink'],
  [(p) => p.id === 'heladera', 'fridge'],
  [(p) => p.id === 'inodoro', 'toilet'],
  [(p) => p.id === 'bidet', 'bidet'],
  [(p) => p.id === 'lavatorio', 'basin'],
  [(p) => p.id.startsWith('ducha'), 'shower'],
  [(p) => p.id === 'banera', 'tub'],
  [(p) => p.id === 'lavarropas' || p.id === 'secarropas', 'washer'],
  [(p) => p.chair, 'desk'],
];

function detailsOf(p, st) {
  const hit = DETAIL_OF.find(([test]) => test(p));
  let out = hit ? DETAILS[hit[1]](p, st) : [];
  if (p.chairs) out = out.concat(p.chairs.map((c) => rect(c, chairAttrs(st, 8))));
  return out.join('');
}

function labelOf(p, fs) {
  const b = p.body;
  const dims = `${p.w}×${p.d}`;
  const vertical = b.h > b.w * 1.5;
  const availL = (vertical ? b.h : b.w) - 8;
  const availT = vertical ? b.w : b.h;
  let name = p.name;
  const longest = Math.max(name.length, dims.length);
  let size = Math.min(fs, availL / (longest * 0.56));
  if (size < 6.5) {
    size = 6.5;
    const max = Math.max(3, Math.floor(availL / (size * 0.56)));
    if (name.length > max) name = `${name.slice(0, max - 1)}…`;
  }
  const lines = availT >= size * 2.6 ? [name, dims] : [name];
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const tr = vertical ? ` transform="rotate(-90 ${r1(cx)} ${r1(cy)})"` : '';
  const lh = size * 1.15;
  const y0 = cy - ((lines.length - 1) * lh) / 2 + size * 0.34;
  const text = lines
    .map((l, i) => `<text x="${r1(cx)}" y="${r1(y0 + i * lh)}" font-size="${r1(i ? size * 0.85 : size)}" fill="${i ? SOFT : INK}"${i ? '' : ' font-weight="600"'}>${esc(l)}</text>`)
    .join('');
  return `<g text-anchor="middle"${tr}>${text}</g>`;
}

export const zoneSvg = (p) => (p.front0 > 0
  ? rect(p.front, `fill="rgba(124,58,237,0.09)" stroke="${ACCENT}" stroke-opacity="0.5" stroke-width="1" stroke-dasharray="5 4"`)
  : '');

// `edit` = null (plano estático) o { selected, bad:Set } cuando se está editando a mano.
export function furnitureSvg(p, i, st, fs, edit) {
  const bad = !!edit && edit.bad.has(i);
  const sel = !!edit && edit.selected === i;
  const stroke = bad ? DANGER : sel ? ACCENT : '#44403c';
  const attrs = edit
    ? ` class="pc" data-i="${i}" tabindex="0" role="button" aria-label="${esc(p.name)}${bad ? ', con conflicto' : ''}"`
    : '';
  const halo = sel
    ? rect({ x: p.body.x - 6, y: p.body.y - 6, w: p.body.w + 12, h: p.body.h + 12 }, `fill="none" stroke="${ACCENT}" stroke-width="2" stroke-dasharray="6 4" rx="8"`)
    : '';
  return `<g${attrs}><title>${esc(p.name)} · ${p.w}×${p.d} cm</title>${halo}`
    + rect(p.body, `fill="${st.colors[p.cat] || '#ddd'}" stroke="${stroke}" stroke-width="${bad || sel ? 3 : 1.5}" rx="4"`)
    + (bad ? rect(p.body, 'fill="rgba(225,29,72,0.22)" rx="4" pointer-events="none"') : '')
    + detailsOf(p, st) + labelOf(p, fs) + '</g>';
}
