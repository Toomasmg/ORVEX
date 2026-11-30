// Medidas del ambiente en el formulario: ancho, largo y recorte de esquina (forma de L).
import { CORNERS } from '../catalog.js';
import { $, choice } from './dom.js';

// ¿La persona ya tocó las medidas o aberturas? Si no, al cambiar de ambiente se cargan las típicas.
export const formState = { dirty: false };

const cm = (v) => Math.round(Number(v) * 100);
const MIN_LEFT_M = 1; // el recorte tiene que dejar al menos 1 m de ambiente

export function readRoom() {
  const room = { w: cm($('#w').value), l: cm($('#l').value) };
  if ($('#l-shape').checked) {
    room.notch = { corner: $('input[name=ncorner]:checked').value, w: cm($('#nw').value), l: cm($('#nl').value) };
  }
  return room;
}

function showNotch(on) {
  $('#l-shape').checked = on;
  $('#l-shape').setAttribute('aria-expanded', String(on));
  $('#l-fields').hidden = !on;
  // Los campos ocultos se deshabilitan para que no bloqueen el envío del formulario.
  ['#nw', '#nl', '#corners input'].forEach((sel) => document.querySelectorAll(sel).forEach((el) => { el.disabled = !on; }));
}

// `room` viene validado (sanitizeConfig); medidas en cm.
export function writeRoom(room) {
  $('#w').value = room.w / 100;
  $('#l').value = room.l / 100;
  showNotch(Boolean(room.notch));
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
}
