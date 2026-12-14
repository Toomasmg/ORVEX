// PDF vectorial a escala (1:20 a 1:200), hecho a mano: sin librerías ni fuentes embebidas (Helvetica estándar).
// Admite varias hojas: planos a escala (`drawing`), carátula (`cover`) y tablas (`text`).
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
const CHAR = 0.5; // ancho medio de un carácter, en tamaños de letra (Helvetica)

/** Escribe texto en el contenido de una hoja. */
function writer() {
  let c = '';
  // `angle`: giro en grados como se ve en pantalla (horario). `vertical` equivale a -90 (se lee de abajo hacia arriba).
  const textAt = (x, y, s, size, { bold = false, center = false, vertical = false, angle = vertical ? -90 : 0 } = {}) => {
    const w = s.length * size * CHAR;
    const th = (-angle * Math.PI) / 180, co = Math.round(Math.cos(th) * 1e4) / 1e4, sn = Math.round(Math.sin(th) * 1e4) / 1e4; // el PDF crece hacia arriba
    const half = center ? w / 2 : 0;
    const tx = x - half * co + sn * size * 0.35, ty = y - half * sn - co * size * 0.35; // se centra a lo largo del texto y se baja media altura de letra
    const m = `${co} ${sn} ${-sn} ${co} ${f(tx)} ${f(ty)} Tm`;
    c += `BT /${bold ? 'F2' : 'F1'} ${f(size)} Tf ${m} (${esc(s)}) Tj ET\n`;
  };
  return { textAt, add: (s) => { c += s; }, get content() { return c; } };
}

const clip = (s, max) => (s.length > max ? `${s.slice(0, Math.max(1, max - 1))}.` : s);

/** Cuadro de rótulo al pie: títulos, escala, datos del proyecto, número de hoja y barra de 1 m. */
function titleBlock(w, pg, { lines, project, sheet, scaleText, k }) {
  const { pw } = pg;
  const by = MARGIN + BLOCK - 4 * MM;
  const right = pw - MARGIN;
  const colX = pw * 0.58;
  w.add(`0.1 0.1 0.12 RG 0.6 w ${f(MARGIN)} ${f(MARGIN + BLOCK - 1 * MM)} m ${f(right)} ${f(MARGIN + BLOCK - 1 * MM)} l S\n`);
  w.add('0.1 0.1 0.12 rg ');
  const maxLeft = Math.floor((colX - MARGIN - 8) / (8.5 * CHAR));
  w.textAt(MARGIN, by, clip(lines[0], Math.floor((colX - MARGIN - 8) / (11 * CHAR))), 11, { bold: true });
  w.textAt(MARGIN, by - 5 * MM, clip(lines[1] ?? '', maxLeft), 8.5);
  w.add('0.4 0.4 0.4 rg ');
  w.textAt(MARGIN, by - 10 * MM, clip(lines[2] ?? '', Math.floor((colX - MARGIN - 8) / (7 * CHAR))), 7);
  if (scaleText) w.textAt(MARGIN, by - 14.5 * MM, scaleText, 7);
  // Datos del proyecto (derecha)
  const rows = [
    ['Proyecto', project?.name], ['Propietario', project?.owner],
    ['Profesional', [project?.author, project?.license && `Mat. ${project.license}`].filter(Boolean).join(' - ')], ['Direccion', project?.address],
  ];
  w.add('0.1 0.1 0.12 rg ');
  const roomChars = Math.floor((right - colX - 60) / (7 * CHAR));
  rows.forEach(([k2, v], i) => {
    w.textAt(colX, by - i * 4.2 * MM, k2, 7, { bold: true });
    w.textAt(colX + 52, by - i * 4.2 * MM, clip(ascii(v || '-'), roomChars), 7);
  });
  w.textAt(colX, by - 17 * MM, `${project?.date ?? ''}`, 7);
  w.textAt(right - 60, by - 17 * MM, `Hoja ${sheet.n} de ${sheet.total}`, 8, { bold: true });
  if (k) {
    const bx = right - 100 * k - 30, bar = by - 11 * MM;
    w.add(`0.1 0.1 0.12 RG 1 w [] 0 d ${f(bx)} ${f(bar)} m ${f(bx + 100 * k)} ${f(bar)} l S `
      + `${f(bx)} ${f(bar - 3)} m ${f(bx)} ${f(bar + 3)} l S ${f(bx + 100 * k)} ${f(bar - 3)} m ${f(bx + 100 * k)} ${f(bar + 3)} l S\n`);
    w.add('0.1 0.1 0.12 rg ');
    w.textAt(bx + 100 * k + 5, bar, '1 m', 8);
  }
}

