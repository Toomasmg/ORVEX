// Proyectos guardados en este navegador (con sus ediciones manuales).
import { USES } from '../catalog.js';
import { evaluateLayout, repose, newPiece, centerOf } from '../engine/index.js';
import { sanitizePieces, sanitizeProject, projectToFileText, projectFromFileText } from '../config.js';
import { listProjects, saveProject, deleteProject, saveLast } from '../storage.js';
import { saveTextFile, openTextFile } from '../platform.js';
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

// `saved` ya viene sanitizado (sanitizeProject).
function rebuildVariant(saved, cfg) {
  const placed = expand(saved.pieces);
  const orig = expand(saved.orig);
  const ev = evaluateLayout(cfg, placed);
  return {
    label: saved.label,
    title: saved.title,
    placed, orig: orig.length ? orig : clone(placed), edited: saved.edited,
    metrics: ev.metrics, warnings: ev.warnings, conflicts: ev.conflicts, hist: [], fut: [],
  };
}

function open(raw) {
  const project = sanitizeProject(raw);
  if (!project) { say('No se pudo abrir el proyecto: los datos están dañados.'); return; }
  applyConfig(project.cfg);
  state.cfg = project.cfg;
  state.edit = { on: false, sel: null };
  const variants = project.variants.map((v) => rebuildVariant(v, project.cfg));
  if (variants.length) {
    saveLast(project.cfg);
    showResults(variants, project.current);
  } else if (!generateAndShow(project.cfg)) return;
  scrollToResults();
}

/* ---------- Archivo .orvex ---------- */

const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'proyecto';

async function exportProject() {
  const name = suggestedName();
  try {
    const res = await saveTextFile({
      defaultName: `${slug(name)}.orvex`,
      text: projectToFileText(serialize(name)),
      mime: 'application/json',
      filterName: 'Proyecto ORVEX',
      ext: 'orvex',
    });
    if (res.saved) say(res.path ? `Proyecto exportado a ${res.path}.` : 'Proyecto exportado.');
  } catch {
    say('No se pudo exportar el proyecto. Probá con otra carpeta.');
  }
}

async function importProject() {
  try {
    const text = await openTextFile({ filterName: 'Proyecto ORVEX', ext: 'orvex' });
    if (text == null) return;
    const project = projectFromFileText(text);
    if (!project) { say('Ese archivo no es un proyecto de ORVEX válido.'); return; }
    const saved = { ...project, id: crypto.randomUUID() };
    saveProject(saved);
    render();
    open(saved);
    say(`Proyecto «${saved.name}» importado y guardado.`);
  } catch (e) {
    say(e.message === 'too-big' ? 'El archivo es demasiado grande para ser un proyecto.' : 'No se pudo leer el archivo.');
  }
}

function suggestedName() {
  const { use, room } = state.cfg;
  return `${USES[use].label} ${nf.format(room.w / 100)}×${nf.format(room.l / 100)} m`;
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
    input.value = suggestedName();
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
  $('#export-btn').addEventListener('click', exportProject);
  $('#import-btn').addEventListener('click', importProject);
}
