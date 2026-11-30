// Caso de uso: generar propuestas para una configuración y mostrarlas.
import { generate } from '../engine/index.js';
import { saveLast } from '../storage.js';
import { state } from '../state.js';
import { initVariant, showResults, showErrors } from './results.js';

export function generateAndShow(cfg) {
  const res = generate(cfg);
  if (res.errors.length) {
    showErrors(res.errors);
    return false;
  }
  state.cfg = cfg;
  state.edit = { on: false, sel: null };
  showResults(res.variants.map((v) => initVariant(v, cfg)));
  saveLast(cfg);
  return true;
}