function drawingPage(drawing, project, sheet) {
  const { entities, bounds, lines } = drawing;
  const pg = choosePage(bounds);
  const { k, pw, ph } = pg;
  const availW = pw - 2 * MARGIN, availH = ph - 2 * MARGIN - BLOCK;
  const ox = MARGIN + (availW - (bounds.maxX - bounds.minX) * k) / 2;
  const oyTop = MARGIN + (availH - (bounds.maxY - bounds.minY) * k) / 2;
  const X = (x) => ox + (x - bounds.minX) * k;
  const Y = (y) => ph - (oyTop + (y - bounds.minY) * k);
  const w = writer();

  for (const e of entities) {
    const L = LAYERS[e.layer];
    if (e.kind === 'poly') {
      const path = e.pts.map(([x, y], i) => `${f(X(x))} ${f(Y(y))} ${i ? 'l' : 'm'}`).join(' ');
      if (e.fillOnly) { w.add(`${rgb(e.fillColor || [0.95, 0.94, 0.92])} rg ${path} h f\n`); continue; }
      w.add(`${rgb(L.rgb)} RG ${f(e.width ?? L.width)} w ${L.dash ? '[3 2] 0 d' : '[] 0 d'} `);
      if (e.fill) w.add(`${rgb(e.fillColor || [0.95, 0.94, 0.92])} rg `);
      w.add(path);
      w.add(e.closed ? (e.fill ? ' h B\n' : ' h S\n') : ' S\n');
    } else {
      let size = Math.max(5, Math.min(9, e.size * k * 1.25)); // legible aunque la escala sea chica
      let s = e.text;
      if (e.fit) {
        const room = e.fit * k;
        size = Math.min(size, Math.max(4.5, room / (s.length * CHAR)));
        const max = Math.floor(room / (size * CHAR));
        if (s.length > max) s = `${s.slice(0, Math.max(2, max - 1))}.`;
      }
      w.add(`${rgb(L.rgb)} rg `);
      w.textAt(X(e.x), Y(e.y), s, size, { center: e.align === 'c', vertical: e.vertical, angle: e.angle });
    }
  }
  titleBlock(w, pg, { lines, project, sheet, k, scaleText: `Escala 1:${pg.scale} - Papel ${pg.paper} ${pg.landscape ? 'horizontal' : 'vertical'} - Imprimir al 100% (sin ajustar a la pagina).` });
  return { c: w.content, pw, ph };
}

/** Carátula: nombre del proyecto, datos y el índice de hojas. */
function coverPage(cover, project, sheet) {
  const pw = 210 * MM, ph = 297 * MM;
  const w = writer();
  const x = 22 * MM;
  w.add('0.42 0.2 0.85 rg ');
  w.textAt(x, ph - 30 * MM, 'ORVEX', 14, { bold: true });
  w.add('0.1 0.1 0.12 rg ');
  w.textAt(x, ph - 55 * MM, clip(ascii(project?.name || 'Anteproyecto de vivienda'), 38), 22, { bold: true });
  w.add('0.4 0.4 0.4 rg ');
  w.textAt(x, ph - 64 * MM, 'ANTEPROYECTO ORIENTATIVO', 10);
  const info = [
    ['Propietario', project?.owner], ['Direccion', project?.address],
    ['Profesional', [project?.author, project?.license && `Mat. ${project.license}`].filter(Boolean).join(' - ')], ['Fecha', project?.date],
  ];
  w.add('0.1 0.1 0.12 rg ');
  info.forEach(([k2, v], i) => {
    w.textAt(x, ph - (82 + i * 7) * MM, k2, 9, { bold: true });
    w.textAt(x + 32 * MM, ph - (82 + i * 7) * MM, clip(ascii(v || '-'), 60), 9);
  });
  w.textAt(x, ph - 122 * MM, 'Indice de hojas', 11, { bold: true });
  (cover.index ?? []).slice(0, 34).forEach((t, i) => {
    w.add('0.1 0.1 0.12 rg ');
    w.textAt(x, ph - (131 + i * 5.6) * MM, `${i + 2}`, 9);
    w.textAt(x + 10 * MM, ph - (131 + i * 5.6) * MM, clip(ascii(t), 70), 9);
  });
  w.add('0.4 0.4 0.4 rg ');
  w.textAt(x, 30 * MM, 'Anteproyecto orientativo. Debe ser revisado y firmado por un profesional matriculado antes de usarse en obra.', 7);
  w.textAt(x, 25 * MM, 'Las medidas son de referencia y las cantidades de obra son aproximadas: verificar con el proveedor y el reglamento local.', 7);
  w.textAt(pw - 22 * MM - 60, 14 * MM, `Hoja ${sheet.n} de ${sheet.total}`, 8, { bold: true });
  return { c: w.content, pw, ph };
}

/**
 * Hojas de texto con tablas. `page.sections` = [{ heading, columns:[{title, align?:'r'}], rows:[[...]], note? }].
 * Si no entran en una hoja A4 vertical siguen en otra.
 */
