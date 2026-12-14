// Piezas de formulario compartidas por los paneles del editor de casas.
import { el } from '../../ui/dom.js';
import { metersText } from '../../units.js';

export const metersToCm = (v) => Math.round(Number(v) * 100);
export const cmToMeters = metersText;

export function field(label, input) {
  const id = `f${Math.random().toString(36).slice(2, 7)}`;
  input.id = id;
  return el('div', { className: 'field' }, el('label', { htmlFor: id, text: label }), input);
}

export const numberInput = (value, props = {}) => Object.assign(document.createElement('input'), { type: 'number', value, ...props });
/** @param {string} text  @param {(e: MouseEvent) => void} [onclick] */
export const small = (text, onclick) => el('button', { type: 'button', className: 'btn ghost small', text, onclick });

export function selectInput(options, value) {
  const s = document.createElement('select');
  for (const [v, label] of options) s.append(Object.assign(document.createElement('option'), { value: v, textContent: label }));
  s.value = value;
  return s;
}
