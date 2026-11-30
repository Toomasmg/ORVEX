// Proyectos guardados en este navegador (con sus ediciones manuales).
import { USES } from '../catalog.js';
import { evaluateLayout, repose, newPiece, centerOf } from '../engine/index.js';
import { sanitizeConfig, sanitizePieces } from '../config.js';
import { listProjects, saveProject, deleteProject, saveLast } from '../storage.js';
import { state } from '../state.js';
import { $, nf, clone, say, el, scrollToResults } from './dom.js';
import { applyConfig } from './form.js';
import { showResults } from './results.js';
import { generateAndShow } from './generate.js';

const CONFIRM_MS = 4000;

const compact = (placed) => placed.map((p) => ({ id: p.id, ...centerOf(p), facing: p.facing }));
const expand = (pieces) => sanitizePieces(pieces).map((c) => repose(newPiece(c.id), c.cx, c.cy, c.facing));

function serialize(name) {
  return {
    id: crypto.randomUUID(),
    name,
    savedAt: Date.now(),
    cfg: state.cfg,
    current: state.current,
    variants: state.variants.map((v) => ({
      label: v.label, title: v.title, edited: !!v.edited, pieces: compact(v.placed), orig: compact(v.orig),
    })),
  };
}

function rebuildVariant(saved, cfg) {
  const placed = expand(saved?.pieces);
  const orig = expand(saved?.orig);
  if (!placed.length && !orig.length) return null;
  const ev = evaluateLayout(cfg, placed);
  return {
    label: String(saved.label || 'Propuesta').slice(0, 30),
    title: String(saved.title || '').slice(0, 80),
    placed, orig: orig.length ? orig : clone(placed), edited: !!saved.edited,
    metrics: ev.metrics, warnings: ev.warnings, conflicts: ev.conflicts, hist: [], fut: [],
  };
}

function open(project) {
  const cfg = sanitizeConfig(project.cfg);
  if (!cfg) { say('No se pudo abrir el proyecto: los datos están dañados.'); return; }
  applyConfig(cfg);
  state.cfg = cfg;
  state.edit = { on: false, sel: null };
  const variants = (Array.isArray(project.variants) ? project.variants : []).map((v) => rebuildVariant(v, cfg)).filter(Boolean);
  if (variants.length) {
    saveLast(cfg);
    showResults(variants, Number(project.current) || 0);
  } else if (!generateAndShow(cfg)) return;
  scrollToResults();
}

function projectRow(project) {
  const name = String(project.name || 'Sin nombre').slice(0, 60);
  const use = USES[project.cfg?.use]?.label || '';
  const del = el('button', { type: 'button', className: 'btn ghost small danger', text: 'Eliminar' });
  del.setAttribute('aria-label', `Eliminar ${name}`);
  let armed = null; // dos pasos: el primer clic pide confirmación
  del.addEventListener('click', () => {
    if (!armed) {
      del.textContent = '¿Seguro?';
      armed = setTimeout(() => { del.textContent = 'Eliminar'; armed = null; }, CONFIRM_MS);
      return;
    }
    clearTimeout(armed);
    deleteProject(project.id);
    render();
    say(`Proyecto ${name} eliminado.`);
  });
  const openBtn = el('button', { type: 'button', className: 'btn ghost small', text: 'Abrir', onclick: () => open(project) });
  openBtn.setAttribute('aria-label', `Abrir ${name}`);
  return el('li', { className: 'proj' },
    el('div', {}, el('b', { text: name }), el('small', { text: `${use} · ${new Date(project.savedAt).toLocaleDateString('es-AR')}` })),
    el('div', { className: 'proj-actions' }, openBtn, del));
}

function render() {
  const list = listProjects();
  $('#proj-count').textContent = String(list.length);
  $('#proj-empty').hidden = list.length > 0;
  $('#proj-list').replaceChildren(...list.map(projectRow));
}

function initSaveDialog() {
  const dlg = $('#save-dlg');
  const input = $('#proj-name');
  $('#save-btn').addEventListener('click', () => {
    const { use, room } = state.cfg;
    input.value = `${USES[use].label} ${nf.format(room.w / 100)}×${nf.format(room.l / 100)} m`;
    dlg.showModal();
    input.select();
  });
  $('#save-cancel').addEventListener('click', () => dlg.close());
  input.addEventListener('input', () => input.setCustomValidity(''));
  $('#save-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = input.value.trim();
    if (!name) { input.setCustomValidity('Poné un nombre para encontrarlo después.'); input.reportValidity(); return; }
    dlg.close();
    if (saveProject(serialize(name))) { render(); say(`Proyecto «${name}» guardado en este navegador.`); }
    else say('No se pudo guardar: el navegador bloqueó el almacenamiento.');
  });
}

export function initProjects() {
  render();
  initSaveDialog();
}