function textPages(page, project, sheet) {
  const pw = 210 * MM, ph = 297 * MM;
  const size = 8.5, lead = 5.2 * MM;
  const left = 16 * MM, right = pw - 16 * MM, bottom = MARGIN + BLOCK + 6 * MM;
  const pages = [];
  let w, y;
  const start = (cont) => {
    w = writer(); pages.push(w);
    w.add('0.1 0.1 0.12 rg ');
    w.textAt(left, ph - 18 * MM, clip(ascii(page.title) + (cont ? ' (continuacion)' : ''), 70), 14, { bold: true });
    y = ph - 28 * MM;
  };
  start(false);
  for (const sec of page.sections) {
    const cols = sec.columns;
    const widths = cols.map((c, i) => Math.max(c.title.length, ...sec.rows.map((r) => String(r[i] ?? '').length), 2));
    const total = widths.reduce((s, v) => s + v + 2, 0);
    const avail = (right - left) / (size * CHAR);
    const scale = Math.min(1, avail / total);
    const colW = widths.map((v) => Math.max(3, Math.floor((v + 2) * scale)));
    const xs = colW.reduce((acc, cw, i) => [...acc, acc[i] + cw * size * CHAR], [left]);
    const cell = (i, s, yy, bold) => {
      const txt = clip(ascii(String(s ?? '')), colW[i] - 1);
      if (cols[i].align === 'r') w.textAt(xs[i + 1] - (txt.length + 1) * size * CHAR, yy, txt, size, { bold });
      else w.textAt(xs[i], yy, txt, size, { bold });
    };
    if (sec.heading) {
      if (y - 2 * lead < bottom) start(true);
      w.add('0.1 0.1 0.12 rg ');
      w.textAt(left, y, ascii(sec.heading), 10.5, { bold: true });
      y -= lead * 1.3;
    }
    const header = () => { w.add('0.1 0.1 0.12 rg '); cols.forEach((c, i) => cell(i, c.title, y, true)); w.add(`0.7 0.7 0.7 RG 0.5 w ${f(left)} ${f(y - 2.2 * MM)} m ${f(right)} ${f(y - 2.2 * MM)} l S\n`); y -= lead; };
    header();
    for (const r of sec.rows) {
      if (y < bottom) { start(true); header(); }
      w.add(r.bold ? '0.1 0.1 0.12 rg ' : '0.2 0.2 0.22 rg ');
      (r.cells ?? r).forEach((v, i) => cell(i, v, y, !!r.bold));
      y -= lead;
    }
    if (sec.note) { w.add('0.4 0.4 0.4 rg '); w.textAt(left, y, clip(ascii(sec.note), 110), 7); y -= lead; }
    y -= lead * 0.6;
  }
  return pages.map((p, i) => {
    p.add('0.4 0.4 0.4 rg ');
    p.textAt(left, MARGIN + 6 * MM, clip(ascii(`${project?.name ?? ''}  -  ${project?.date ?? ''}`), 90), 7);
    p.textAt(right - 70, MARGIN + 6 * MM, `Hoja ${sheet.n + i} de ${sheet.total}`, 8, { bold: true });
    p.add('0.4 0.4 0.4 rg ');
    p.textAt(left, MARGIN + 1.5 * MM, 'Anteproyecto orientativo. Debe ser revisado y firmado por un profesional matriculado.', 6.5);
    return { c: p.content, pw, ph };
  });
}

function assemble(pages) {
  const objs = [
    '<</Type/Catalog/Pages 2 0 R>>',
    null, // Pages: se completa abajo
    '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>',
    '<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold/Encoding/WinAnsiEncoding>>',
  ];
  const kids = [];
  for (const p of pages) {
    const pageNum = objs.length + 1;
    kids.push(`${pageNum} 0 R`);
    objs.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${f(p.pw)} ${f(p.ph)}]/Contents ${pageNum + 1} 0 R/Resources<</Font<</F1 3 0 R/F2 4 0 R>>>>>>`);
    objs.push(`<</Length ${p.c.length}>>\nstream\n${p.c}endstream`);
  }
  objs[1] = `<</Type/Pages/Kids[${kids.join(' ')}]/Count ${pages.length}>>`;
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

/**
 * PDF con varias hojas. `sheets` = [{ kind:'cover'|'drawing'|'text', title, ...contenido }]; `project` = datos del rótulo.
 * Devuelve el texto del PDF.
 */
const TRIAL = 'VERSION DE PRUEBA - sin licencia';

export function toPdfDocument(sheets, project = {}) {
  // Cuántas hojas ocupa cada una (las tablas largas siguen en otra hoja): se arma dos veces para numerar bien.
  const render = (total) => {
    const pages = [];
    for (const s of sheets) {
      const sheet = { n: pages.length + 1, total };
      if (s.kind === 'cover') pages.push(coverPage(s, project, sheet));
      else if (s.kind === 'text') pages.push(...textPages(s, project, sheet));
      else pages.push(drawingPage(s, project, sheet));
    }
    // Sin licencia: cada hoja lleva una marca roja arriba (no tapa el dibujo).
    if (project?.unlicensed) for (const p of pages) p.c += `BT /F2 9 Tf 0.8 0.1 0.1 rg 1 0 0 1 ${f(MARGIN)} ${f(p.ph - MARGIN * 0.55)} Tm (${esc(TRIAL)}) Tj ET\n`;
    return pages;
  };
  const total = render(0).length;
  return assemble(render(total));
}

/** PDF de un solo plano (sin datos de proyecto). */
export function toPdf(drawing, project = {}) {
  return toPdfDocument([{ kind: 'drawing', ...drawing }], project);
}
