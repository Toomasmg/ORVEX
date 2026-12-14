// Estado del editor de casas: la casa, el nivel, la herramienta, la selección, la vista y el historial.
// Es el único lugar donde viven; el resto se entera por eventos (house:changed, house:selection, house:view).
import { newHouse, newLevel, sanitizeHouse } from '../model.js';
import { INSTALLATIONS } from '../../installations/registry.js'; // registra las capas de instalaciones antes de leer ninguna casa
import '../../site/model.js'; // y los datos de toda la casa: terreno
import '../../roof/model.js'; // y techo
import '../../finishes/model.js'; // los acabados de cada nivel
import '../../underlay/model.js'; // plano de fondo para calcar
import '../../freewalls/model.js'; // muros en diagonal y curvos
import '../../furniture/model.js'; // muebles y cotas manuales: elementos del plano
import '../../dims/model.js';
import '../../documents/project.js'; // y los datos del proyecto y los cortes
import { analyzeLevel } from '../rooms.js';
import { emit } from '../../state.js';
import { loadHouse, saveHouse } from '../../storage.js';

const MAX_HISTORY = 100;
const SAVE_DELAY_MS = 400;

export const hs = {
  showCuts: false, // la pestaña Documentos está abierta: se dibujan las líneas de corte
  house: null,
  level: 0,
  layer: 'arq', // capa que se edita: 'arq' (arquitectura) | 'electric' | 'sanitary'
  tool: 'select',
  furnType: 'cama2', // mueble que se coloca con la herramienta Mueble
  furnRot: 0,
  calib: null, // puntos del plano de fondo que se están calibrando: [{ x, y }]
  sel: [], // elementos elegidos: [{ type: 'wall'|'opening'|'label'|'stair'|'point', id }]
  view: { x: -200, y: -200, w: 1400, h: 900 },
  hist: [],
  fut: [],
  analysis: null,
  is3d: false,
  rot: 0,
  thick: 15,
  snap: true, // imán a la grilla y a las esquinas (Alt lo apaga un momento)
  visible: Object.fromEntries(Object.keys(INSTALLATIONS).map((k) => [k, true])), // capas de instalación que se muestran
  locked: Object.fromEntries(['arq', ...Object.keys(INSTALLATIONS)].map((k) => [k, false])), // capas bloqueadas: no se pueden elegir ni mover
  clip: null, // portapapeles: { level, items, layer, pastes }
};

export const level = () => hs.house.levels[hs.level];
const snapshot = () => JSON.stringify(hs.house);

function reanalyze() {
  hs.analysis = analyzeLevel(level());
}

let saveTimer = 0;
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = /** @type {any} */ (setTimeout)(() => saveHouse(hs.house), SAVE_DELAY_MS);
}

function changed() {
  reanalyze();
  scheduleSave();
  emit('house:changed');
}

// Reemplaza toda la casa (al abrir un archivo o empezar de cero).
export function setHouse(house) {
  hs.house = house;
  hs.level = 0;
  hs.sel = [];
  hs.hist = [];
  hs.fut = [];
  changed();
}

export function initStore() {
  setHouse(loadHouse() || newHouse());
}

// Aplica un cambio. `fn` devuelve false si no se pudo (entonces la casa queda como estaba).
export function edit(fn) {
  const before = snapshot();
  const ok = fn(hs.house, level());
  if (ok === false) { hs.house = JSON.parse(before); return false; }
  hs.hist.push(before);
  if (hs.hist.length > MAX_HISTORY) hs.hist.shift();
  hs.fut = [];
  changed();
  return true;
}

// Arrastres: se parte siempre de la casa original y se aplica el desplazamiento total, sin llenar el historial.
export function beginDrag() {
  const before = snapshot();
  return {
    before,
    apply(fn) {
      hs.house = JSON.parse(before);
      const ok = fn(hs.house, level());
      if (ok === false) hs.house = JSON.parse(before);
      reanalyze();
      return ok !== false;
    },
    end() {
      if (snapshot() === before) return;
      hs.hist.push(before);
      if (hs.hist.length > MAX_HISTORY) hs.hist.shift();
      hs.fut = [];
      changed();
    },
  };
}

export function undo() {
  if (!hs.hist.length) return;
  hs.fut.push(snapshot());
  hs.house = JSON.parse(hs.hist.pop());
  hs.level = Math.min(hs.level, hs.house.levels.length - 1);
  hs.sel = [];
  changed();
  emit('house:selection');
}

export function redo() {
  if (!hs.fut.length) return;
  hs.hist.push(snapshot());
  hs.house = JSON.parse(hs.fut.pop());
  hs.sel = [];
  changed();
  emit('house:selection');
}

// `sel`: null, un elemento o una lista de elementos.
export function select(sel) {
  hs.sel = sel == null ? [] : Array.isArray(sel) ? sel : [sel];
  emit('house:selection');
}

export function setLayer(layer) {
  hs.layer = layer;
  if (layer !== 'arq') hs.visible[layer] = true;
  hs.tool = 'select';
  hs.sel = [];
  emit('house:layer');
  emit('house:tool');
  emit('house:selection');
}

export function setTool(tool) {
  hs.tool = tool;
  hs.sel = [];
  emit('house:tool');
  emit('house:selection');
}

export function setLevel(index) {
  hs.level = Math.max(0, Math.min(hs.house.levels.length - 1, index));
  hs.sel = [];
  reanalyze();
  emit('house:level');
  emit('house:selection');
  emit('house:changed');
}

export const sanitize = sanitizeHouse;

const LEVEL_NAMES = ['Planta baja', 'Planta alta'];
const MAX_LEVELS = 6;

export function nextLevel() {
  if (hs.house.levels.length >= MAX_LEVELS) return;
  edit((h) => { h.levels.push(newLevel(h, LEVEL_NAMES[h.levels.length] ?? `Nivel ${h.levels.length + 1}`)); });
  setLevel(hs.house.levels.length - 1);
}

export function removeLevel() {
  if (hs.house.levels.length < 2) return;
  const idx = hs.level;
  edit((h) => { h.levels.splice(idx, 1); hs.level = Math.min(idx, h.levels.length - 1); });
  setLevel(hs.level);
}

// Cambia el nombre o la altura del nivel actual.
export function renameLevel(patch) {
  edit((h, l) => { Object.assign(l, patch); });
}

// El único elemento elegido (para mostrar sus propiedades), o null si no hay uno solo.
export const one = () => (hs.sel.length === 1 ? hs.sel[0] : null);

export function toggleVisible(layer) {
  hs.visible[layer] = !hs.visible[layer];
  if (!hs.visible[layer] && hs.layer === layer) hs.layer = 'arq';
  hs.sel = [];
  emit('house:layer');
  emit('house:tool');
  emit('house:selection');
}

export function toggleLocked(layer) {
  hs.locked[layer] = !hs.locked[layer];
  if (hs.locked[layer]) { hs.sel = []; emit('house:selection'); }
  emit('house:layer');
}

export function toggleSnap() {
  hs.snap = !hs.snap;
  emit('house:view');
}
