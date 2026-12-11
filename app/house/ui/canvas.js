// Lienzo del editor de casas: dibujo, zoom, desplazamiento y las herramientas (muro, puerta, ventana, nombre, selección).
import { $ } from '../../ui/dom.js';
import { on } from '../../state.js';
import {
  GRID, addWall, removeWall, moveWall, resizeWall, placeOpening, slideOpening, nextId, isHoriz, addStair, rotateStair, STAIR_DEFAULT,
} from '../model.js';
import { addPoint, removePoint, movePoint, snapToWall, POINT_TYPES } from '../../installations/electric/model.js';
import { electricSvg } from '../../installations/electric/render.js';
import { renderHouse } from '../render.js';
import { hs, level, edit, beginDrag, select, setTool, undo, redo } from './store.js';

const isPointTool = (t) => t in POINT_TYPES;

const svg = () => $('#h-svg');
const SNAP_PX = 10;
const MIN_VIEW = 200, MAX_VIEW = 20000;

let draft = null; // muro que se está dibujando
let ghost = null; // abertura de vista previa
let ghostStair = null;
let ghostPoint = null;
let cursor = null;
let drag = null;
let pan = null;
let spaceDown = false;

const capture = (e) => { try { svg().setPointerCapture(e.pointerId); } catch { /* puntero sintético o ya soltado */ } };

const pxSize = () => hs.view.w / (svg().clientWidth || 1000);

function toPlan(e) {
  const r = svg().getBoundingClientRect();
  const k = hs.view.w / r.width;
  return { x: hs.view.x + (e.clientX - r.left) * k, y: hs.view.y + (e.clientY - r.top) * k };
}

// Ajusta a la grilla y, si hay un muro cerca, a sus extremos (por eje, para alinear paredes).
function snap(p) {
  const tol = pxSize() * SNAP_PX;
  const xs = [], ys = [];
  for (const w of level().walls) { xs.push(w.x1, w.x2); ys.push(w.y1, w.y2); }
  const near = (v, list) => list.reduce((b, c) => (Math.abs(c - v) < Math.abs(b - v) ? c : b), Infinity);
  const nx = near(p.x, xs), ny = near(p.y, ys);
  return {
    x: Math.abs(nx - p.x) <= tol ? nx : Math.round(p.x / GRID) * GRID,
    y: Math.abs(ny - p.y) <= tol ? ny : Math.round(p.y / GRID) * GRID,
  };
}

function wallAt(p) {
  let best = null;
  for (const w of level().walls) {
    const horiz = isHoriz(w);
    const across = horiz ? Math.abs(p.y - w.y1) : Math.abs(p.x - w.x1);
    const along = horiz ? p.x : p.y;
    const [a, b] = horiz ? [w.x1, w.x2] : [w.y1, w.y2];
    if (along < a || along > b || across > w.thick / 2 + pxSize() * 10) continue;
    if (!best || across < best.across) best = { wall: w, across, along };
  }
  return best;
}

// Vista previa de una abertura sin tocar la casa real.
function previewOpening(hit, type) {
  const tmpLevel = structuredClone(level());
  const tmpHouse = { seq: hs.house.seq + 1000 };
  const opening = placeOpening(tmpHouse, tmpLevel, hit.wall.id, hit.along, type);
  return opening ? { wall: hit.wall, opening } : null;
}

export function draw() {
  const el = svg();
  if (!el || hs.is3d) return;
  const r = el.getBoundingClientRect();
  if (r.width) hs.view.h = hs.view.w * (r.height / r.width);
  const v = hs.view;
  el.setAttribute('viewBox', `${v.x} ${v.y} ${v.w} ${v.h}`);
  const below = hs.level > 0 ? hs.house.levels[hs.level - 1] : null;
  el.innerHTML = renderHouse({
    level: level(), below, analysis: hs.analysis, view: v, px: pxSize(),
    ui: {
      sel: hs.sel, draft, ghostOpening: ghost, ghostStair,
      cursor: ['wall', 'door', 'window'].includes(hs.tool) ? cursor : null,
      overlay: hs.layer === 'electric' ? electricSvg({ level: level(), px: pxSize(), sel: hs.sel?.type === 'point' ? hs.sel.id : null, ghost: ghostPoint }) : '',
    },
  });
}

