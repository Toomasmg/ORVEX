// Formulario de datos del ambiente: construcción, lectura y carga de una configuración.
import { USES, STYLES } from '../catalog.js';
import { $, $$, choice } from './dom.js';
import { addOpening, clearOpenings, readOpenings, validateOpenings, initOpenings } from './openings.js';
import { formState, readRoom, writeRoom, validateNotch, validateColumns, initRoom } from './room.js';

const BUSY_PAINT_MS = 30;
const form = () => $('#form');
const currentUse = () => new FormData(form()).get('use');

function buildUses() {
  const box = $('#uses');
  Object.entries(USES).forEach(([id, u], i) => box.append(choice('radio', 'use', id, u.label, u.hint, i === 0)));
  box.addEventListener('change', () => {
    buildFurniture();
    if (!formState.dirty) applyUseDefaults(currentUse());
  });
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
  const use = USES[currentUse()];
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

// Medidas y aberturas típicas del ambiente elegido (mientras la persona no haya tocado las suyas).
function applyUseDefaults(useId) {
  const { room, openings } = USES[useId].defaults;
  writeRoom(room);
  clearOpenings();
  openings.forEach((o) => addOpening({ type: o.type, wall: o.wall, pos: o.pos / 100, width: o.width / 100 }));
  validateOpenings();
}

export function readConfig() {
  const fd = new FormData(form());
  return {
    use: fd.get('use'),
    main: fd.get('main'),
    extras: fd.getAll('extra'),
    style: fd.get('style'),
    room: readRoom(),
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
  writeRoom(cfg.room);
  clearOpenings();
  cfg.openings.forEach((o) => addOpening({ type: o.type, wall: o.wall, pos: o.pos / 100, width: o.width / 100 }));
  formState.dirty = true; // lo cargado no se pisa al cambiar de ambiente
  validateNotch();
  validateColumns();
  validateOpenings();
}

export const submitForm = () => form().requestSubmit();

// `onSubmit(cfg)` recibe la configuración ya leída y con el formulario validado.
export function initForm({ onSubmit, initial }) {
  buildUses();
  buildStyles();
  buildFurniture();
  initRoom();
  initOpenings({ onEdit: () => { formState.dirty = true; } });
  if (initial) applyConfig(initial);
  else applyUseDefaults(currentUse());

  const f = form();
  f.addEventListener('input', (e) => {
    if (e.target.matches('#w, #l, #nw, #nl, [name=opos], [name=owidth], .column input')) formState.dirty = true;
    validateNotch();
    validateColumns();
  });
  f.addEventListener('change', (e) => {
    if (e.target.matches('#l-shape, [name=ncorner], [name=otype], [name=owall]')) formState.dirty = true;
    validateNotch();
    validateColumns();
    validateOpenings();
  });

  f.addEventListener('submit', (e) => {
    e.preventDefault();
    validateNotch();
    validateColumns();
    validateOpenings();
    if (!f.checkValidity()) { f.reportValidity(); return; }
    const btn = $('#go');
    btn.setAttribute('aria-busy', 'true');
    // El cálculo es rápido, pero cedemos un instante para que el botón muestre el estado.
    setTimeout(() => {
      try { onSubmit(readConfig()); } finally { btn.removeAttribute('aria-busy'); }
    }, BUSY_PAINT_MS);
  });
}
