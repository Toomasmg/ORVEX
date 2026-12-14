// Panel "Documentos": datos del proyecto (carátula), cortes, y las hojas del documento con vista previa, PDF completo y DXF.
import { $, el } from '../../ui/dom.js';
import { on } from '../../state.js';
import { metersText } from '../../units.js';
import { loadEstimateSettings } from '../../storage.js';
import { toPdfDocument } from '../../export/pdf.js';
import { toDxf } from '../../export/dxf.js';
import { drawingToSvg } from '../../export/svg.js';
import { setProject, addCut, removeCut, setCut, effectiveCuts } from '../../documents/project.js';
import { listSheets, buildSheet, buildDocument } from '../../documents/sheets.js';
import { openingSchedule, scheduleToCsv } from '../../documents/schedule.js';
import { levelBounds } from '../rooms.js';
import { isLicensed } from '../../license/state.js';
import { hs, edit } from './store.js';
import { field, numberInput, small, selectInput, metersToCm } from './form.js';

let analysesOf = () => [];
/** @type {(opts: object) => unknown} */
let exportFile = () => {};
const picked = new Set(); // hojas elegidas para el PDF; vacío = todas
let preview = 'plan:0'; // hoja que se está viendo
let dirty = true;

const visible = () => !$('[data-panel="docs"]').hidden;
const stamp = () => new Date().toISOString().slice(0, 10);
const text = (t, className = '') => el('span', { className, text: t });

function projectForm() {
  const p = hs.house.project;
  const input = (key, label, placeholder = '') => {
    const i = Object.assign(document.createElement('input'), { type: 'text', value: p[key], maxLength: 80, placeholder });
    i.addEventListener('change', () => edit((h) => { setProject(h, { [key]: i.value }); }));
    return field(label, i);
  };
  return el('div', { className: 'h-form' },
    input('name', 'Nombre del proyecto', 'Casa familia Pérez'),
    el('div', { className: 'pair' }, input('owner', 'Propietario'), input('address', 'Dirección')),
    el('div', { className: 'pair' }, input('author', 'Profesional'), input('license', 'Matrícula')),
  );
}

function cutsForm() {
  const cuts = hs.house.cuts;
  const b = levelBounds(hs.house.levels[0]);
  const rows = (cuts.length ? cuts : effectiveCuts(hs.house)).map((c) => {
    const real = cuts.length > 0;
    const axis = selectInput([['EW', 'Este-oeste'], ['NS', 'Norte-sur']], c.axis);
    const at = numberInput(metersText(c.at), { step: 0.1 });
    axis.disabled = at.disabled = !real;
    axis.setAttribute('aria-label', `Dirección del corte ${c.label}`);
    at.setAttribute('aria-label', `Posición del corte ${c.label} en metros`);
    axis.addEventListener('change', () => edit((h) => setCut(h, c.id, { axis: axis.value })));
    at.addEventListener('change', () => edit((h) => setCut(h, c.id, { at: metersToCm(at.value) })));
    return el('div', { className: 'h-cut' }, text(`Corte ${c.label}-${c.label}`, 'strong'), axis, at, real ? small('Quitar', () => edit((h) => { removeCut(h, c.id); })) : text('automático', 'help'));
  });
  return el('div', { className: 'h-form' },
    ...rows,
    el('div', { className: 'h-row' }, small('Agregar corte', () => b && edit((h) => {
      const first = h.cuts.length === 0 ? effectiveCuts(h)[0] : null; // al agregar el primero se conserva el automático
      if (first) addCut(h, { axis: first.axis, at: first.at });
      if (h.cuts.length < 4) addCut(h, { axis: h.cuts.length % 2 ? 'NS' : 'EW', at: Math.round(h.cuts.length % 2 ? b.x + b.w / 2 : b.y + b.h / 2) + 60 * h.cuts.length });
    }))),
    el('p', { className: 'help', text: 'El corte aparece en la planta con su letra. Cambiá la posición para ver otra parte de la casa.' }),
  );
}

