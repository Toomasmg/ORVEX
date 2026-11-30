// Alterna entre el plano 2D y la vista 3D, y gira la vista 3D de a un cuarto de vuelta.
import { VIEWS } from '../render/iso.js';
import { state, on } from '../state.js';
import { $, say } from './dom.js';
import { drawSheet } from './results.js';

function sync() {
  const is3d = state.view.mode === '3d';
  $('#view3d').setAttribute('aria-pressed', String(is3d));
  $('#view3d').textContent = is3d ? 'Volver al plano 2D' : 'Ver en 3D';
  $('#view-rot').hidden = !is3d;
}

export function initView3d() {
  $('#view3d').addEventListener('click', () => {
    if (state.edit.on) $('#edit-toggle').click(); // sale de la edición
    state.view.mode = state.view.mode === '3d' ? 'plan' : '3d';
    sync();
    drawSheet();
    say(state.view.mode === '3d' ? 'Vista 3D.' : 'Plano 2D.');
  });
  $('#view-rot').addEventListener('click', () => {
    state.view.rot = (state.view.rot + 1) % VIEWS;
    drawSheet();
    say(`Vista desde la esquina ${state.view.rot + 1} de ${VIEWS}.`);
  });
  on('view:changed', sync);
  sync();
}
