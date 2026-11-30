// Formulario de datos del ambiente: construcción, lectura y carga de una configuración.
import { USES, STYLES } from '../catalog.js';
import { $, $$ } from './dom.js';
import {
  addOpening, addDefaultOpenings, clearOpenings, readOpenings, validateOpenings, initOpenings,
} from './openings.js';

const BUSY_PAINT_MS = 30;
const form = () => $('#form');

function choice(type, name, value, title, sub, checked) {
  const label = document.createElement('label');
  label.className = 'card';
  label.innerHTML = `<input type="${type}" name="${name}" value="${value}"${checked ? ' checked' : ''}><b></b>${sub ? '<small></small>' : ''}`;
  $('b', label).textContent = title;
  if (sub) $('small', label).textContent = sub;
  return label;
}

function buildUses() {
  const box = $('#uses');
  Object.entries(USES).forEach(([id, u], i) => box.append(choice('radio', 'use', id, u.label, u.hint, i === 0)));
  box.addEventListener('change', buildFurniture);
}

function buildStyles() {
  const box = $('#styles');
  Object.entries(STYLES).forEach(([id, s], i) => {
    const c = choice('radio', 'style', id, s.label, '', i === 0);
    const dots = document.createElement('span');
    dots.className = 'dots';
    dots.setAttribute('aria-hidden', 'true');
    dots.innerHTML = s.swatch.map((col) => `<i style="background:${col}"></i>`).join('');
    c.prepend(dots);
    box.append(c);
  });
}

function buildFurniture() {
  const use = USES[new FormData(form()).get('use')];
  const mainTitle = Object.assign(document.createElement('p'), { className: 'sub', textContent: use.mainLabel });
  const cards = Object.assign(document.createElement('div'), { className: 'cards' });
  cards.style.gridTemplateColumns = '1fr';
  const def = use.defMain || use.main[0].id;
  use.main.forEach((m) => cards.append(choice('radio', 'main', m.id, m.label, '', m.id === def)));

  const extrasTitle = Object.assign(document.createElement('p'), { className: 'sub', textContent: 'Además' });
  const checks = Object.assign(document.createElement('div'), { className: 'checks' });
  use.extras.forEach((e) => {
    const l = document.createElement('label');
    l.className = 'check';
    l.innerHTML = `<input type="checkbox" name="extra" value="${e.id}"${e.def ? ' checked' : ''}><span></span>`;
    $('span', l).textContent = e.label;
    checks.append(l);
  });
  $('#furniture').replaceChildren(mainTitle, cards, extrasTitle, checks);
}

export function readConfig() {
  const fd = new FormData(form());
  const cm = (v) => Math.round(Number(v) * 100);
  return {
    use: fd.get('use'),
    main: fd.get('main'),
    extras: fd.getAll('extra'),
    style: fd.get('style'),
    room: { w: cm(fd.get('w')), l: cm(fd.get('l')) },
    openings: readOpenings(),
  };
}

// `cfg` debe venir ya validado (sanitizeConfig): los valores se usan en selectores.
export function applyConfig(cfg) {
  $(`input[name=use][value="${cfg.use}"]`, form()).checked = true;
  buildFurniture();
  $(`input[name=main][value="${cfg.main}"]`, form()).checked = true;
  $$('input[name=extra]', form()).forEach((c) => { c.checked = cfg.extras.includes(c.value); });
  $(`input[name=style][value="${cfg.style}"]`, form()).checked = true;
  $('#w').value = cfg.room.w / 100;
  $('#l').value = cfg.room.l / 100;
  clearOpenings();
  cfg.openings.forEach((o) => addOpening({ type: o.type, wall: o.wall, pos: o.pos / 100, width: o.width / 100 }));
  validateOpenings();
}

export const submitForm = () => form().requestSubmit();

// `onSubmit(cfg)` recibe la configuración ya leída y con el formulario validado.
export function initForm({ onSubmit, initial }) {
  buildUses();
  buildStyles();
  buildFurniture();
  initOpenings();
  if (initial) applyConfig(initial);
  else addDefaultOpenings();

  form().addEventListener('submit', (e) => {
    e.preventDefault();
    validateOpenings();
    if (!form().checkValidity()) { form().reportValidity(); return; }
    const btn = $('#go');
    btn.setAttribute('aria-busy', 'true');
    // El cálculo es rápido, pero cedemos un instante para que el botón muestre el estado.
    setTimeout(() => {
      try { onSubmit(readConfig()); } finally { btn.removeAttribute('aria-busy'); }
    }, BUSY_PAINT_MS);
  });
}
