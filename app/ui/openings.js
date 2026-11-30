// Lista editable de puertas y ventanas del formulario.
import { $, $$, nf } from './dom.js';

const WALL_OPTIONS = [['N', 'Arriba'], ['E', 'Derecha'], ['S', 'Abajo'], ['W', 'Izquierda']];
const list = () => $('#openings');

export function addOpening({ type = 'door', wall = 'S', pos = 0.3, width = 0.8 } = {}) {
  const li = document.createElement('li');
  li.className = 'opening';
  const id = `o${Math.random().toString(36).slice(2, 8)}`;
  li.innerHTML = `
    <div class="field"><label for="${id}t">Tipo</label>
      <select id="${id}t" name="otype"><option value="door">Puerta</option><option value="window">Ventana</option></select></div>
    <div class="field"><label for="${id}w">Pared</label>
      <select id="${id}w" name="owall">${WALL_OPTIONS.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></div>
    <div class="field"><label for="${id}p" data-pos>Desde el borde izquierdo (m)</label>
      <input id="${id}p" name="opos" type="number" inputmode="decimal" step="0.05" min="0" max="12" required></div>
    <div class="field"><label for="${id}a">Ancho (m)</label>
      <input id="${id}a" name="owidth" type="number" inputmode="decimal" step="0.05" min="0.5" max="4" required></div>
    <button type="button" class="btn ghost small remove">Quitar</button>`;
  $('[name=otype]', li).value = type;
  $('[name=owall]', li).value = wall;
  $('[name=opos]', li).value = pos;
  $('[name=owidth]', li).value = width;
  list().append(li);
  refreshLabel(li);
  renumber();
}

export function addDefaultOpenings() {
  addOpening({ type: 'door', wall: 'S', pos: 0.3, width: 0.8 });
  addOpening({ type: 'window', wall: 'N', pos: 1.3, width: 1.6 });
}

export const clearOpenings = () => list().replaceChildren();

export function readOpenings() {
  const cm = (v) => Math.round(Number(v) * 100);
  return $$('.opening').map((li) => ({
    type: $('[name=otype]', li).value,
    wall: $('[name=owall]', li).value,
    pos: cm($('[name=opos]', li).value),
    width: cm($('[name=owidth]', li).value),
  }));
}

// Marca como inválida toda abertura que se sale de su pared (mensaje nativo del navegador).
export function validateOpenings() {
  const W = $('#w').valueAsNumber, L = $('#l').valueAsNumber;
  $$('.opening').forEach((li) => {
    const posEl = $('[name=opos]', li);
    const wall = $('[name=owall]', li).value;
    const len = wall === 'N' || wall === 'S' ? W : L;
    const pos = posEl.valueAsNumber, width = $('[name=owidth]', li).valueAsNumber;
    posEl.setCustomValidity(
      Number.isFinite(len) && pos + width > len + 0.001
        ? `La abertura se sale de la pared (mide ${nf.format(len)} m). Achicá el ancho o acercala al borde.`
        : '',
    );
  });
}

function renumber() {
  $$('.opening').forEach((li, i) => $('.remove', li).setAttribute('aria-label', `Quitar abertura ${i + 1}`));
}

function refreshLabel(li) {
  const wall = $('[name=owall]', li).value;
  $('[data-pos]', li).textContent = wall === 'N' || wall === 'S' ? 'Desde el borde izquierdo (m)' : 'Desde el borde de arriba (m)';
}

export function initOpenings() {
  $('#add-opening').addEventListener('click', () => {
    addOpening({ type: 'window', wall: 'N', pos: 0.5, width: 1.2 });
    $('select', $$('.opening').at(-1)).focus();
  });

  list().addEventListener('click', (e) => {
    if (!e.target.matches('.remove')) return;
    const li = e.target.closest('.opening');
    const next = li.nextElementSibling || li.previousElementSibling;
    li.remove();
    renumber();
    (next ? $('select', next) : $('#add-opening')).focus();
  });

  const form = $('#form');
  form.addEventListener('input', validateOpenings);
  form.addEventListener('change', (e) => {
    if (e.target.matches('[name=owall]')) refreshLabel(e.target.closest('.opening'));
    validateOpenings();
  });
}
