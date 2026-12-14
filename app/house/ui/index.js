// Editor de casas: arma las piezas (estado, lienzo, panel) y conecta las acciones de archivo, 3D y exportación.
import { $, say } from '../../ui/dom.js';
import { on } from '../../state.js';
import { saveTextFile, openTextFile } from '../../platform.js';
import { toPdf } from '../../export/pdf.js';
import { toDxf } from '../../export/dxf.js';
import { newHouse, houseToFileText, houseFromFileText, assetsFromFileText } from '../model.js';
import { bundleAssets, restoreAssets, pruneAssets } from '../../underlay/assets.js';
import { isLicensed } from '../../license/state.js';
import { initUnderlayPanel } from './underlay-panel.js';
import { initWizard } from './wizard.js';
import { buildHouseDrawing } from '../export.js';
import { analyzeLevel } from '../rooms.js';
import { hs, level, edit, initStore } from './store.js';
import { initCanvas, draw, fitView } from './canvas.js';
import { initPanel } from './panel.js';
import { initView3d, draw3d, resetView3d, toggleCut3d, toggleRoof3d, toggleWalk3d, stop3d, setSun3d, hasGl } from './view3d.js';
import { initSitePanel } from './site-panel.js';
import { initDocsPanel } from './docs-panel.js';
import { initFurnPanel } from './furn-panel.js';
import { initEmptyState } from './empty.js';
import { initEstimatePanel } from './estimate-panel.js';
import { initToolbar } from './toolbar.js';

const stamp = () => level().name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'planta';

const HINT_ORBIT = 'Arrastrá para girar la casa. Shift + arrastrar o botón derecho la mueve. La rueda acerca y aleja. Doble clic vuelve a la vista inicial.';
const HINT_WALK = 'Caminás con W A S D (Shift corre), mirás arrastrando el mouse y girás con las flechas ← →. Esc para salir.';

function sync3d() {
  $('#h-3d').setAttribute('aria-pressed', String(hs.is3d));
  $('#h-3d').textContent = hs.is3d ? 'Volver al plano 2D' : 'Ver en 3D';
  $('#h-3dpanel').hidden = !hs.is3d;
  $('#h-compassbox').hidden = !(hs.is3d && hasGl());
  if (!hs.is3d) stop3d();
  $('.st-zoom').hidden = hs.is3d;
  $('#h-svg').hidden = hs.is3d;
  $('#h-iso').hidden = !hs.is3d;
  $('#h-hint').textContent = hs.is3d ? HINT_ORBIT : '';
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

// Qué plano se exporta según la capa que se está mirando.
const MODE_OF = { arq: 'plano', electric: 'electrico', sanitary: 'sanitario', gas: 'gas', pluvial: 'pluvial', heating: 'heating', structure: 'structure' };
const NAME_OF = { arq: 'casa', electric: 'electrico', sanitary: 'sanitario', gas: 'gas', pluvial: 'pluvial', heating: 'calefaccion', structure: 'estructura' };
const analysesOfHouse = () => hs.house.levels.map((l, i) => (i === hs.level ? hs.analysis : analyzeLevel(l)));
const drawing = (mode = MODE_OF[hs.layer]) => buildHouseDrawing({ level: level(), analysis: hs.analysis, mode, house: hs.house });

function replaceHouse(next) {
  edit(() => { hs.house = next; hs.level = 0; hs.sel = []; });
  fitView();
}

async function openFile() {
  try {
    const text = await openTextFile({ filterName: 'Casa ORVEX', ext: 'orvexcasa' });
    if (text == null) return;
    const house = houseFromFileText(text);
    if (house) restoreAssets(assetsFromFileText(text));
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
  initToolbar();
  $('#h-3d').addEventListener('click', () => { hs.is3d = !hs.is3d; sync3d(); });
  initView3d({
    onWalkChange: (on) => {
      $('#h-3dwalk').setAttribute('aria-pressed', String(on));
      $('#h-hint').textContent = on ? HINT_WALK : HINT_ORBIT;
    },
  });
  $('#h-3dwalk').hidden = $('#h-3dsunbox').hidden = !hasGl(); // sin WebGL no hay recorrido ni sombras
  $('#h-3dwalk').addEventListener('click', () => toggleWalk3d());
  $('#h-3dsun').addEventListener('input', (e) => {
    const t = Number(e.target.value) / 100;
    const h = 7 + t * 12;
    $('#h-3dhour').textContent = `${Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;
    setSun3d(t);
  });
  $('#h-3droof').addEventListener('click', () => $('#h-3droof').setAttribute('aria-pressed', String(toggleRoof3d())));
  initSitePanel({ exportFile, drawing3d: () => analysesOfHouse() });
  initEstimatePanel({ exportFile, analyses: () => analysesOfHouse() });
  initFurnPanel();
  initWizard({ replaceHouse });
  initEmptyState();
  initUnderlayPanel();
  pruneAssets(hs.house);
  initDocsPanel({ exportFile, analyses: () => analysesOfHouse() });
  $('#h-3dreset').addEventListener('click', resetView3d);
  $('#h-3dcut').addEventListener('click', () => $('#h-3dcut').setAttribute('aria-pressed', String(toggleCut3d())));
  $('#h-pdf').addEventListener('click', () => exportFile({
    ext: 'pdf', filterName: 'Plano a escala (PDF)', mime: 'application/pdf', name: `orvex-${NAME_OF[hs.layer]}-${stamp()}`, make: () => toPdf(drawing(), { unlicensed: !isLicensed() }),
  }));
  $('#h-dxf').addEventListener('click', () => exportFile({
    ext: 'dxf', filterName: 'Dibujo CAD (DXF)', mime: 'application/dxf', name: `orvex-${NAME_OF[hs.layer]}-${stamp()}`, make: () => toDxf(drawing()),
  }));
  $('#h-rpdf').addEventListener('click', () => exportFile({
    ext: 'pdf', filterName: 'Plano de replanteo (PDF)', mime: 'application/pdf', name: `orvex-replanteo-${stamp()}`, make: () => toPdf(drawing('replanteo'), { unlicensed: !isLicensed() }),
  }));
  $('#h-rdxf').addEventListener('click', () => exportFile({
    ext: 'dxf', filterName: 'Plano de replanteo (DXF)', mime: 'application/dxf', name: `orvex-replanteo-${stamp()}`, make: () => toDxf(drawing('replanteo')),
  }));
  $('#h-export').addEventListener('click', () => exportFile({
    ext: 'orvexcasa', filterName: 'Casa ORVEX', mime: 'application/json', name: 'orvex-casa', make: () => houseToFileText(hs.house, bundleAssets(hs.house)),
  }));
  $('#h-import').addEventListener('click', openFile);
  $('#h-new').addEventListener('click', () => { replaceHouse(newHouse()); say('Casa nueva. Con Ctrl+Z volvés a la anterior.'); });
  on('house:changed', () => { if (hs.is3d) draw3d(); });
  on('house:show', () => setTimeout(() => { fitView(); if (hs.is3d) draw3d(); }, 30));
}
