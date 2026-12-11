// Panel lateral del editor de casas: herramientas, niveles, propiedades de lo elegido y lista de ambientes.
import { $, $$, el } from '../../ui/dom.js';
import { on, emit } from '../../state.js';
import { fmtM } from '../../render/format.js';
import { wallLength, setWallLength } from '../model.js';
import { hs, level, edit, select, setTool, setLevel, undo, redo, nextLevel, removeLevel, renameLevel } from './store.js';
import { removeSelected, fitView } from './canvas.js';

const m2 = (v) => `${v.toFixed(1).replace('.', ',')} m²`;
const metersToCm = (v) => Math.round(Number(v) * 100);

function field(label, input) {
  const id = `f${Math.random().toString(36).slice(2, 7)}`;
  input.id = id;
  return el('div', { className: 'field' }, el('label', { htmlFor: id, text: label }), input);
}

const numberInput = (value, props = {}) => Object.assign(document.createElement('input'), { type: 'number', value, ...props });
const small = (text, onclick) => el('button', { type: 'button', className: 'btn ghost small', text, onclick });

function notice(msg) {
  $('#h-hint').textContent = msg;
}

function selectedThings() {
  const l = level();
  const sel = hs.sel;
  if (!sel) return {};
  if (sel.type === 'wall') return { wall: l.walls.find((w) => w.id === sel.id) };
  if (sel.type === 'opening') {
    const opening = l.openings.find((o) => o.id === sel.id);
    return { opening, wall: opening && l.walls.find((w) => w.id === opening.wall) };
  }
  return { label: l.labels.find((t) => t.id === sel.id) };
}

function drawSelection() {
  const box = $('#h-sel');
  const { wall, opening, label } = selectedThings();
  if (!wall && !opening && !label) { box.replaceChildren(); return; }
  const nodes = [];
  if (opening) {
    const title = opening.type === 'door' ? 'Puerta' : 'Ventana';
    nodes.push(el('h3', { text: title }));
    const width = numberInput(opening.width / 100, { step: 0.05, min: 0.4, max: 4 });
    width.addEventListener('change', () => {
      const cm = metersToCm(width.value);
      const ok = edit((h, l) => {
        const o = l.openings.find((x) => x.id === opening.id);
        if (o.pos + cm > wallLength(wall)) return false;
        o.width = cm;
      });
      if (!ok) { notice('Esa abertura no entra en el muro con ese ancho.'); drawSelection(); }
    });
    nodes.push(field('Ancho (m)', width));
    if (opening.type === 'window') {
      const sill = numberInput(opening.sill, { step: 5, min: 0, max: 250 });
      const h = numberInput(opening.h, { step: 5, min: 40, max: 300 });
      sill.addEventListener('change', () => edit((hh, l) => { l.openings.find((x) => x.id === opening.id).sill = Number(sill.value); }));
      h.addEventListener('change', () => edit((hh, l) => { l.openings.find((x) => x.id === opening.id).h = Number(h.value); }));
      nodes.push(el('div', { className: 'pair' }, field('Antepecho (cm)', sill), field('Alto (cm)', h)));
    } else {
      nodes.push(el('div', { className: 'h-row' },
        small('Invertir bisagra', () => edit((hh, l) => { const o = l.openings.find((x) => x.id === opening.id); o.flip = !o.flip; })),
        small('Abrir hacia el otro lado', () => edit((hh, l) => { const o = l.openings.find((x) => x.id === opening.id); o.side = -o.side; }))));
    }
    nodes.push(small('Eliminar', removeSelected));
  } else if (wall) {
    nodes.push(el('h3', { text: 'Muro' }));
    const len = numberInput((wallLength(wall) / 100).toFixed(2), { step: 0.05, min: 0.2, max: 60 });
    len.addEventListener('change', () => {
      if (!edit((h, l) => setWallLength(l, wall.id, metersToCm(len.value)))) { notice('No se pudo cambiar el largo: alguna abertura dejaría de entrar.'); drawSelection(); }
    });
    const thick = Object.assign(document.createElement('select'), { innerHTML: [10, 15, 20, 30, 40].map((t) => `<option value="${t}">${t} cm</option>`).join('') });
    thick.value = String(wall.thick);
    thick.addEventListener('change', () => edit((h, l) => { l.walls.find((x) => x.id === wall.id).thick = Number(thick.value); }));
    nodes.push(el('div', { className: 'pair' }, field('Largo (m)', len), field('Espesor', thick)));
    nodes.push(small('Eliminar muro', removeSelected));
  } else {
    nodes.push(el('h3', { text: 'Nombre del ambiente' }));
    const text = Object.assign(document.createElement('input'), { type: 'text', value: label.text, maxLength: 40 });
    text.addEventListener('change', () => edit((h, l) => { l.labels.find((x) => x.id === label.id).text = text.value.trim() || 'Ambiente'; }));
    nodes.push(field('Nombre', text), small('Eliminar nombre', removeSelected));
  }
  box.replaceChildren(...nodes);
}

