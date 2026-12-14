// Medidas del ambiente en el formulario: ancho, largo y recorte de esquina (forma de L).
import { CORNERS } from '../catalog.js';
import { roomVoids, overlap } from '../engine/index.js';
import { $, $$, choice } from './dom.js';

// ¿La persona ya tocó las medidas o aberturas? Si no, al cambiar de ambiente se cargan las típicas.
export const formState = { dirty: false };

const cm = (v) => Math.round(Number(v) * 100);
const MIN_LEFT_M = 1; // el recorte tiene que dejar al menos 1 m de ambiente

export function readRoom() {
  const room = { w: cm($('#w').value), l: cm($('#l').value) };
  if ($('#l-shape').checked) {
    room.notch = { corner: $('input[name=ncorner]:checked').value, w: cm($('#nw').value), l: cm($('#nl').value) };
  }
  const columns = $$('.column').map((li) => ({
    x: cm($('[name=cx]', li).value), y: cm($('[name=cy]', li).value),
    w: cm($('[name=cw]', li).value), l: cm($('[name=cl]', li).value),
  }));
  if (columns.length) room.columns = columns;
  return room;
}

const MAX_COLUMNS = 6;

export function addColumn({ x = 0, y = 0, w = 0.3, l = 0.3 } = {}) {
  if ($$('.column').length >= MAX_COLUMNS) return;
  const li = document.createElement('li');
  li.className = 'column';
  const id = `c${Math.random().toString(36).slice(2, 8)}`;
  const field = (name, label, step, min) => `<div class="field"><label for="${id}${name}">${label}</label>`
    + `<input id="${id}${name}" name="${name}" type="number" inputmode="decimal" step="${step}" min="${min}" max="12" required></div>`;
  li.innerHTML = field('cx', 'Desde la izquierda (m)', 0.05, 0) + field('cy', 'Desde arriba (m)', 0.05, 0)
    + field('cw', 'Ancho (m)', 0.05, 0.1) + field('cl', 'Largo (m)', 0.05, 0.1)
    + '<button type="button" class="btn ghost small remove">Quitar</button>';
  [['cx', x], ['cy', y], ['cw', w], ['cl', l]].forEach(([n, v]) => { $(`[name=${n}]`, li).value = v; });
  $('#columns').append(li);
  $('#add-column').disabled = $$('.column').length >= MAX_COLUMNS;
}

export function clearColumns() {
  $('#columns').replaceChildren();
  $('#add-column').disabled = false;
}

// Una columna no puede salirse del ambiente ni pisar el recorte u otra columna.
export function validateColumns() {
  const room = readRoom();
  const ok = Number.isFinite(room.w) && Number.isFinite(room.l);
  const notch = ok && room.notch ? roomVoids({ w: room.w, l: room.l, notch: room.notch })[0] : null;
  const boxes = [];
  $$('.column').forEach((li) => {
    const f = (n) => cm($(`[name=${n}]`, li).value);
    const box = { x: f('cx'), y: f('cy'), w: f('cw'), h: f('cl') };
    let msg = '';
    if (!ok || Object.values(box).some((v) => !Number.isFinite(v))) msg = '';
    else if (box.x + box.w > room.w || box.y + box.h > room.l) msg = 'La columna se sale del ambiente. Revisá la posición o el tamaño.';
    else if ((notch && overlap(box, notch)) || boxes.some((b) => overlap(box, b))) msg = 'La columna se pisa con el recorte o con otra columna.';
    $('[name=cx]', li).setCustomValidity(msg);
    boxes.push(box);
  });
}

function showNotch(on) {
  $('#l-shape').checked = on;
  $('#l-shape').setAttribute('aria-expanded', String(on));
  $('#l-fields').hidden = !on;
  // Los campos ocultos se deshabilitan para que no bloqueen el envío del formulario.
  ['#nw', '#nl', '#corners input'].forEach((sel) => document.querySelectorAll(sel).forEach((el) => { /** @type {HTMLInputElement} */ (el).disabled = !on; }));
}

// `room` viene validado (sanitizeConfig); medidas en cm.
export function writeRoom(room) {
  $('#w').value = room.w / 100;
  $('#l').value = room.l / 100;
  showNotch(Boolean(room.notch));
  clearColumns();
  (room.columns || []).forEach((c) => addColumn({ x: c.x / 100, y: c.y / 100, w: c.w / 100, l: c.l / 100 }));
  if (room.notch) {
    $(`input[name=ncorner][value="${room.notch.corner}"]`).checked = true;
    $('#nw').value = room.notch.w / 100;
    $('#nl').value = room.notch.l / 100;
  }
}

export function validateNotch() {
  const nw = $('#nw'), nl = $('#nl');
  if (!$('#l-shape').checked) { nw.setCustomValidity(''); nl.setCustomValidity(''); return; }
  const W = $('#w').valueAsNumber, L = $('#l').valueAsNumber;
  const msg = (v, total, what) => (v > total - MIN_LEFT_M ? `El recorte tiene que ser más ${what} que el ambiente: dejá al menos 1 m.` : '');
  nw.setCustomValidity(msg(nw.valueAsNumber, W, 'angosto'));
  nl.setCustomValidity(msg(nl.valueAsNumber, L, 'corto'));
}

export function initRoom() {
  const corners = $('#corners');
  Object.entries(CORNERS).forEach(([id, label], i) => corners.append(choice('radio', 'ncorner', id, label, '', i === 1)));
  showNotch(false);
  $('#l-shape').addEventListener('change', (e) => { showNotch(e.target.checked); validateNotch(); });
  $('#add-column').addEventListener('click', () => {
    addColumn({ x: 0, y: 0 });
    $('[name=cx]', $$('.column').at(-1)).focus();
    formState.dirty = true;
    validateColumns();
  });
  $('#columns').addEventListener('click', (e) => {
    if (!e.target.matches('.remove')) return;
    const li = e.target.closest('.column');
    const next = li.nextElementSibling || li.previousElementSibling;
    li.remove();
    $('#add-column').disabled = false;
    (next ? $('input', next) : $('#add-column')).focus();
    formState.dirty = true;
    validateColumns();
  });
}
