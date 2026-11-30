import { USES, STYLES } from './catalog.js';
import { generate, summarize } from './engine.js';
import { renderPlan, fmtM } from './render.js';

const $ = (sel, root = document) => root.querySelector(sel);
const form = $('#form');
const WALL_OPTS = [['N', 'Arriba'], ['E', 'Derecha'], ['S', 'Abajo'], ['W', 'Izquierda']];
const state = { variants: [], current: 0, cfg: null };

const nf = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 });
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Construcción del formulario ---------- */

function card(type, name, value, title, sub, checked) {
  const label = document.createElement('label');
  label.className = 'card';
  label.innerHTML = `<input type="${type}" name="${name}" value="${value}"${checked ? ' checked' : ''}><b></b>${sub ? '<small></small>' : ''}`;
  $('b', label).textContent = title;
  if (sub) $('small', label).textContent = sub;
  return label;
}

function buildUses() {
  const box = $('#uses');
  Object.entries(USES).forEach(([id, u], i) => box.append(card('radio', 'use', id, u.label, u.hint, i === 0)));
  box.addEventListener('change', () => buildFurniture());
}

function buildStyles() {
  const box = $('#styles');
  Object.entries(STYLES).forEach(([id, s], i) => {
    const c = card('radio', 'style', id, s.label, '', i === 0);
    const dots = document.createElement('span');
    dots.className = 'dots';
    dots.setAttribute('aria-hidden', 'true');
    dots.innerHTML = s.swatch.map((col) => `<i style="background:${col}"></i>`).join('');
    c.prepend(dots);
    box.append(c);
  });
}

function buildFurniture() {
  const use = USES[new FormData(form).get('use')];
  const box = $('#furniture');
  box.replaceChildren();
  const h = document.createElement('p');
  h.className = 'sub';
  h.textContent = use.mainLabel;
  const cards = document.createElement('div');
  cards.className = 'cards';
  cards.style.gridTemplateColumns = '1fr';
  const def = use.defMain || use.main[0].id;
  use.main.forEach((m) => cards.append(card('radio', 'main', m.id, m.label, '', m.id === def)));
  const h2 = document.createElement('p');
  h2.className = 'sub';
  h2.textContent = 'Además';
  const checks = document.createElement('div');
  checks.className = 'checks';
  use.extras.forEach((e) => {
    const l = document.createElement('label');
    l.className = 'check';
    l.innerHTML = `<input type="checkbox" name="extra" value="${e.id}"${e.def ? ' checked' : ''}><span></span>`;
    $('span', l).textContent = e.label;
    checks.append(l);
  });
  box.append(h, cards, h2, checks);
}

/* ---------- Aberturas ---------- */

function addOpening({ type = 'door', wall = 'S', pos = 0.3, width = 0.8 } = {}) {
  const li = document.createElement('li');
  li.className = 'opening';
  const id = `o${Math.random().toString(36).slice(2, 8)}`;
  li.innerHTML = `
    <div class="field"><label for="${id}t">Tipo</label>
      <select id="${id}t" name="otype"><option value="door">Puerta</option><option value="window">Ventana</option></select></div>
    <div class="field"><label for="${id}w">Pared</label>
      <select id="${id}w" name="owall">${WALL_OPTS.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></div>
    <div class="field"><label for="${id}p" data-pos>Desde el borde izquierdo (m)</label>
      <input id="${id}p" name="opos" type="number" inputmode="decimal" step="0.05" min="0" max="12" required></div>
    <div class="field"><label for="${id}a">Ancho (m)</label>
      <input id="${id}a" name="owidth" type="number" inputmode="decimal" step="0.05" min="0.5" max="4" required></div>
    <button type="button" class="btn ghost small remove">Quitar</button>`;
  $('[name=otype]', li).value = type;
  $('[name=owall]', li).value = wall;
  $('[name=opos]', li).value = pos;
  $('[name=owidth]', li).value = width;
  $('#openings').append(li);
  refreshOpening(li);
  renumber();
}

function renumber() {
  [...document.querySelectorAll('.opening')].forEach((li, i) => {
    $('.remove', li).setAttribute('aria-label', `Quitar abertura ${i + 1}`);
  });
}

function refreshOpening(li) {
  const wall = $('[name=owall]', li).value;
  $('[data-pos]', li).textContent = wall === 'N' || wall === 'S' ? 'Desde el borde izquierdo (m)' : 'Desde el borde de arriba (m)';
}

