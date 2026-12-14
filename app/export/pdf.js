// PDF vectorial a escala (1:20 a 1:200), hecho a mano: sin librerías ni fuentes embebidas (Helvetica estándar).
// Todo el contenido es ASCII, así que cada carácter es un byte y se pueden calcular los desplazamientos de la tabla xref.
import { LAYERS, ascii } from './drawing.js';

const MM = 72 / 25.4; // puntos por milímetro
/** @type {[string, number, number][]} */
const PAPERS = [['A4', 210, 297], ['A3', 297, 420], ['A2', 420, 594]];
export const SCALES = [20, 25, 50, 75, 100, 150, 200];
const MARGIN = 14 * MM;
const BLOCK = 24 * MM; // cuadro de rótulo al pie

// Elige el papel más chico y la escala más grande en la que entra el dibujo, y su orientación.
/** @param {{minX:number,minY:number,maxX:number,maxY:number}} bounds */
export function choosePage(bounds) {
  const wCm = bounds.maxX - bounds.minX;
  const hCm = bounds.maxY - bounds.minY;
  for (const [name, a, b] of PAPERS) {
    for (const scale of SCALES) {
      const k = (10 / scale) * MM; // puntos por cm de la realidad
      for (const landscape of [true, false]) {
        const pw = (landscape ? b : a) * MM, ph = (landscape ? a : b) * MM;
        if (wCm * k <= pw - 2 * MARGIN && hCm * k <= ph - 2 * MARGIN - BLOCK) return { paper: name, scale, landscape, pw, ph, k };
      }
    }
  }
  const [name, a, b] = PAPERS.at(-1);
  const scale = SCALES.at(-1);
  return { paper: name, scale, landscape: true, pw: b * MM, ph: a * MM, k: (10 / scale) * MM };
}

const f = (v) => (Math.round(v * 100) / 100).toString();
const esc = (s) => ascii(s).replace(/[\\()]/g, (c) => `\\${c}`);
const rgb = (c) => c.map(f).join(' ');

export function toPdf({ entities, bounds, lines }) {
  const pg = choosePage(bounds);
  const { k, pw, ph } = pg;
  const availW = pw - 2 * MARGIN, availH = ph - 2 * MARGIN - BLOCK;
  const ox = MARGIN + (availW - (bounds.maxX - bounds.minX) * k) / 2;
  const oyTop = MARGIN + (availH - (bounds.maxY - bounds.minY) * k) / 2;
  const X = (x) => ox + (x - bounds.minX) * k;
  const Y = (y) => ph - (oyTop + (y - bounds.minY) * k);

  let c = '';
  const textAt = (x, y, s, size, { bold = false, center = false, vertical = false } = {}) => {
    const w = s.length * size * 0.5;
    const tx = center && !vertical ? x - w / 2 : x;
    const ty = center && vertical ? y - w / 2 : y;
    const m = vertical ? `0 1 -1 0 ${f(tx + size * 0.35)} ${f(ty)} Tm` : `1 0 0 1 ${f(tx)} ${f(ty - size * 0.35)} Tm`;
    c += `BT /${bold ? 'F2' : 'F1'} ${f(size)} Tf ${m} (${esc(s)}) Tj ET\n`;
  };

  for (const e of entities) {
    const L = LAYERS[e.layer];
    if (e.kind === 'poly') {
      c += `${rgb(L.rgb)} RG ${f(L.width)} w ${L.dash ? '[3 2] 0 d' : '[] 0 d'} `;
      if (e.fill) c += `${rgb(e.fillColor || [0.95, 0.94, 0.92])} rg `;
      c += e.pts.map(([x, y], i) => `${f(X(x))} ${f(Y(y))} ${i ? 'l' : 'm'}`).join(' ');
      c += e.closed ? (e.fill ? ' h B\n' : ' h S\n') : ' S\n';
    } else {
      let size = Math.max(5, Math.min(9, e.size * k * 1.25)); // legible aunque la escala sea chica
      let s = e.text;
      if (e.fit) {
        const room = e.fit * k;
        size = Math.min(size, Math.max(4.5, room / (s.length * 0.5)));
        const max = Math.floor(room / (size * 0.5));
        if (s.length > max) s = `${s.slice(0, Math.max(2, max - 1))}.`;
      }
      c += `${rgb(L.rgb)} rg `;
      textAt(X(e.x), Y(e.y), s, size, { center: e.align === 'c', vertical: e.vertical });
    }
  }

  // Cuadro de rótulo: títulos, escala y barra de 1 m
  const by = MARGIN + BLOCK - 4 * MM;
  c += '0.1 0.1 0.12 rg ';
  textAt(MARGIN, by, lines[0], 11, { bold: true });
  textAt(MARGIN, by - 5 * MM, lines[1], 8.5);
  c += '0.4 0.4 0.4 rg ';
  textAt(MARGIN, by - 10 * MM, lines[2], 7);
  textAt(MARGIN, by - 14.5 * MM, `Escala 1:${pg.scale} - Papel ${pg.paper} ${pg.landscape ? 'horizontal' : 'vertical'} - Imprimir al 100% (sin ajustar a la pagina).`, 7);
  const bx = pw - MARGIN - 100 * k - 30, bar = by - 2 * MM;
  c += `0.1 0.1 0.12 RG 1 w [] 0 d ${f(bx)} ${f(bar)} m ${f(bx + 100 * k)} ${f(bar)} l S `
    + `${f(bx)} ${f(bar - 3)} m ${f(bx)} ${f(bar + 3)} l S ${f(bx + 100 * k)} ${f(bar - 3)} m ${f(bx + 100 * k)} ${f(bar + 3)} l S\n`;
  c += '0.1 0.1 0.12 rg ';
  textAt(bx + 100 * k + 5, bar, '1 m', 8);

  const objs = [
    '<</Type/Catalog/Pages 2 0 R>>',
    '<</Type/Pages/Kids[3 0 R]/Count 1>>',
    `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${f(pw)} ${f(ph)}]/Contents 4 0 R/Resources<</Font<</F1 5 0 R/F2 6 0 R>>>>>>`,
    `<</Length ${c.length}>>\nstream\n${c}endstream`,
    '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>',
    '<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold/Encoding/WinAnsiEncoding>>',
  ];
  let out = '%PDF-1.4\n';
  const offsets = objs.map((o, i) => {
    const at = out.length;
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return at;
  });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<</Size ${objs.length + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF\n`;
  return out;
}
