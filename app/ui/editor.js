// Modo "Ajustar a mano": arrastrar, girar, eliminar y agregar muebles, con deshacer/rehacer.
import { PIECES } from '../catalog.js';
import { repose, rotateFacing, centerOf, findSpot, roomVoids } from '../engine/index.js';
import { state, cur, on, emit } from '../state.js';
import { $, clone } from './dom.js';
import { recompute, drawSheet } from './results.js';

const HISTORY_LIMIT = 100;
const SNAP_WALL = 10; // cm: a esta distancia un mueble se pega a la pared
const GRID = 5; // cm
const STEP_FINE = 5;
const STEP_COARSE = 25;

let drag = null;
const sheet = () => $('#sheet');
const msg = (text) => { $('#edit-msg').textContent = text; };

/* ---------- Historial ---------- */

function pushHistory(snapshot) {
  const v = cur();
  v.hist.push(snapshot);
  if (v.hist.length > HISTORY_LIMIT) v.hist.shift();
  v.fut = [];
}

// Aplica un cambio guardando antes el estado para poder deshacerlo.
function commit(mutate) {
  const v = cur();
  const snap = clone(v.placed);
  mutate(v);
  pushHistory(snap);
  v.edited = true;
  recompute();
}

// "Editada" significa que difiere de la propuesta original, no que se haya tocado alguna vez.
const differsFromOriginal = (v) => JSON.stringify(v.placed) !== JSON.stringify(v.orig);

function undo() {
  const v = cur();
  if (!v.hist.length) return;
  v.fut.push(clone(v.placed));
  v.placed = v.hist.pop();
  v.edited = differsFromOriginal(v);
  state.edit.sel = null;
  recompute();
}

function redo() {
  const v = cur();
  if (!v.fut.length) return;
  v.hist.push(clone(v.placed));
  v.placed = v.fut.pop();
  v.edited = differsFromOriginal(v);
  state.edit.sel = null;
  recompute();
}

function restoreOriginal() {
  const v = cur();
  if (!v.edited) return;
  pushHistory(clone(v.placed));
  v.placed = clone(v.orig);
  v.edited = false;
  state.edit.sel = null;
  recompute();
  msg('Se restauró la propuesta original.');
}

/* ---------- Selección y estado de la barra ---------- */

function select(i) {
  if (state.edit.sel === i) return;
  state.edit.sel = i;
  drawSheet();
  syncToolbar();
}

function focusSelected() {
  const g = state.edit.sel != null && $(`[data-i="${state.edit.sel}"]`, sheet());
  if (g) g.focus({ preventScroll: true });
}

function syncToolbar() {
  const { on: editing, sel } = state.edit;
  const v = cur();
  sheet().classList.toggle('editing', editing);
  $('#edit-bar').hidden = !editing;
  $('#edit-hint').hidden = !editing;
  $('#edit-toggle').setAttribute('aria-pressed', String(editing));
  $('#edit-toggle').textContent = editing ? 'Terminar edición' : 'Ajustar a mano';
  if (!v) return;
  $('#e-rotate').disabled = sel == null;
  $('#e-delete').disabled = sel == null;
  $('#e-undo').disabled = !v.hist.length;
  $('#e-redo').disabled = !v.fut.length;
  $('#e-reset').disabled = !v.edited;
}

/* ---------- Operaciones sobre un mueble ---------- */

// Mueve el centro y ajusta: dentro del ambiente, pegado a la pared si está cerca, o a la grilla.
function snapMove(p, cx, cy) {
  const { room } = state.cfg;
  const { x: x0, y: y0, w, h } = repose(p, cx, cy, p.facing).body;
  const fit = (v, size, len) => {
    const c = Math.min(Math.max(v, 0), Math.max(0, len - size));
    if (c < SNAP_WALL) return 0;
    if (len - (c + size) < SNAP_WALL) return len - size;
    return Math.round(c / GRID) * GRID;
  };
  const [x, y] = stickToVoids(fit(x0, w, room.w), fit(y0, h, room.l), w, h, room);
  return repose(p, x + w / 2, y + h / 2, p.facing);
}

// Si el mueble queda a menos de SNAP_WALL del borde de un vacío (recorte de una L), se pega a él.
function stickToVoids(x, y, w, h, room) {
  for (const v of roomVoids(room)) {
    const sameCols = x < v.x + v.w && x + w > v.x;
    const sameRows = y < v.y + v.h && y + h > v.y;
    if (sameCols) {
      if (Math.abs(y + h - v.y) < SNAP_WALL) y = v.y - h;
      else if (Math.abs(y - (v.y + v.h)) < SNAP_WALL) y = v.y + v.h;
    }
    if (sameRows) {
      if (Math.abs(x + w - v.x) < SNAP_WALL) x = v.x - w;
      else if (Math.abs(x - (v.x + v.w)) < SNAP_WALL) x = v.x + v.w;
    }
  }
  return [x, y];
}

function nudge(i, dx, dy) {
  commit((v) => {
    const c = centerOf(v.placed[i]);
    v.placed[i] = snapMove(v.placed[i], c.cx + dx, c.cy + dy);
  });
  focusSelected();
}

