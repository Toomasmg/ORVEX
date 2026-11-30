// Salidas del plano: archivo SVG e impresión / PDF. Ambas sin marcas de edición.
import { renderPlan } from '../render/plan.js';
import { saveTextFile } from '../platform.js';
import { state, cur } from '../state.js';
import { $, say } from './dom.js';
import { drawSheet } from './results.js';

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
  $('#print').addEventListener('click', print);
}
