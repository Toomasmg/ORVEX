// Salidas del plano: archivo SVG e impresión / PDF. Ambas sin marcas de edición.
import { renderPlan } from '../render/plan.js';
import { saveTextFile } from '../platform.js';
import { state, cur } from '../state.js';
import { $, say } from './dom.js';
import { drawSheet } from './results.js';
import { buildDrawing } from '../export/drawing.js';
import { toDxf } from '../export/dxf.js';
import { toPdf } from '../export/pdf.js';

async function download() {
  const v = cur();
  const svg = renderPlan({ room: state.cfg.room, openings: state.cfg.openings, variant: v, styleId: state.cfg.style });
  try {
    const res = await saveTextFile({
      defaultName: `orvex-${state.cfg.use}-${v.label.toLowerCase().replace(/\s+/g, '-')}.svg`,
      text: `<?xml version="1.0" encoding="UTF-8"?>\n${svg}`,
      mime: 'image/svg+xml',
      filterName: 'Plano SVG',
      ext: 'svg',
    });
    if (res.saved) say(res.path ? `Plano guardado en ${res.path}.` : 'Plano descargado.');
  } catch {
    say('No se pudo guardar el archivo. Probá con otra carpeta.');
  }
}

const baseName = () => `orvex-${state.cfg.use}-${cur().label.toLowerCase().replace(/\s+/g, '-')}`;

// Exporta el plano en un formato técnico (PDF a escala o DXF) y avisa el resultado.
async function exportTechnical({ ext, filterName, mime, make }) {
  const v = cur();
  const drawing = buildDrawing({ room: state.cfg.room, openings: state.cfg.openings, variant: v });
  try {
    const res = await saveTextFile({ defaultName: `${baseName()}.${ext}`, text: make(drawing), mime, filterName, ext });
    if (res.saved) say(res.path ? `Archivo guardado en ${res.path}.` : 'Archivo descargado.');
  } catch {
    say('No se pudo guardar el archivo. Probá con otra carpeta.');
  }
}

const exportPdf = () => exportTechnical({ ext: 'pdf', filterName: 'Plano a escala (PDF)', mime: 'application/pdf', make: toPdf });
const exportDxf = () => exportTechnical({ ext: 'dxf', filterName: 'Dibujo CAD (DXF)', mime: 'application/dxf', make: toDxf });

function print() {
  const wasEditing = state.edit.on;
  state.edit.on = false;
  drawSheet();
  window.print();
  state.edit.on = wasEditing;
  drawSheet();
}

export function initDownloads() {
  $('#dl').addEventListener('click', download);
  $('#pdf').addEventListener('click', exportPdf);
  $('#dxf').addEventListener('click', exportDxf);
  $('#print').addEventListener('click', print);
}