// Centra y acerca la vista para que entre toda la planta.
export function fitView() {
  const b = hs.analysis?.bounds;
  const el = svg();
  const r = el.getBoundingClientRect();
  if (!r.width) return;
  const aspect = r.height / r.width;
  const box = b || { x: 0, y: 0, w: 1000, h: 700 };
  const pad = 120;
  let w = box.w + 2 * pad;
  if ((box.h + 2 * pad) / aspect > w) w = (box.h + 2 * pad) / aspect;
  hs.view = { x: box.x + box.w / 2 - w / 2, y: box.y + box.h / 2 - (w * aspect) / 2, w, h: w * aspect };
  draw();
}

const HINTS = {
  select: 'Tocá un muro, una puerta o un nombre para elegirlo. Arrastrá un muro para moverlo y las bolitas para alargarlo. Arrastrá el fondo para mover la vista; la rueda acerca y aleja.',
  wall: 'Hacé clic donde empieza el muro y de nuevo donde termina: sigue dibujando desde ahí. Doble clic o Esc para terminar. Se ajusta a la grilla de 10 cm y a las esquinas cercanas.',
  door: 'Pasá por encima de un muro y hacé clic para poner la puerta.',
  window: 'Pasá por encima de un muro y hacé clic para poner la ventana.',
  label: 'Hacé clic dentro de un ambiente para ponerle nombre (Cocina, Dormitorio…).',
  stair: 'Hacé clic donde va la escalera. Después podés girarla con la tecla R o con el botón del panel.',
  luz: 'Hacé clic en el techo del ambiente donde va la boca de luz.',
  llave: 'Hacé clic cerca de un muro (junto a la puerta) para poner la llave de luz.',
  toma: 'Hacé clic cerca de un muro para poner un tomacorriente.',
  toma20: 'Hacé clic cerca de un muro para poner un toma de 20 A (aire acondicionado, horno).',
  tablero: 'Hacé clic en el muro donde va el tablero. Es uno por planta: si ya hay, se mueve.',
};
const setHint = (msg) => { $('#h-hint').textContent = msg ?? HINTS[hs.tool]; };

/* ---------- Ratón ---------- */

function onDown(e) {
  if (e.button === 2) { endChain(); return; }
  const p = toPlan(e);
  if (e.button === 1 || spaceDown) { startPan(e); return; }
  capture(e);
  const t = e.target;
  const s = snap(p);
  switch (hs.tool) {
    case 'wall': clickWall(s); break;
    case 'door':
    case 'window': clickOpening(p); break;
    case 'label': clickLabel(p); break;
    case 'stair': clickStair(s); break;
    default:
      if (isPointTool(hs.tool)) clickPoint(p);
      else downSelect(e, t, p, s);
  }
  draw();
}

function clickWall(s) {
  if (!draft) { draft = { x1: s.x, y1: s.y, x2: s.x, y2: s.y, thick: hs.thick }; return; }
  if (draft.x1 === draft.x2 && draft.y1 === draft.y2) return;
  const d = draft;
  if (edit((house, lvl) => !!addWall(house, lvl, d))) draft = { x1: d.x2, y1: d.y2, x2: d.x2, y2: d.y2, thick: hs.thick };
  else setHint('Ese muro no se pudo dibujar: es muy corto o ya existe.');
}

function endChain() {
  draft = null;
  draw();
}

function clickOpening(p) {
  const hit = wallAt(p);
  const pv = hit && previewOpening(hit, hs.tool);
  if (!pv) { setHint('No entra ahí: probá en otro lugar del muro o en uno más largo.'); return; }
  let id = null;
  edit((house, lvl) => { id = placeOpening(house, lvl, hit.wall.id, hit.along, hs.tool)?.id; return !!id; });
  if (id) select({ type: 'opening', id });
}

function clickStair(s) {
  let id = null;
  edit((house, lvl) => {
    id = addStair(house, lvl, { x: s.x - STAIR_DEFAULT.w / 2, y: s.y - STAIR_DEFAULT.h / 2 })?.id;
    return !!id;
  });
  if (id) { select({ type: 'stair', id }); setTool('select'); select({ type: 'stair', id }); }
}

