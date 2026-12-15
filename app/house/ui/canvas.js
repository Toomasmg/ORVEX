// Lienzo del editor de casas: dibujo, zoom, mover la vista y todas las herramientas con el ratón y el teclado.
// Elegir (clic, Shift, recuadro), mover, duplicar, copiar y pegar, borrar, girar, dibujar muros, poner aberturas,
// escaleras, nombres y los puntos de cada instalación.
import { fmtM } from '../../units.js';
import { $, say } from '../../ui/dom.js';
import { siteDistances } from '../../site/check.js';
import { floorColors } from '../../finishes/model.js';
import { ELEMENTS } from '../elements.js';
import { addFurniture } from '../../furniture/model.js';
import { addDim, DEFAULT_OFF, MIN_DIM } from '../../dims/model.js';
import { addFreeWall, MIN_LENGTH } from '../../freewalls/model.js';
import { addBeam, snapToColumn, suggestedSize, MIN_LENGTH as MIN_BEAM } from '../../structure/beams.js';
import { project } from '../../freewalls/geometry.js';
import { underlaySvg, patchUnderlay, KEY as UNDERLAY } from '../../underlay/model.js';
import { getAsset } from '../../underlay/assets.js';
import { on, emit } from '../../state.js';
import {
  GRID, addWall, resizeWall, placeOpening, nextId, isHoriz, addStair, STAIR_DEFAULT,
} from '../model.js';
import { INSTALLATIONS } from '../../installations/registry.js';
import { renderHouse, cutLinesSvg } from '../render.js';
import { effectiveCuts } from '../../documents/project.js';
import { levelBounds } from '../rooms.js';
import {
  moveItems, cloneItems, deleteItems, itemsInRect, allItems, unionBounds, rotateStairs, includes, same,
} from '../edit.js';
import {
  hs, level, edit, beginDrag, select, one, setTool, undo, redo, toggleSnap,
} from './store.js';
import { showContextMenu, hideContextMenu } from './menu.js';

const inst = () => INSTALLATIONS[hs.layer] ?? null; // capa de instalaciones activa, o null en el plano
const isPointTool = (t) => !!inst() && t in inst().types;
const svg = () => $('#h-svg');

const SNAP_PX = 10; // distancia (px) a la que una esquina "atrae"
const DRAG_PX = 4; // cuánto hay que arrastrar para que un clic se vuelva movimiento
const MIN_VIEW = 100, MAX_VIEW = 40000;
const PASTE_STEP = 20; // cm que se corre cada copia pegada o duplicada

let draft = null; // muro que se está dibujando
let ghost = null; // abertura de vista previa
let ghostStair = null;
let ghostPoint = null;
let ghostElement = null; // mueble de vista previa
let dimDraft = null; // cota que se está midiendo (dos clics)
let beamDraft = null; // viga que se está dibujando (dos clics)
let freeDraft = null; // muro libre que se está trazando: { x1, y1, x2, y2, sag, stage, curved }
let cursor = null;
let drag = null; // movimiento o estiramiento en curso
let pan = null;
let marquee = null; // recuadro de selección
let spaceDown = false;

const capture = (e) => { try { svg().setPointerCapture(e.pointerId); } catch { /* puntero sintético o ya soltado */ } };
const pxSize = () => hs.view.w / (svg().clientWidth || 1000);

function toPlan(e) {
  const r = svg().getBoundingClientRect();
  const k = hs.view.w / r.width;
  return { x: hs.view.x + (e.clientX - r.left) * k, y: hs.view.y + (e.clientY - r.top) * k };
}