function previewNode(sheet) {
  const box = el('div', { className: 'h-docprev' });
  if (!sheet) { box.textContent = 'Esta hoja no tiene contenido.'; return box; }
  if (sheet.kind === 'drawing') {
    box.innerHTML = drawingToSvg(sheet, { width: 360 }); // SVG propio: los textos salen escapados
    box.append(el('p', { className: 'help', text: sheet.lines?.[1] ?? '' }));
  } else {
    for (const s of sheet.sections) {
      box.append(el('h4', { text: s.heading }));
      const table = el('table', { className: 'h-table' });
      table.append(el('tr', {}, ...s.columns.map((c) => el('th', { text: c.title, className: c.align === 'r' ? 'r' : '' }))));
      for (const r of s.rows.slice(0, 40)) table.append(el('tr', { className: r.bold ? 'bold' : '' }, ...s.columns.map((c, i) => el('td', { text: String((r.cells ?? r)[i] ?? ''), className: c.align === 'r' ? 'r' : '' }))));
      box.append(table);
      if (s.rows.length > 40) box.append(el('p', { className: 'help', text: `… y ${s.rows.length - 40} filas más en el PDF.` }));
    }
  }
  return box;
}

function sheetsList() {
  const sheets = listSheets(hs.house);
  if (!sheets.some((s) => s.id === preview)) preview = sheets[0].id;
  const out = [];
  let group = '';
  for (const s of sheets) {
    if (s.group !== group) { group = s.group; out.push(el('h4', { text: group })); }
    const box = el('input', { type: 'checkbox', checked: picked.size === 0 || picked.has(s.id) });
    box.setAttribute('aria-label', `Incluir ${s.title} en el PDF`);
    box.addEventListener('change', () => {
      if (picked.size === 0) sheets.forEach((x) => picked.add(x.id)); // pasar de "todas" a una lista explícita
      if (box.checked) picked.add(s.id); else picked.delete(s.id);
      if (picked.size === sheets.length) picked.clear();
    });
    const see = el('button', { type: 'button', className: 'h-sheet', text: s.title, onclick: () => { preview = s.id; render(); } });
    see.setAttribute('aria-pressed', String(preview === s.id));
    out.push(el('div', { className: 'h-sheetrow' }, box, see));
  }
  return out;
}

function render() {
  dirty = false;
  const box = $('#h-docs');
  const analyses = analysesOf();
  const sheet = buildSheet(hs.house, analyses, preview, { estimate: loadEstimateSettings() });
  const ids = () => (picked.size ? listSheets(hs.house).filter((s) => picked.has(s.id)).map((s) => s.id) : null);
  box.replaceChildren(
    el('h3', { text: 'Datos del proyecto' }), projectForm(),
    el('h3', { text: 'Cortes' }), cutsForm(),
    el('h3', { text: 'Hojas' }),
    el('p', { className: 'help', text: 'Tocá una hoja para verla. Las tildadas van al PDF, que sale con carátula e índice.' }),
    ...sheetsList(),
    el('h3', { text: 'Vista previa' }), previewNode(sheet),
    el('div', { className: 'h-row' },
      small('Exportar PDF', () => exportFile({
        ext: 'pdf', filterName: 'Documentación (PDF)', mime: 'application/pdf', name: `orvex-documentacion-${stamp()}`,
        make: () => { const d = buildDocument(hs.house, analysesOf(), { ids: ids(), estimate: loadEstimateSettings(), unlicensed: !isLicensed() }); return toPdfDocument(d.sheets, d.project); },
      })),
      small('DXF de la hoja vista', () => {
        const s = buildSheet(hs.house, analysesOf(), preview, { estimate: loadEstimateSettings() });
        if (s?.kind === 'drawing') exportFile({ ext: 'dxf', filterName: 'Dibujo CAD (DXF)', mime: 'application/dxf', name: `orvex-${preview.replace(':', '-')}-${stamp()}`, make: () => toDxf(s) });
      }),
      small('Planilla de aberturas (CSV)', () => exportFile({ ext: 'csv', filterName: 'Planilla de aberturas (CSV)', mime: 'text/csv', name: `orvex-aberturas-${stamp()}`, make: () => scheduleToCsv(openingSchedule(hs.house)) })),
    ),
  );
}

export function initDocsPanel({ exportFile: save, analyses }) {
  exportFile = save;
  analysesOf = analyses;
  const refresh = () => { dirty = true; if (visible() && !document.activeElement?.closest('#h-docs')) render(); };
  on('house:changed', refresh);
  on('house:level', refresh);
  on('house:tab', (name) => { hs.showCuts = name === 'docs'; if (name === 'docs' && dirty) render(); });
}