function clickPoint(p) {
  let id = null;
  edit((house, lvl) => { id = addPoint(house, lvl, { type: hs.tool, x: p.x, y: p.y })?.id; return !!id; });
  if (id) select({ type: 'point', id });
}

function clickLabel(p) {
  let id = null;
  edit((house, lvl) => {
    id = nextId(house, 't');
    lvl.labels.push({ id, x: Math.round(p.x), y: Math.round(p.y), text: 'Ambiente' });
  });
  select({ type: 'label', id });
  $('#h-sel input')?.select();
}

function downSelect(e, target, p, s) {
  const handle = target.closest?.('[data-h]');
  const op = target.closest?.('[data-o]');
  const wl = target.closest?.('[data-w]');
  const lb = target.closest?.('[data-t]');
  const stairEl = target.closest?.('[data-s]');
  const pointEl = hs.layer === 'electric' ? target.closest?.('[data-e]') : null;
  if (handle && hs.sel?.type === 'wall') {
    const w = level().walls.find((x) => x.id === hs.sel.id);
    const end = Number(handle.dataset.h);
    const d = beginDrag();
    drag = { move: (q) => d.apply((h, l) => resizeWall(l, w.id, end, isHoriz(w) ? q.x : q.y)), end: () => d.end() };
  } else if (op) {
    select({ type: 'opening', id: op.dataset.o });
    const id = op.dataset.o;
    const d = beginDrag();
    const o = level().openings.find((x) => x.id === id);
    const w = level().walls.find((x) => x.id === o.wall);
    drag = { move: (q) => d.apply((h, l) => slideOpening(l, id, isHoriz(w) ? q.x : q.y)), end: () => d.end() };
  } else if (pointEl) {
    const id = pointEl.dataset.e;
    select({ type: 'point', id });
    const d = beginDrag();
    drag = { move: (q) => d.apply((h, l) => movePoint(l, id, q.x, q.y)), end: () => d.end() };
  } else if (stairEl && hs.layer === 'arq') {
    const id = stairEl.dataset.s;
    select({ type: 'stair', id });
    const st = level().stairs.find((x) => x.id === id);
    const d = beginDrag();
    const off = { x: p.x - st.x, y: p.y - st.y };
    drag = { move: (q) => d.apply((h, l) => { const t = l.stairs.find((x) => x.id === id); t.x = Math.round((q.x - off.x) / GRID) * GRID; t.y = Math.round((q.y - off.y) / GRID) * GRID; }), end: () => d.end() };
  } else if (lb) {
    select({ type: 'label', id: lb.dataset.t });
    const id = lb.dataset.t;
    const d = beginDrag();
    drag = { move: (q) => d.apply((h, l) => { const t = l.labels.find((x) => x.id === id); t.x = q.x; t.y = q.y; }), end: () => d.end() };
  } else if (wl) {
    const id = wl.dataset.w;
    select({ type: 'wall', id });
    const w = level().walls.find((x) => x.id === id);
    const d = beginDrag();
    const horiz = isHoriz(w);
    const origin = horiz ? s.y : s.x;
    drag = { move: (q) => d.apply((h, l) => moveWall(l, id, (horiz ? q.y : q.x) - origin)), end: () => d.end() };
  } else {
    select(null);
    startPan(e);
  }
}

function startPan(e) {
  capture(e);
  pan = { sx: e.clientX, sy: e.clientY, vx: hs.view.x, vy: hs.view.y };
}