// Ajusta a la grilla y, si hay un muro cerca, a sus extremos (por eje, para alinear paredes). Sin imán: al centímetro.
function snap(p, e) {
  if (!hs.snap || e?.altKey) return { x: Math.round(p.x), y: Math.round(p.y) };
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
  for (const w of level().freewalls ?? []) { // en los muros libres `along` se mide sobre el eje
    const pr = project(w, p.x, p.y);
    if (pr.across > w.thick / 2 + pxSize() * 10) continue;
    if (!best || pr.across < best.across) best = { wall: w, across: pr.across, along: pr.along };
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

/* ---------- Dibujo ---------- */

export function draw() {
  const el = svg();
  if (!el || hs.is3d) return;
  const r = el.getBoundingClientRect();
  if (r.width) hs.view.h = hs.view.w * (r.height / r.width);
  const v = hs.view;
  el.setAttribute('viewBox', `${v.x} ${v.y} ${v.w} ${v.h}`);
  el.dataset.tool = spaceDown || pan ? 'hand' : hs.tool;
  const below = hs.level > 0 ? hs.house.levels[hs.level - 1] : null;
  const px = pxSize();
  const active = inst();
  const overlay = Object.values(INSTALLATIONS).filter((l) => hs.visible[l.key]).map((l) => {
    const mine = active === l;
    const sel = new Set(mine ? hs.sel.map((s) => s.id) : []);
    return `<g opacity="${mine || !active ? 1 : 0.35}"${mine ? '' : ' pointer-events="none"'}>${l.overlay({ level: level(), px, sel, ghost: mine ? ghostPoint : null })}</g>`;
  }).join('');
  const cutBounds = hs.showCuts ? levelBounds(hs.house.levels[0]) : null;
  const cutsSvg = cutBounds ? cutLinesSvg(effectiveCuts(hs.house), cutBounds, px) : '';
  const box = hs.sel.length > 1 ? unionBounds(level(), hs.sel, active) : null;
  el.innerHTML = renderHouse({
    level: level(), below, analysis: hs.analysis, view: v, px,
    underlay: underlaySvg(level()[UNDERLAY], level()[UNDERLAY] && getAsset(level()[UNDERLAY].assetId), px),
    lot: hs.house.lot ?? null, lotDist: siteDistances(hs.house), floors: floorColors(level(), hs.analysis),
    ui: {
      sel: active ? hs.sel.filter((s) => ELEMENTS[s.type]?.layer === hs.layer) : hs.sel, draft,
      layers: hs.visible, activeLayer: hs.layer, ghostOpening: ghost, ghostStair,
      ghostElement: beamDraft ? { type: 'beam', item: { id: 'g', size: suggestedSize(Math.hypot(beamDraft.x2 - beamDraft.x1, beamDraft.y2 - beamDraft.y1)), ...beamDraft } } : dimDraft ? { type: 'dim', item: { id: 'g', ...dimDraft } } : freeDraft ? { type: 'fwall', item: { id: 'g', thick: hs.thick, ...freeDraft } } : ghostElement,
      cursor: ['wall', 'door', 'window', 'dim'].includes(hs.tool) ? cursor : null,
      overlay: overlay + cutsSvg + calibSvg(px),
      selBox: box && { x: box.x - 6, y: box.y - 6, w: box.w + 12, h: box.h + 12 },
      marquee,
    },
  });
  $('#st-zoom').textContent = `1 m = ${Math.round(100 / px)} px`;
}

// Centra y acerca la vista para que entre toda la planta.
// Encuadra la casa, o el rectángulo que se pida (por ejemplo, todo el terreno).
export function fitView(target = null) {
  const b = target?.w ? target : hs.analysis?.bounds;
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

export function zoomBy(factor, center = null) {
  const c = center ?? { x: hs.view.x + hs.view.w / 2, y: hs.view.y + hs.view.h / 2 };
  const w = Math.max(MIN_VIEW, Math.min(MAX_VIEW, hs.view.w * factor));
  const k = w / hs.view.w;
  hs.view.x = c.x - (c.x - hs.view.x) * k;
  hs.view.y = c.y - (c.y - hs.view.y) * k;
  hs.view.w = w;
  draw();
}

const HINTS = {
  select: 'Clic para elegir (Shift suma o quita). Arrastrá un recuadro para elegir varios, o arrastrá lo elegido para moverlo. Espacio + arrastrar mueve la vista.',
  hand: 'Arrastrá para mover la vista. La rueda del ratón acerca y aleja.',
  wall: 'Hacé clic donde empieza el muro y de nuevo donde termina: sigue desde ahí. Doble clic o Esc para terminar. Alt apaga el imán.',
  door: 'Pasá por encima de un muro y hacé clic para poner la puerta.',
  window: 'Pasá por encima de un muro y hacé clic para poner la ventana.',
  label: 'Hacé clic dentro de un ambiente para ponerle nombre (Cocina, Dormitorio…).',
  stair: 'Hacé clic donde va la escalera. Con R la girás.',
  furn: 'Elegí un mueble en el panel y hacé clic donde va. Con R lo girás. Después podés moverlo, girarlo o borrarlo como cualquier elemento.',
  calco: 'Arrastrá para mover el plano de fondo. Esc o Elegir cuando termines.',
  calib: 'Hacé clic en dos puntos del dibujo de fondo cuya distancia real conozcas; después escribila en el panel Capas.',
  fwall: 'Muro en diagonal: hacé clic donde empieza y donde termina, en cualquier ángulo. Esc cancela.',
  arc: 'Muro curvo: clic donde empieza, clic donde termina y un tercer clic hacia el lado y hasta donde querés que se curve. Esc cancela. Después podés ajustar la curva en el panel.',
  dim: 'Hacé clic en el primer punto y en el segundo: la cota mide la distancia en línea recta. Esc cancela. Para pasarla al otro lado, elegila y apretá R.',
};
const calibSvg = (px) => (hs.calib?.length ? `<g pointer-events="none" stroke="#dc2626" fill="#dc2626" stroke-width="${Math.round(px * 15) / 10}">${hs.calib.map((p) => `<circle cx="${p.x}" cy="${p.y}" r="${Math.round(px * 50) / 10}"/>`).join('')}${hs.calib.length === 2 ? `<line x1="${hs.calib[0].x}" y1="${hs.calib[0].y}" x2="${hs.calib[1].x}" y2="${hs.calib[1].y}"/>` : ''}</g>` : '');
const setHint = (msg) => { $('#h-hint').textContent = msg ?? HINTS[hs.tool] ?? inst()?.hints[hs.tool] ?? ''; };

/* ---------- Elementos ---------- */

// Elemento del plano (de la capa que se está editando) que está bajo el puntero.
function hitTest(target) {
  if (hs.locked[hs.layer]) return null;
  const generic = target.closest?.('[data-k]');
  if (generic && (ELEMENTS[generic.dataset.k]?.layer ?? 'arq') === hs.layer) return { type: generic.dataset.k, id: generic.dataset.i };
  if (inst()) {
    const el = target.closest?.('[data-e]');
    return el ? { type: 'point', id: el.dataset.e } : null;
  }
  for (const [attr, type] of [['o', 'opening'], ['t', 'label'], ['s', 'stair'], ['w', 'wall']]) {
    const el = target.closest?.(`[data-${attr}]`);
    if (el) return { type, id: el.dataset[attr] };
  }
  return null;
}

export function selectAll() {
  if (!hs.locked[hs.layer]) select(allItems(level(), inst()));
}

export function removeSelected() {
  if (!hs.sel.length) return;
  const items = [...hs.sel], api = inst();
  edit((h, l) => deleteItems(l, items, api));
  select(null);
}

export function duplicateSelected() {
  if (!hs.sel.length) return;
  const items = [...hs.sel], api = inst(), src = level();
  let made = [];
  edit((h, l) => { made = cloneItems(h, l, src, items, PASTE_STEP, PASTE_STEP, api); return made.length > 0; });
  if (made.length) select(made.filter((m) => m.type !== 'opening'));
}

export function copySelected() {
  if (!hs.sel.length) return;
  hs.clip = { layer: hs.layer, level: structuredClone(level()), items: [...hs.sel], pastes: 0 };
  say(`${hs.sel.length === 1 ? 'Elemento copiado' : `${hs.sel.length} elementos copiados`}.`);
}

export function pasteClipboard() {
  const c = hs.clip;
  if (!c) { setHint('No hay nada copiado.'); return; }
  if (c.layer !== hs.layer) { setHint('Lo copiado es de otra capa: cambiá de capa para pegarlo.'); return; }
  c.pastes++;
  const off = PASTE_STEP * c.pastes, api = inst();
  let made = [];
  edit((h, l) => { made = cloneItems(h, l, c.level, c.items, off, off, api); return made.length > 0; });
  if (made.length) select(made.filter((m) => m.type !== 'opening'));
}

export function rotateSelected() {
  const items = [...hs.sel];
  if (!items.length && hs.tool === 'furn') { hs.furnRot = (hs.furnRot + 90) % 360; draw(); return; }
  if (items.some((i) => i.type === 'stair' || ELEMENTS[i.type]?.rotate)) edit((h, l) => rotateStairs(l, items) > 0);
}

function nudge(dx, dy) {
  if (!hs.sel.length || hs.locked[hs.layer]) return;
  const items = [...hs.sel], api = inst();
  edit((h, l) => moveItems(l, items, dx, dy, api));
}

/* ---------- Ratón ---------- */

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
  if (id) { setTool('select'); select({ type: 'stair', id }); }
}

function clickPoint(p) {
  let id = null;
  edit((house, lvl) => { id = inst().add(house, lvl, { type: hs.tool, x: p.x, y: p.y })?.id; return !!id; });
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

function clickFurniture(p) {
  let id = null;
  edit((house, lvl) => { id = addFurniture(house, lvl, { type: hs.furnType, x: p.x, y: p.y, rot: hs.furnRot })?.id; return !!id; });
  if (id) say('Mueble colocado. Seguí haciendo clic para poner más, o elegí otra herramienta.');
}

// Muro libre: dos clics (diagonal) o tres (curvo: el tercero marca la flecha del arco).
function clickFree(s, curved) {
  if (!freeDraft) { freeDraft = { x1: s.x, y1: s.y, x2: s.x, y2: s.y, sag: 0, stage: 1, curved }; return; }
  if (freeDraft.stage === 1) {
    if (Math.hypot(s.x - freeDraft.x1, s.y - freeDraft.y1) < MIN_LENGTH) return;
    freeDraft.x2 = s.x; freeDraft.y2 = s.y;
    if (curved) { freeDraft.stage = 2; freeDraft.sag = Math.round(Math.hypot(s.x - freeDraft.x1, s.y - freeDraft.y1) / 5); return; }
  }
  const d = { ...freeDraft, thick: hs.thick };
  let id = null;
  edit((house, lvl) => { id = addFreeWall(house, lvl, d)?.id; return !!id; });
  freeDraft = null;
  if (id) { setTool('select'); select({ type: 'fwall', id }); }
}

// Viga: dos clics; cada extremo se engancha a la columna más cercana.
function clickBeam(s) {
  const p = snapToColumn(level(), s.x, s.y);
  if (!beamDraft) { beamDraft = { x1: p.x, y1: p.y, x2: p.x, y2: p.y }; return; }
  if (Math.hypot(p.x - beamDraft.x1, p.y - beamDraft.y1) < MIN_BEAM) return;
  const d = { ...beamDraft, x2: p.x, y2: p.y };
  let id = null;
  edit((house, lvl) => { id = addBeam(house, lvl, d)?.id; return !!id; });
  beamDraft = null;
  if (id) { select({ type: 'beam', id }); say('Viga dibujada. Su alto sale de la luz; lo podés cambiar en el panel.'); }
}

function clickDim(s) {
  if (!dimDraft) { dimDraft = { x1: s.x, y1: s.y, x2: s.x, y2: s.y, off: DEFAULT_OFF }; return; }
  if (Math.hypot(s.x - dimDraft.x1, s.y - dimDraft.y1) < MIN_DIM) return;
  const d = { ...dimDraft, x2: s.x, y2: s.y };
  let id = null;
  edit((house, lvl) => { id = addDim(house, lvl, d)?.id; return !!id; });
  dimDraft = null;
  if (id) { setTool('select'); select({ type: 'dim', id }); }
}

function startUnderlayMove(e, s) {
  const u = level()[UNDERLAY];
  if (!u || u.locked) { setHint('No hay un fondo para mover, o está bloqueado.'); return; }
  const d = beginDrag(), x0 = u.x, y0 = u.y;
  drag = { active: false, x0: e.clientX, y0: e.clientY, move: (q) => d.apply((h, l) => patchUnderlay(l, { x: Math.round(x0 + q.x - s.x), y: Math.round(y0 + q.y - s.y) })), end: () => d.end() };
}

function clickCalib(s) {
  hs.calib = [...(hs.calib ?? []).slice(0, 1), { x: s.x, y: s.y }].slice(-2);
  if (hs.calib.length === 2 && Math.hypot(hs.calib[1].x - hs.calib[0].x, hs.calib[1].y - hs.calib[0].y) < 10) hs.calib = [hs.calib[0]]; // puntos casi iguales: no sirven
  emit('house:calib');
}

function startPan(e) {
  capture(e);
  pan = { sx: e.clientX, sy: e.clientY, vx: hs.view.x, vy: hs.view.y };
  draw();
}

function startResize(handle) {
  const w = level().walls.find((x) => x.id === one().id);
  const end = Number(handle.dataset.h);
  const d = beginDrag();
  drag = { active: true, move: (q) => d.apply((h, l) => resizeWall(l, w.id, end, isHoriz(w) ? q.x : q.y)), end: () => d.end() };
}

// Mover lo elegido: el movimiento se aplica entero cada vez sobre la casa original, así se puede ir y volver.
function startMove(e, s) {
  const items = [...hs.sel], api = inst();
  const onlyWall = items.length === 1 && items[0].type === 'wall'; // un muro suelto solo se corre de costado
  const horiz = onlyWall && isHoriz(level().walls.find((w) => w.id === items[0].id));
  const d = beginDrag();
  drag = {
    active: false, x0: e.clientX, y0: e.clientY,
    move(q, ev) {
      let dx = q.x - s.x, dy = q.y - s.y;
      if (onlyWall) { if (horiz) dx = 0; else dy = 0; }
      else if (ev?.shiftKey) { if (Math.abs(dx) >= Math.abs(dy)) dy = 0; else dx = 0; }
      d.apply((h, l) => moveItems(l, items, dx, dy, api));
    },
    end: () => d.end(),
  };
}

function startMarquee(p, e) {
  marquee = { x0: p.x, y0: p.y, x: p.x, y: p.y, w: 0, h: 0, crossing: false, add: e.shiftKey, active: false, cx: e.clientX, cy: e.clientY };
}

function finishMarquee() {
  const m = marquee;
  marquee = null;
  if (!m.active) return;
  const found = itemsInRect(level(), inst(), { x: m.x, y: m.y, w: m.w, h: m.h }, m.crossing);
  select(m.add ? [...hs.sel, ...found.filter((f) => !includes(hs.sel, f))] : found);
}

function onDown(e) {
  hideContextMenu();
  if (e.button === 2) return;
  if (e.button === 1 || spaceDown || hs.tool === 'hand') { startPan(e); return; }
  const p = toPlan(e);
  const s = snap(p, e);
  capture(e);
  if (hs.tool === 'select') {
    const handle = e.target.closest?.('[data-h]');
    const hit = hitTest(e.target);
    if (handle && one()?.type === 'wall') startResize(handle);
    else if (hit) {
      if (e.shiftKey) {
        select(includes(hs.sel, hit) ? hs.sel.filter((x) => !same(x, hit)) : [...hs.sel, hit]);
      } else {
        if (!includes(hs.sel, hit)) select(hit);
        startMove(e, s);
      }
    } else {
      if (!e.shiftKey) select(null);
      if (!hs.locked[hs.layer]) startMarquee(p, e);
    }
  } else if (hs.locked[hs.layer]) {
    setHint('Esta capa está bloqueada: desbloqueala en el panel Capas para editarla.');
  } else if (hs.tool === 'wall') clickWall(s);
  else if (hs.tool === 'door' || hs.tool === 'window') clickOpening(p);
  else if (hs.tool === 'label') clickLabel(p);
  else if (hs.tool === 'stair') clickStair(s);
  else if (hs.tool === 'furn') clickFurniture(snap(p, e));
  else if (hs.tool === 'dim') clickDim(s);
  else if (hs.tool === 'beam') clickBeam(s);
  else if (hs.tool === 'fwall' || hs.tool === 'arc') clickFree(s, hs.tool === 'arc');
  else if (hs.tool === 'calco') startUnderlayMove(e, s);
  else if (hs.tool === 'calib') clickCalib(s);
  else if (isPointTool(hs.tool)) clickPoint(p);
  draw();
}

const fmtCoord = fmtM;

function onMove(e) {
  if (pan) {
    const k = hs.view.w / svg().getBoundingClientRect().width;
    hs.view.x = pan.vx - (e.clientX - pan.sx) * k;
    hs.view.y = pan.vy - (e.clientY - pan.sy) * k;
    draw();
    return;
  }
  const p = toPlan(e);
  const s = snap(p, e);
  cursor = s;
  $('#st-coords').textContent = `x ${fmtCoord(s.x)}   y ${fmtCoord(s.y)}`;
  if (drag) {
    if (!drag.active && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > DRAG_PX) drag.active = true;
    if (drag.active) { drag.move(s, e); draw(); }
    return;
  }
  if (marquee) {
    if (!marquee.active && Math.hypot(e.clientX - marquee.cx, e.clientY - marquee.cy) > DRAG_PX) marquee.active = true;
    Object.assign(marquee, {
      x: Math.min(marquee.x0, p.x), y: Math.min(marquee.y0, p.y), w: Math.abs(p.x - marquee.x0), h: Math.abs(p.y - marquee.y0), crossing: p.x < marquee.x0,
    });
    draw();
    return;
  }
  if (hs.tool === 'wall' && draft) {
    const dx = s.x - draft.x1, dy = s.y - draft.y1;
    if (Math.abs(dx) >= Math.abs(dy)) { draft.x2 = s.x; draft.y2 = draft.y1; } else { draft.x2 = draft.x1; draft.y2 = s.y; }
    draft.thick = hs.thick;
  }
  ghost = null; ghostStair = null; ghostPoint = null; ghostElement = null;
  if (dimDraft) { dimDraft.x2 = s.x; dimDraft.y2 = s.y; }
  if (beamDraft) { const q = snapToColumn(level(), s.x, s.y); beamDraft.x2 = q.x; beamDraft.y2 = q.y; }
  if (freeDraft?.stage === 1) { freeDraft.x2 = s.x; freeDraft.y2 = s.y; }
  else if (freeDraft?.stage === 2) {
    const c = Math.hypot(freeDraft.x2 - freeDraft.x1, freeDraft.y2 - freeDraft.y1) || 1;
    const lx = (freeDraft.y2 - freeDraft.y1) / c, ly = -(freeDraft.x2 - freeDraft.x1) / c; // normal izquierda de la cuerda
    const raw = (s.x - (freeDraft.x1 + freeDraft.x2) / 2) * lx + (s.y - (freeDraft.y1 + freeDraft.y2) / 2) * ly;
    freeDraft.sag = Math.round(Math.max(-c / 2, Math.min(c / 2, raw)) / 5) * 5;
  }
  if (!hs.locked[hs.layer]) {
    if (hs.tool === 'furn') ghostElement = { type: 'furn', item: { id: 'g', type: hs.furnType, x: s.x, y: s.y, rot: hs.furnRot } };
    if (hs.tool === 'stair') ghostStair = { id: 'g', x: s.x - STAIR_DEFAULT.w / 2, y: s.y - STAIR_DEFAULT.h / 2, ...STAIR_DEFAULT, dir: 'N' };
    if (isPointTool(hs.tool)) ghostPoint = { type: hs.tool, ...inst().snap(level(), hs.tool, p.x, p.y) };
    if (hs.tool === 'door' || hs.tool === 'window') {
      const hit = wallAt(p);
      ghost = hit ? previewOpening(hit, hs.tool) : null;
    }
  }
  draw();
}

function onUp() {
  if (drag) { drag.end(); drag = null; }
  if (marquee) { finishMarquee(); draw(); }
  if (pan) { pan = null; draw(); }
}

function onWheel(e) {
  e.preventDefault();
  zoomBy(e.deltaY < 0 ? 1 / 1.15 : 1.15, toPlan(e));
}

function onContext(e) {
  e.preventDefault();
  if (draft) { endChain(); return; }
  if (dimDraft || freeDraft || beamDraft) { dimDraft = null; freeDraft = null; beamDraft = null; draw(); return; }
  const hit = hitTest(e.target);
  if (hit && !includes(hs.sel, hit)) select(hit);
  showContextMenu(e.clientX, e.clientY, {
    count: hs.sel.length,
    hasStair: hs.sel.some((i) => i.type === 'stair' || ELEMENTS[i.type]?.rotate),
    canPaste: !!hs.clip && hs.clip.layer === hs.layer,
    actions: { duplicateSelected, copySelected, pasteClipboard, rotateSelected, removeSelected, selectAll, fitView },
  });
}

/* ---------- Teclado ---------- */

const ARQ_KEYS = { v: 'select', h: 'hand', d: 'fwall', u: 'arc', m: 'wall', p: 'door', w: 'window', n: 'label', e: 'stair', f: 'furn', c: 'dim' };
const toolKey = (k) => (hs.layer === 'arq' ? ARQ_KEYS[k] : k === 'v' ? 'select' : k === 'h' ? 'hand' : inst().toolKeys[k]);
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

function onKey(e) {
  if ($('#house').hidden || hs.is3d || e.target.matches?.('input, select, textarea')) return;
  if (e.key === ' ') {
    const was = spaceDown;
    spaceDown = e.type === 'keydown';
    if (e.type === 'keydown') e.preventDefault();
    if (was !== spaceDown) draw();
    return;
  }
  if (e.type !== 'keydown') return;
  const mod = e.ctrlKey || e.metaKey;
  const k = e.key.toLowerCase();
  if (mod && k === 'z') { e.preventDefault(); (e.shiftKey ? redo : undo)(); }
  else if (mod && k === 'y') { e.preventDefault(); redo(); }
  else if (mod && k === 'a') { e.preventDefault(); selectAll(); }
  else if (mod && k === 'c') { e.preventDefault(); copySelected(); }
  else if (mod && k === 'v') { e.preventDefault(); pasteClipboard(); }
  else if (mod && k === 'd') { e.preventDefault(); duplicateSelected(); }
  else if (e.key === 'Escape') { hideContextMenu(); if (dimDraft || freeDraft || beamDraft) { dimDraft = null; freeDraft = null; beamDraft = null; draw(); } else if (draft) endChain(); else select(null); }
  else if (e.key === 'Delete' || e.key === 'Backspace') removeSelected();
  else if (ARROWS[e.key] && hs.sel.length) {
    e.preventDefault();
    const step = e.shiftKey ? 100 : GRID;
    nudge(ARROWS[e.key][0] * step, ARROWS[e.key][1] * step);
  } else if (!mod && k === 'r') rotateSelected();
  else if (!mod && k === 'g') toggleSnap();
  else if (!mod && k === '0') fitView();
  else if (!mod && (k === '+' || k === '=')) zoomBy(1 / 1.25);
  else if (!mod && k === '-') zoomBy(1.25);
  else if (!mod && toolKey(k)) setTool(toolKey(k));
}

export function initCanvas() {
  const el = svg();
  el.addEventListener('pointerdown', onDown);
  el.addEventListener('pointermove', onMove);
  el.addEventListener('pointerup', onUp);
  el.addEventListener('pointercancel', onUp);
  el.addEventListener('dblclick', () => { if (hs.tool === 'wall') endChain(); });
  el.addEventListener('contextmenu', onContext);
  el.addEventListener('wheel', onWheel, { passive: false });
  el.addEventListener('pointerleave', () => { cursor = null; ghost = null; ghostStair = null; ghostPoint = null; ghostElement = null; draw(); });
  document.addEventListener('keydown', onKey);
  document.addEventListener('keyup', onKey);
  new ResizeObserver(() => draw()).observe(el);
  $('#st-zoomin').addEventListener('click', () => zoomBy(1 / 1.25));
  $('#st-zoomout').addEventListener('click', () => zoomBy(1.25));
  $('#h-fit').addEventListener('click', () => fitView());
  on('house:changed', draw);
  on('house:selection', draw);
  on('house:view', draw);
  on('house:tool', () => { draft = null; dimDraft = null; beamDraft = null; freeDraft = null; ghost = null; ghostStair = null; ghostPoint = null; ghostElement = null; setHint(); draw(); });
  on('house:layer', () => { draft = null; dimDraft = null; beamDraft = null; freeDraft = null; ghostElement = null; ghost = null; ghostStair = null; ghostPoint = null; setHint(); draw(); });
  on('house:level', () => fitView());
  setHint();
}