function validateOpenings() {
  const W = $('#w').valueAsNumber, L = $('#l').valueAsNumber;
  document.querySelectorAll('.opening').forEach((li) => {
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

/* ---------- Lectura de datos ---------- */

function readConfig() {
  const fd = new FormData(form);
  const cm = (v) => Math.round(Number(v) * 100);
  const openings = [...document.querySelectorAll('.opening')].map((li) => ({
    type: $('[name=otype]', li).value,
    wall: $('[name=owall]', li).value,
    pos: cm($('[name=opos]', li).value),
    width: cm($('[name=owidth]', li).value),
  }));
  return {
    use: fd.get('use'),
    main: fd.get('main'),
    extras: fd.getAll('extra'),
    style: fd.get('style'),
    room: { w: cm(fd.get('w')), l: cm(fd.get('l')) },
    openings,
  };
}

/* ---------- Resultados ---------- */

function showErrors(list) {
  const box = $('#errors');
  box.innerHTML = '<b>No pudimos armar las propuestas.</b><ul></ul>';
  list.forEach((t) => { const li = document.createElement('li'); li.textContent = t; $('ul', box).append(li); });
  box.hidden = false;
  $('#out').hidden = true;
  box.focus();
}

function showVariant(i) {
  state.current = i;
  const v = state.variants[i];
  const { cfg } = state;
  $('#tabs').querySelectorAll('button').forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
  $('#vtitle').textContent = `${v.label}: ${v.title}`;
  $('#sheet').innerHTML = renderPlan({ room: cfg.room, openings: cfg.openings, variant: v, styleId: cfg.style });

  const m = v.metrics;
  const stats = [
    ['Superficie', `${nf.format(m.areaM2)} m²`],
    ['Ocupado por muebles', `${Math.round(m.occupiedPct)}%`],
    ['Libre y alcanzable', `${Math.round(m.reachablePct)}%`],
  ];
  if (m.tvDist != null) stats.push(['Sofá a TV', fmtM(m.tvDist)]);
  $('#stats').innerHTML = stats.map(([k, val]) => `<div class="stat"><dt>${k}</dt><dd>${val}</dd></div>`).join('');

  const warns = $('#warns');
  warns.replaceChildren();
  v.warnings.forEach((t) => { const li = document.createElement('li'); li.textContent = t; warns.append(li); });
  $('#warn-wrap').hidden = v.warnings.length === 0;

  $('#list').innerHTML = summarize(v)
    .map((r) => `<tr><td>${r.name}</td><td>${r.w} × ${r.d}</td><td>${r.n}</td></tr>`)
    .join('');

  const st = STYLES[cfg.style];
  $('#style-h').textContent = `Estilo ${st.label.toLowerCase()}`;
  $('#swatches').innerHTML = st.swatch.map((c) => `<i style="background:${c}"></i>`).join('');
  $('#tips').innerHTML = st.tips.map((t) => `<li>${t}</li>`).join('');
}

function showResults(res) {
  $('#errors').hidden = true;
  state.variants = res.variants;
  const tabs = $('#tabs');
  tabs.replaceChildren();
  res.variants.forEach((v, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tab';
    b.textContent = v.label;
    b.addEventListener('click', () => showVariant(i));
    tabs.append(b);
  });
  $('#out').hidden = false;
  showVariant(0);
  $('#live').textContent = `${res.variants.length} propuestas generadas.`;
}

/* ---------- Eventos ---------- */

form.addEventListener('input', validateOpenings);
form.addEventListener('change', (e) => {
  if (e.target.matches('[name=owall]')) refreshOpening(e.target.closest('.opening'));
  validateOpenings();
});

$('#add-opening').addEventListener('click', () => {
  addOpening({ type: 'window', wall: 'N', pos: 0.5, width: 1.2 });
  const last = [...document.querySelectorAll('.opening')].at(-1);
  $('select', last).focus();
});

$('#openings').addEventListener('click', (e) => {
  if (!e.target.matches('.remove')) return;
  const li = e.target.closest('.opening');
  const next = li.nextElementSibling || li.previousElementSibling;
  li.remove();
  renumber();
  (next ? $('select', next) : $('#add-opening')).focus();
});

form.addEventListener('submit', (e) => {
  e.preventDefault();
  validateOpenings();
  if (!form.checkValidity()) { form.reportValidity(); return; }
  const btn = $('#go');
  btn.setAttribute('aria-busy', 'true');
  // El cálculo es rápido, pero cedemos un frame para que el botón muestre el estado.
  requestAnimationFrame(() => setTimeout(() => {
    const cfg = readConfig();
    const res = generate(cfg);
    btn.removeAttribute('aria-busy');
    if (res.errors.length) { showErrors(res.errors); return; }
    state.cfg = cfg;
    showResults(res);
    const target = $('#resultados');
    if (matchMedia('(max-width: 63.99rem)').matches) {
      target.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' });
      target.focus({ preventScroll: true });
    }
  }, 30));
});

$('#dl').addEventListener('click', () => {
  const v = state.variants[state.current];
  const svg = renderPlan({ room: state.cfg.room, openings: state.cfg.openings, variant: v, styleId: state.cfg.style });
  const url = URL.createObjectURL(new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n${svg}`], { type: 'image/svg+xml' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `orvex-${state.cfg.use}-${v.label.toLowerCase().replace(/\s+/g, '-')}.svg`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

$('#print').addEventListener('click', () => window.print());

/* ---------- Inicio ---------- */

buildUses();
buildStyles();
buildFurniture();
addOpening({ type: 'door', wall: 'S', pos: 0.3, width: 0.8 });
addOpening({ type: 'window', wall: 'N', pos: 1.3, width: 1.6 });
form.requestSubmit();