function drawLevels() {
  const houseLevels = hs.house.levels;
  $('#h-levels').replaceChildren(...houseLevels.map((l, i) => el('button', {
    type: 'button', className: 'tab', textContent: l.name, onclick: () => setLevel(i),
    ariaPressed: String(i === hs.level),
  })));
  $$('#h-levels button').forEach((b, i) => b.setAttribute('aria-pressed', String(i === hs.level)));
  $('#h-lname').value = level().name;
  $('#h-lheight').value = (level().height / 100).toFixed(2);
  $('#h-dellevel').disabled = houseLevels.length < 2;
}

function drawRooms() {
  const { rooms, coveredM2 } = hs.analysis;
  $('#h-rooms').replaceChildren(...rooms.map((r) => {
    const dims = r.rect ? ` · ${fmtM(r.bbox.w)} × ${fmtM(r.bbox.h)}` : '';
    const row = el('li', {}, el('span', { text: `${r.name || 'Ambiente sin nombre'} — ${m2(r.area)}${dims}` }));
    if (r.rect) row.append(small('Amoblar', () => emit('furnish:room', { w: r.bbox.w, l: r.bbox.h, name: r.name })));
    return row;
  }));
  const useful = rooms.reduce((s, r) => s + r.area, 0);
  $('#h-totals').textContent = rooms.length
    ? `Superficie útil: ${m2(useful)} · Cubierta total con muros: ${m2(coveredM2)}`
    : 'Dibujá muros que cierren un espacio y los ambientes aparecen solos.';
}

function drawTools() {
  $$('#h-tools .tool').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tool === hs.tool)));
  $('#h-undo').disabled = !hs.hist.length;
  $('#h-redo').disabled = !hs.fut.length;
}

export function initPanel() {
  $('#h-tools').addEventListener('click', (e) => { const b = e.target.closest('[data-tool]'); if (b) setTool(b.dataset.tool); });
  $('#h-thick').addEventListener('change', (e) => { hs.thick = Number(e.target.value); });
  $('#h-undo').addEventListener('click', undo);
  $('#h-redo').addEventListener('click', redo);
  $('#h-fit').addEventListener('click', fitView);
  $('#h-addlevel').addEventListener('click', nextLevel);
  $('#h-dellevel').addEventListener('click', removeLevel);
  $('#h-lname').addEventListener('change', (e) => renameLevel({ name: e.target.value.trim() || 'Planta' }));
  $('#h-lheight').addEventListener('change', (e) => {
    const cm = metersToCm(e.target.value);
    if (cm >= 200 && cm <= 500) renameLevel({ height: cm });
    else drawLevels();
  });
  const refresh = () => { drawTools(); drawSelection(); drawLevels(); drawRooms(); };
  on('house:changed', () => { drawTools(); drawLevels(); drawRooms(); if (!document.activeElement?.closest('#h-sel')) drawSelection(); });
  on('house:selection', () => { drawTools(); drawSelection(); });
  on('house:tool', drawTools);
  on('house:level', refresh);
  refresh();
  void select;
}
