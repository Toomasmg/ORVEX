// Panel de resultados: pestañas de propuestas, plano, métricas, avisos y lista de muebles.
import { STYLES } from '../catalog.js';
import { summarize, evaluateLayout } from '../engine/index.js';
import { renderPlan } from '../render/plan.js';
import { renderIso } from '../render/iso.js';
import { fmtM } from '../render/format.js';
import { state, cur, emit } from '../state.js';
import { $, nf, clone, say, el } from './dom.js';

// Prepara una propuesta recién generada para poder editarla y deshacer.
export function initVariant(v, cfg) {
  v.conflicts = evaluateLayout(cfg, v.placed).conflicts;
  v.hist = [];
  v.fut = [];
  v.orig ??= clone(v.placed);
  return v;
}

export function showErrors(messages) {
  const box = $('#errors');
  box.innerHTML = '<b>No pudimos armar las propuestas.</b><ul></ul>';
  $('ul', box).append(...messages.map((text) => el('li', { text })));
  box.hidden = false;
  $('#out').hidden = true;
  box.focus();
}

const conflictIndexes = (v) => new Set(v.conflicts.flatMap((c, i) => (c.length ? [i] : [])));

export function drawSheet() {
  const v = cur();
  if (state.view.mode === '3d' && !state.edit.on) {
    $('#sheet').innerHTML = renderIso({
      room: state.cfg.room, openings: state.cfg.openings, variant: v, styleId: state.cfg.style, rot: state.view.rot,
    });
    return;
  }
  const edit = state.edit.on ? { selected: state.edit.sel, bad: conflictIndexes(v) } : null;
  $('#sheet').innerHTML = renderPlan({
    room: state.cfg.room, openings: state.cfg.openings, variant: v, styleId: state.cfg.style, edit,
  });
}

function drawInfo() {
  const v = cur();
  const m = v.metrics;
  const stats = [
    ['Superficie', `${nf.format(m.areaM2)} m²`],
    ['Ocupado por muebles', `${Math.round(m.occupiedPct)}%`],
    ['Libre y alcanzable', `${Math.round(m.reachablePct)}%`],
  ];
  if (m.tvDist != null) stats.push(['Sofá a TV', fmtM(m.tvDist)]);
  if (m.triangle != null) stats.push(['Triángulo de trabajo', fmtM(m.triangle)]);
  $('#stats').replaceChildren(...stats.map(([k, val]) => el('div', { className: 'stat' }, el('dt', { text: k }), el('dd', { text: val }))));

  $('#warns').replaceChildren(...v.warnings.map((text) => el('li', { text })));
  $('#warn-wrap').hidden = v.warnings.length === 0;

  $('#list').replaceChildren(...summarize(v).map((r) => el('tr', {},
    el('td', { text: r.name }), el('td', { text: `${r.w} × ${r.d}` }), el('td', { text: String(r.n) }))));
  $('#vtitle').textContent = `${v.label}: ${v.title}${v.edited ? ' · editada a mano' : ''}`;
}

function drawStyle() {
  const st = STYLES[state.cfg.style];
  $('#style-h').textContent = `Estilo ${st.label.toLowerCase()}`;
  $('#swatches').replaceChildren(...st.swatch.map((c) => Object.assign(document.createElement('i'), { style: `background:${c}` })));
  $('#tips').replaceChildren(...st.tips.map((text) => el('li', { text })));
}

export function showVariant(i) {
  state.current = i;
  state.edit.sel = null;
  $('#tabs').querySelectorAll('button').forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
  drawSheet();
  drawInfo();
  drawStyle();
  emit('variant:shown');
}

export function showResults(variants, startAt = 0) {
  $('#errors').hidden = true;
  state.variants = variants;
  $('#tabs').replaceChildren(...variants.map((v, i) => el('button', {
    type: 'button', className: 'tab', textContent: v.label, onclick: () => showVariant(i),
  })));
  $('#out').hidden = false;
  showVariant(Math.min(startAt, variants.length - 1));
  say(`${variants.length} propuestas listas.`);
}

// Recalcula métricas y problemas de la propuesta actual y vuelve a dibujar todo.
export function recompute() {
  const v = cur();
  const ev = evaluateLayout(state.cfg, v.placed);
  v.conflicts = ev.conflicts;
  v.metrics = ev.metrics;
  v.warnings = ev.warnings;
  drawSheet();
  drawInfo();
  emit('layout:changed');
}
