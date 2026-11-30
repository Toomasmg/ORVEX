// "Contanos qué querés": convierte un pedido escrito en datos del formulario y genera las propuestas.
import { interpretRequest } from '../intent.js';
import { $, el } from './dom.js';
import { applyConfig, submitForm } from './form.js';

function show({ understood, notes, ok }) {
  const out = $('#ask-out');
  const items = notes.map((n) => el('li', { text: n }));
  out.replaceChildren(
    el('p', { text: ok ? `Entendí: ${understood.join(' · ')}.` : notes[0] }),
    ...(ok ? [el('ul', {}, ...items)] : []),
  );
  out.hidden = false;
}

function run() {
  const result = interpretRequest($('#ask-text').value);
  if (!result.cfg) { show({ ...result, ok: false }); return; }
  applyConfig(result.cfg);
  show({ ...result, ok: true });
  submitForm();
}

export function initAssistant() {
  $('#ask-go').addEventListener('click', run);
  $('#ask-text').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(); }
  });
}
