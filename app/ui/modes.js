// Alterna entre diseñar un ambiente (con muebles) y diseñar una casa (muros, ambientes, niveles).
import { interpretRequest } from '../intent.js';
import { on, emit } from '../state.js';
import { $, say } from './dom.js';
import { applyConfig, submitForm } from './form.js';

export function showMode(mode) {
  const house = mode === 'house';
  $('main.layout').hidden = house;
  $('#house').hidden = !house;
  $('#mode-room').setAttribute('aria-pressed', String(!house));
  $('#mode-house').setAttribute('aria-pressed', String(house));
  if (house) emit('house:show');
}

// "Amoblar" un ambiente de la casa: se pasa al modo ambiente con sus medidas.
function furnish({ w, l, name }) {
  const meters = (cm) => (Math.round(cm / 5) * 5) / 100;
  const hint = /dormitorio|habitaci|cuarto|oficina|comedor|cocina|ba[ñn]o|lavadero|living/i.test(name || '') ? name : 'living';
  const { cfg } = interpretRequest(`${hint} de ${meters(w)} x ${meters(l)}`);
  if (!cfg) return;
  showMode('room');
  applyConfig(cfg);
  submitForm();
  say(`Ambiente de ${meters(w)} × ${meters(l)} m cargado. Revisá la ubicación de puertas y ventanas en el paso 3.`);
}

export function initModes() {
  $('#mode-room').addEventListener('click', () => showMode('room'));
  $('#mode-house').addEventListener('click', () => showMode('house'));
  on('furnish:room', furnish);
}