function onMove(e) {
  if (pan) {
    const k = hs.view.w / svg().getBoundingClientRect().width;
    hs.view.x = pan.vx - (e.clientX - pan.sx) * k;
    hs.view.y = pan.vy - (e.clientY - pan.sy) * k;
    draw();
    return;
  }
  const p = toPlan(e);
  const s = snap(p);
  cursor = s;
  if (drag) { drag.move(s); draw(); return; }
  if (hs.tool === 'wall' && draft) {
    const dx = s.x - draft.x1, dy = s.y - draft.y1;
    if (Math.abs(dx) >= Math.abs(dy)) { draft.x2 = s.x; draft.y2 = draft.y1; } else { draft.x2 = draft.x1; draft.y2 = s.y; }
    draft.thick = hs.thick;
  }
  ghost = null; ghostStair = null; ghostPoint = null;
  if (hs.tool === 'stair') ghostStair = { id: 'g', x: s.x - STAIR_DEFAULT.w / 2, y: s.y - STAIR_DEFAULT.h / 2, ...STAIR_DEFAULT, dir: 'N' };
  if (isPointTool(hs.tool)) {
    const def = POINT_TYPES[hs.tool];
    ghostPoint = { type: hs.tool, ...(def.height == null ? s : snapPointToWall(p)) };
  }
  if (hs.tool === 'door' || hs.tool === 'window') {
    const hit = wallAt(p);
    ghost = hit ? previewOpening(hit, hs.tool) : null;
  }
  draw();
}

function onUp() {
  if (drag) { drag.end(); drag = null; }
  pan = null;
}

function onWheel(e) {
  e.preventDefault();
  const p = toPlan(e);
  const f = e.deltaY < 0 ? 1 / 1.15 : 1.15;
  const w = Math.max(MIN_VIEW, Math.min(MAX_VIEW, hs.view.w * f));
  const k = w / hs.view.w;
  hs.view.x = p.x - (p.x - hs.view.x) * k;
  hs.view.y = p.y - (p.y - hs.view.y) * k;
  hs.view.w = w;
  draw();
}

/* ---------- Teclado ---------- */

const TOOL_KEYS = {
  arq: { v: 'select', m: 'wall', p: 'door', w: 'window', n: 'label', e: 'stair' },
  electric: { v: 'select', l: 'luz', k: 'llave', t: 'toma', u: 'toma20', b: 'tablero' },
};

function onKey(e) {
  if ($('#house').hidden || e.target.matches?.('input, select, textarea')) return;
  if (e.key === ' ') { spaceDown = e.type === 'keydown'; if (e.type === 'keydown') e.preventDefault(); return; }
  if (e.type !== 'keydown') return;
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); (e.shiftKey ? redo : undo)(); }
  else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
  else if (e.key === 'Escape') { if (draft) endChain(); else select(null); }
  else if ((e.key === 'Delete' || e.key === 'Backspace') && hs.sel) removeSelected();
  else if (!mod && e.key.toLowerCase() === 'r' && hs.sel?.type === 'stair') edit((h, l) => rotateStair(l, hs.sel.id));
  else if (!mod && TOOL_KEYS[hs.layer][e.key.toLowerCase()]) setTool(TOOL_KEYS[hs.layer][e.key.toLowerCase()]);
}

const snapPointToWall = (p) => snapToWall(level(), p.x, p.y);

export function removeSelected() {
  const sel = hs.sel;
  if (!sel) return;
  edit((h, l) => {
    if (sel.type === 'wall') removeWall(l, sel.id);
    else if (sel.type === 'opening') l.openings = l.openings.filter((o) => o.id !== sel.id);
    else if (sel.type === 'stair') l.stairs = l.stairs.filter((o) => o.id !== sel.id);
    else if (sel.type === 'point') removePoint(l, sel.id);
    else l.labels = l.labels.filter((t) => t.id !== sel.id);
  });
  select(null);
}

export function initCanvas() {
  const el = svg();
  el.addEventListener('pointerdown', onDown);
  el.addEventListener('pointermove', onMove);
  el.addEventListener('pointerup', onUp);
  el.addEventListener('pointercancel', onUp);
  el.addEventListener('dblclick', endChain);
  el.addEventListener('contextmenu', (e) => { e.preventDefault(); endChain(); });
  el.addEventListener('wheel', onWheel, { passive: false });
  el.addEventListener('pointerleave', () => { cursor = null; ghost = null; ghostStair = null; ghostPoint = null; draw(); });
  document.addEventListener('keydown', onKey);
  document.addEventListener('keyup', onKey);
  new ResizeObserver(() => draw()).observe(el);
  on('house:changed', draw);
  on('house:selection', draw);
  on('house:tool', () => { draft = null; ghost = null; ghostStair = null; ghostPoint = null; setHint(); draw(); });
  on('house:layer', draw);
  on('house:level', () => fitView());
  setHint();
}
