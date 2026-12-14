// Editor de casas: arma las piezas (estado, lienzo, panel) y conecta las acciones de archivo, 3D y exportación.
import { $, say } from '../../ui/dom.js';
import { on } from '../../state.js';
import { saveTextFile, openTextFile } from '../../platform.js';
import { toPdf } from '../../export/pdf.js';
import { toDxf } from '../../export/dxf.js';
import { newHouse, houseToFileText, houseFromFileText } from '../model.js';
import { analyzeLevel } from '../rooms.js';
import { renderHouseIso, VIEWS } from '../iso.js';
import { buildHouseDrawing } from '../export.js';
import { hs, level, edit, initStore } from './store.js';
import { initCanvas, draw, fitView } from './canvas.js';
import { initPanel } from './panel.js';

const stamp = () => level().name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'planta';

function draw3d() {
  const analyses = hs.house.levels.map((l, i) => (i === hs.level ? hs.analysis : analyzeLevel(l)));
  const svg = renderHouseIso({ house: hs.house, rot: hs.rot, analyses });
  $('#h-iso').innerHTML = svg || '<p class="help">Dibujá algunos muros para verlos en 3D.</p>';
}

function sync3d() {
  $('#h-3d').setAttribute('aria-pressed', String(hs.is3d));
  $('#h-3d').textContent = hs.is3d ? 'Volver al plano 2D' : 'Ver en 3D';
  $('#h-rot').hidden = !hs.is3d;
  $('#h-svg').hidden = hs.is3d;
  $('#h-iso').hidden = !hs.is3d;
  if (hs.is3d) draw3d(); else draw();
}

async function exportFile({ ext, filterName, mime, make, name }) {
  try {
    const res = await saveTextFile({ defaultName: `${name}.${ext}`, text: make(), mime, filterName, ext });
    if (res.saved) say(res.path ? `Archivo guardado en ${res.path}.` : 'Archivo descargado.');
  } catch {
    say('No se pudo guardar el archivo. Probá con otra carpeta.');
  }
}

const drawing = (mode = 'plano') => buildHouseDrawing({ level: level(), analysis: hs.analysis, mode, house: hs.house });

function replaceHouse(next) {
  edit(() => { hs.house = next; hs.level = 0; hs.sel = null; });
  fitView();
}

async function openFile() {
  try {
    const text = await openTextFile({ filterName: 'Casa ORVEX', ext: 'orvexcasa' });
    if (text == null) return;
    const house = houseFromFileText(text);
    if (!house) { say('Ese archivo no es una casa de ORVEX o está dañado.'); return; }
    replaceHouse(house);
    say('Casa abierta. Con Ctrl+Z volvés a la anterior.');
  } catch (err) {
    say(err?.message === 'too-big' ? 'El archivo es demasiado grande.' : 'No se pudo abrir el archivo.');
  }
}

export function initHouseUi() {
  initStore();
  initCanvas();
  initPanel();
  $('#h-3d').addEventListener('click', () => { hs.is3d = !hs.is3d; sync3d(); });
  $('#h-rot').addEventListener('click', () => { hs.rot = (hs.rot + 1) % VIEWS; draw3d(); });
  $('#h-pdf').addEventListener('click', () => exportFile({
    ext: 'pdf', filterName: 'Plano a escala (PDF)', mime: 'application/pdf', name: `orvex-casa-${stamp()}`, make: () => toPdf(drawing()),
  }));
  $('#h-epdf').addEventListener('click', () => exportFile({
    ext: 'pdf', filterName: 'Plano electrico (PDF)', mime: 'application/pdf', name: `orvex-electrico-${stamp()}`, make: () => toPdf(drawing('electrico')),
  }));
  $('#h-spdf').addEventListener('click', () => exportFile({
    ext: 'pdf', filterName: 'Plano sanitario (PDF)', mime: 'application/pdf', name: `orvex-sanitario-${stamp()}`, make: () => toPdf(drawing('sanitario')),
  }));
  $('#h-dxf').addEventListener('click', () => exportFile({
    ext: 'dxf', filterName: 'Dibujo CAD (DXF)', mime: 'application/dxf', name: `orvex-casa-${stamp()}`, make: () => toDxf(drawing()),
  }));
  $('#h-export').addEventListener('click', () => exportFile({
    ext: 'orvexcasa', filterName: 'Casa ORVEX', mime: 'application/json', name: 'orvex-casa', make: () => houseToFileText(hs.house),
  }));
  $('#h-import').addEventListener('click', openFile);
  $('#h-new').addEventListener('click', () => { replaceHouse(newHouse()); say('Casa nueva. Con Ctrl+Z volvés a la anterior.'); });
  on('house:changed', () => { if (hs.is3d) draw3d(); });
  on('house:show', () => setTimeout(() => { fitView(); if (hs.is3d) draw3d(); }, 30));
}