function rotate(i) {
  commit((v) => {
    const p = v.placed[i];
    const c = centerOf(p);
    v.placed[i] = repose(p, c.cx, c.cy, rotateFacing(p.facing));
  });
  focusSelected();
}

function remove(i) {
  commit((v) => { v.placed.splice(i, 1); });
  state.edit.sel = null;
  drawSheet();
  syncToolbar();
  $('#edit-toggle').focus();
  msg('Mueble eliminado.');
}

function add(id) {
  const spot = findSpot(state.cfg, cur().placed, id);
  if (!spot) { msg(`No hay lugar libre para ${PIECES[id].name.toLowerCase()}.`); return; }
  commit((v) => { v.placed.push(spot); });
  state.edit.sel = cur().placed.length - 1;
  drawSheet();
  syncToolbar();
  focusSelected();
  msg(`Se agregó: ${PIECES[id].name.toLowerCase()}. Arrastralo para acomodarlo.`);
}

/* ---------- Puntero (arrastre) ---------- */

function toPlanCoords(e) {
  const svg = $('svg', sheet());
  const pt = svg.createSVGPoint();
  pt.x = e.clientX;
  pt.y = e.clientY;
  return pt.matrixTransform(svg.getScreenCTM().inverse());
}

function onPointerDown(e) {
  if (!state.edit.on) return;
  const g = e.target.closest('[data-i]');
  if (!g) { select(null); return; }
  e.preventDefault();
  const i = Number(g.dataset.i);
  select(i);
  const c = centerOf(cur().placed[i]);
  const pt = toPlanCoords(e);
  drag = { i, dx: pt.x - c.cx, dy: pt.y - c.cy, moved: false, snapshot: clone(cur().placed), id: e.pointerId };
  try { sheet().setPointerCapture(e.pointerId); } catch { /* puntero sintético o ya liberado */ }
}

function onPointerMove(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const v = cur();
  const pt = toPlanCoords(e);
  const next = snapMove(v.placed[drag.i], pt.x - drag.dx, pt.y - drag.dy);
  const a = centerOf(v.placed[drag.i]);
  const b = centerOf(next);
  if (Math.abs(a.cx - b.cx) < 0.1 && Math.abs(a.cy - b.cy) < 0.1) return;
  if (!drag.moved) { drag.moved = true; pushHistory(drag.snapshot); v.edited = true; }
  v.placed[drag.i] = next;
  recompute();
}

function onPointerEnd(e) {
  if (!drag || e.pointerId !== drag.id) return;
  drag = null;
  syncToolbar();
}

/* ---------- Teclado ---------- */

function onKeyDown(e) {
  if (!state.edit.on) return;
  const g = e.target.closest?.('[data-i]');
  if (!g) return;
  const i = Number(g.dataset.i);
  const s = e.shiftKey ? STEP_COARSE : STEP_FINE;
  const moves = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] };
  if (moves[e.key]) { e.preventDefault(); nudge(i, ...moves[e.key]); }
  else if (e.key.toLowerCase() === 'r') { e.preventDefault(); rotate(i); }
  else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(i); }
  else if (e.key === 'Escape') { select(null); $('#edit-toggle').focus(); }
}

function onGlobalKeyDown(e) {
  if (!state.edit.on || !(e.ctrlKey || e.metaKey) || e.target.matches?.('input, textarea, select')) return;
  const k = e.key.toLowerCase();
  if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
  else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); redo(); }
}

/* ---------- Inicio ---------- */

export function initEditor() {
  $('#add-piece').replaceChildren(...Object.entries(PIECES).map(([id, p]) => Object.assign(document.createElement('option'), { value: id, textContent: p.name })));

  const s = sheet();
  s.addEventListener('pointerdown', onPointerDown);
  s.addEventListener('pointermove', onPointerMove);
  s.addEventListener('pointerup', onPointerEnd);
  s.addEventListener('pointercancel', onPointerEnd);
  s.addEventListener('keydown', onKeyDown);
  s.addEventListener('focusin', (e) => {
    const g = state.edit.on && e.target.closest?.('[data-i]');
    if (g) select(Number(g.dataset.i));
  });
  document.addEventListener('keydown', onGlobalKeyDown);

  $('#edit-toggle').addEventListener('click', () => {
    state.edit.on = !state.edit.on;
    state.edit.sel = null;
    if (state.edit.on) { state.view.mode = 'plan'; emit('view:changed'); } // editar solo se puede en el plano 2D
    msg('');
    drawSheet();
    syncToolbar();
  });
  $('#e-rotate').addEventListener('click', () => rotate(state.edit.sel));
  $('#e-delete').addEventListener('click', () => remove(state.edit.sel));
  $('#e-undo').addEventListener('click', undo);
  $('#e-redo').addEventListener('click', redo);
  $('#e-reset').addEventListener('click', restoreOriginal);
  $('#e-add').addEventListener('click', () => add($('#add-piece').value));

  on('variant:shown', syncToolbar);
  on('layout:changed', syncToolbar);
}
