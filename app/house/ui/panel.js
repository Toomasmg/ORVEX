// Panel lateral del editor de casas: herramientas, niveles, propiedades de lo elegido y lista de ambientes.
import { $, $$, el } from '../../ui/dom.js';
import { on, emit } from '../../state.js';
import { fmtM } from '../../render/format.js';
import { metersText, metersComma } from '../../units.js';
import { wallLength, setWallLength, rotateStair, wallOf, spanOf } from '../model.js';
import { analyzeLevel } from '../rooms.js';
import { INSTALLATIONS } from '../../installations/registry.js';
import { POINT_TYPES, CIRCUIT_KINDS, assignCircuit } from '../../installations/electric/model.js';
import { computeQuantities } from '../quantities.js';
import { LAYERS } from '../../installations/registry.js';
import { STRUCT_DEFAULT, FOUNDATIONS, setStructure } from '../../structure/model.js';
import { checkSanitary } from '../../installations/sanitary/check.js';
import { computeSanitary } from '../../installations/sanitary/compute.js';
import { POINT_TYPES as SAN_TYPES } from '../../installations/sanitary/model.js';
import { checkElectric } from '../../installations/electric/check.js';
import { computeElectric } from '../../installations/electric/compute.js';
import { hs, level, edit, one, toggleSnap, setLevel, undo, redo, nextLevel, removeLevel, renameLevel } from './store.js';
import { removeSelected, duplicateSelected, rotateSelected } from './canvas.js';
import { moveItems } from '../edit.js';
import { showTab } from './toolbar.js';
import { field, numberInput, small, selectInput, metersToCm } from './form.js';
import { FLOORS, WALLS } from '../../finishes/catalog.js';
import { ELEMENTS, listOf } from '../elements.js';
import { FURNITURE } from '../../furniture/catalog.js';
import { dimLength, KEY as DIMS } from '../../dims/model.js';
import { patchFreeWall } from '../../freewalls/model.js';
import { BEAM_SIZES, SPAN_RATIO, beamLength, setBeamSize } from '../../structure/beams.js';
import { lengthOf, radiusOf, maxSag } from '../../freewalls/geometry.js';
import { finishOf, setFinish } from '../../finishes/model.js';

const m2 = (v) => `${v.toFixed(1).replace('.', ',')} m²`;

function notice(msg) {
  $('#h-hint').textContent = msg;
}

function selectedThings() {
  const l = level();
  const sel = one();
  if (!sel) return {};
  if (sel.type === 'wall') return { wall: l.walls.find((w) => w.id === sel.id) };
  if (sel.type === 'opening') {
    const opening = l.openings.find((o) => o.id === sel.id);
    return { opening, wall: opening && wallOf(l, opening.wall) };
  }
  if (sel.type === 'stair') return { stair: l.stairs.find((t) => t.id === sel.id) };
  if (ELEMENTS[sel.type]) return { element: listOf(l, ELEMENTS[sel.type]).find((x) => x.id === sel.id) };
  if (sel.type === 'point') return { point: INSTALLATIONS[hs.layer]?.points(l).find((t) => t.id === sel.id) };
  return { label: l.labels.find((t) => t.id === sel.id) };
}

// Posición exacta del elemento elegido (en metros): para colocar con precisión o corregir una medida.
function positionRow() {
  const sel = one();
  const l = level();
  const api = INSTALLATIONS[hs.layer] ?? null;
  const o = { wall: l.walls, stair: l.stairs, label: l.labels, point: api?.points(l), furn: l.furniture, dim: l[DIMS] }[sel.type]?.find((x) => x.id === sel.id);
  if (!o) return null;
  const at = sel.type === 'wall' || sel.type === 'dim' ? { x: o.x1, y: o.y1 } : { x: o.x, y: o.y };
  const inputX = numberInput(metersText(at.x), { step: 0.05 });
  const inputY = numberInput(metersText(at.y), { step: 0.05 });
  const apply = () => {
    const dx = metersToCm(inputX.value) - at.x, dy = metersToCm(inputY.value) - at.y;
    if (dx || dy) edit((h, lv) => moveItems(lv, [sel], dx, dy, api));
  };
  inputX.addEventListener('change', apply);
  inputY.addEventListener('change', apply);
  return el('div', { className: 'pair' }, field(sel.type === 'wall' || sel.type === 'dim' ? 'Desde X (m)' : 'Posición X (m)', inputX), field(sel.type === 'wall' || sel.type === 'dim' ? 'Desde Y (m)' : 'Posición Y (m)', inputY));
}

const PLURAL = { beam: 'vigas', fwall: 'muros libres', wall: 'muros', opening: 'puertas y ventanas', label: 'nombres', stair: 'escaleras', point: 'puntos', furn: 'muebles', dim: 'cotas' };

// Resumen cuando hay varios elementos elegidos: qué son y qué se puede hacer con todos juntos.
function drawMultiple(box) {
  const counts = {};
  for (const s of hs.sel) counts[s.type] = (counts[s.type] ?? 0) + 1;
  const list = Object.entries(counts).map(([t, n]) => `${n} ${PLURAL[t]}`).join(', ');
  box.replaceChildren(
    el('h3', { text: `${hs.sel.length} elementos elegidos` }),
    el('p', { className: 'help', text: list }),
    el('div', { className: 'h-row' },
      small('Duplicar', duplicateSelected),
      ...(counts.stair ? [small('Girar escaleras', rotateSelected)] : []),
      small('Eliminar', removeSelected)),
    el('p', { className: 'help', text: 'Arrastralos para moverlos juntos, o usá las flechas (Shift = 1 m).' }),
  );
}

function drawSelection() {
  const box = $('#h-sel');
  if (hs.sel.length > 1) { drawMultiple(box); return; }
  const { wall, opening, label, stair, point, element } = selectedThings();
  if (!wall && !opening && !label && !stair && !point && !element) {
    box.replaceChildren(el('p', { className: 'help', text: 'No hay nada elegido. Hacé clic en un elemento del plano para ver y cambiar sus medidas, o arrastrá un recuadro para elegir varios.' }));
    return;
  }
  const nodes = [];
  if (element) {
    if (one().type === 'furn') {
      const def = FURNITURE[element.type];
      nodes.push(el('h3', { text: def.label }), el('p', { className: 'help', text: `${metersText(def.w)} × ${metersText(def.d)} m` }), positionRow());
      nodes.push(el('div', { className: 'h-row' }, small('Girar (R)', rotateSelected), small('Duplicar', duplicateSelected), small('Eliminar', removeSelected)));
    } else if (one().type === 'fwall') {
      const curved = Math.abs(element.sag) >= 1;
      nodes.push(el('h3', { text: curved ? 'Muro curvo' : 'Muro en diagonal' }),
        el('p', { className: 'help', text: `Largo ${fmtM(Math.round(lengthOf(element)))}${curved ? ` · radio ${fmtM(Math.round(radiusOf(element)))}` : ''}. Las puertas y ventanas se ponen con sus herramientas, igual que en un muro recto.` }));
      const patch = (p) => edit((h, l) => { patchFreeWall(l, element.id, p); });
      const m = (key, label) => { const i = numberInput(metersText(element[key]), { step: 0.05 }); i.addEventListener('change', () => patch({ [key]: metersToCm(i.value) })); return field(label, i); };
      const thick = numberInput(metersText(element.thick), { step: 0.01, min: 0.05, max: 0.6 });
      thick.addEventListener('change', () => patch({ thick: metersToCm(thick.value) }));
      const sag = numberInput(metersText(element.sag), { step: 0.05, min: -metersText(maxSag(element)), max: metersText(maxSag(element)) });
      sag.addEventListener('change', () => patch({ sag: metersToCm(sag.value) }));
      nodes.push(el('div', { className: 'pair' }, m('x1', 'Desde X (m)'), m('y1', 'Desde Y (m)')), el('div', { className: 'pair' }, m('x2', 'Hasta X (m)'), m('y2', 'Hasta Y (m)')),
        el('div', { className: 'pair' }, field('Espesor (m)', thick), field('Curvatura (m)', sag)),
        el('p', { className: 'help', text: 'La curvatura es cuánto se abomba el muro respecto de la línea recta (0 = recto). El signo elige el lado.' }));
      nodes.push(el('div', { className: 'h-row' }, small('Girar (R)', rotateSelected), small('Duplicar', duplicateSelected), small('Eliminar', removeSelected)));
    } else if (one().type === 'beam') {
      const len = beamLength(element), need = Math.ceil(len / SPAN_RATIO);
      const size = selectInput(Object.entries(BEAM_SIZES).map(([k, s]) => [k, s.label]), element.size);
      size.addEventListener('change', () => edit((h, l) => setBeamSize(l, element.id, size.value)));
      const short = BEAM_SIZES[element.size].h < need;
      nodes.push(el('h3', { text: 'Viga' }),
        el('p', { className: 'help', text: `Luz ${fmtM(Math.round(len))}. Con el criterio luz / ${SPAN_RATIO} conviene un alto de ${need} cm o más.` }),
        field('Sección (ancho × alto)', size),
        ...(short ? [el('p', { className: 'help warn', text: 'Esta sección queda baja para esa luz: subí el alto o agregá una columna intermedia.' })] : []),
        el('p', { className: 'help', text: 'Pre-dimensionado orientativo: la sección y la armadura las calcula y firma un ingeniero/a.' }));
      nodes.push(el('div', { className: 'h-row' }, small('Girar (R)', rotateSelected), small('Duplicar', duplicateSelected), small('Eliminar', removeSelected)));
    } else {
      nodes.push(el('h3', { text: 'Cota' }), el('p', { className: 'help', text: `Mide ${fmtM(dimLength(element))} en línea recta.` }));
      const off = numberInput(metersText(Math.abs(element.off)), { step: 0.1, min: 0, max: 10 });
      off.addEventListener('change', () => edit((h, l) => { const d = l[DIMS].find((x) => x.id === element.id); d.off = (d.off < 0 ? -1 : 1) * metersToCm(off.value); }));
      nodes.push(field('Separación (m)', off), positionRow());
      nodes.push(el('div', { className: 'h-row' }, small('Pasar al otro lado (R)', rotateSelected), small('Duplicar', duplicateSelected), small('Eliminar', removeSelected)));
    }
    box.replaceChildren(...nodes);
    return;
  }
  if (stair) {
    nodes.push(el('h3', { text: 'Escalera' }));
    const w = numberInput(metersText(stair.w), { step: 0.05, min: 0.4, max: 4 });
    const h = numberInput(metersText(stair.h), { step: 0.05, min: 0.4, max: 6 });
    w.addEventListener('change', () => edit((hh, l) => { l.stairs.find((x) => x.id === stair.id).w = metersToCm(w.value); }));
    h.addEventListener('change', () => edit((hh, l) => { l.stairs.find((x) => x.id === stair.id).h = metersToCm(h.value); }));
    nodes.push(el('div', { className: 'pair' }, field('Ancho (m)', w), field('Largo (m)', h)));
    nodes.push(positionRow());
    nodes.push(el('div', { className: 'h-row' }, small('Girar (R)', () => edit((hh, l) => rotateStair(l, stair.id))), small('Duplicar', duplicateSelected), small('Eliminar', removeSelected)));
    box.replaceChildren(...nodes);
    return;
  }
  if (point) {
    const def = INSTALLATIONS[hs.layer].types[point.type];
    nodes.push(el('h3', { text: def.label }));
    if (hs.layer === 'electric' && point.type !== 'tablero') {
      const circuits = level().electric.circuits.filter((c) => c.kind === def.kind);
      const sel = Object.assign(document.createElement('select'), {
        innerHTML: circuits.map((c) => `<option value="${c.id}">${c.name}</option>`).join('') + '<option value="">Circuito nuevo</option>',
      });
      sel.value = point.circuit;
      sel.addEventListener('change', () => edit((h, l) => assignCircuit(h, l, point.id, sel.value || null)));
      nodes.push(field('Circuito', sel));
    }
    nodes.push(positionRow());
    nodes.push(el('div', { className: 'h-row' }, small('Duplicar', duplicateSelected), small('Eliminar', removeSelected)));
    box.replaceChildren(...nodes);
    return;
  }
  if (opening) {
    const title = opening.type === 'door' ? 'Puerta' : 'Ventana';
    nodes.push(el('h3', { text: title }));
    const width = numberInput(opening.width / 100, { step: 0.05, min: 0.4, max: 4 });
    width.addEventListener('change', () => {
      const cm = metersToCm(width.value);
      const ok = edit((h, l) => {
        const o = l.openings.find((x) => x.id === opening.id);
        if (o.pos + cm > spanOf(wall)) return false;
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
    const len = numberInput(metersText(wallLength(wall)), { step: 0.05, min: 0.2, max: 60 });
    len.addEventListener('change', () => {
      if (!edit((h, l) => setWallLength(l, wall.id, metersToCm(len.value)))) { notice('No se pudo cambiar el largo: alguna abertura dejaría de entrar.'); drawSelection(); }
    });
    const thick = Object.assign(document.createElement('select'), { innerHTML: [10, 15, 20, 30, 40].map((t) => `<option value="${t}">${t} cm</option>`).join('') });
    thick.value = String(wall.thick);
    thick.addEventListener('change', () => edit((h, l) => { l.walls.find((x) => x.id === wall.id).thick = Number(thick.value); }));
    nodes.push(el('div', { className: 'pair' }, field('Largo (m)', len), field('Espesor', thick)));
    nodes.push(positionRow());
    nodes.push(el('div', { className: 'h-row' }, small('Duplicar', duplicateSelected), small('Eliminar muro', removeSelected)));
  } else {
    nodes.push(el('h3', { text: 'Nombre del ambiente' }));
    const text = Object.assign(document.createElement('input'), { type: 'text', value: label.text, maxLength: 40 });
    text.addEventListener('change', () => edit((h, l) => { l.labels.find((x) => x.id === label.id).text = text.value.trim() || 'Ambiente'; }));
    nodes.push(field('Nombre', text), positionRow(), el('div', { className: 'h-row' }, small('Duplicar', duplicateSelected), small('Eliminar nombre', removeSelected)));
  }
  box.replaceChildren(...nodes);
}

function drawLevels() {
  const houseLevels = hs.house.levels;
  $('#h-levels').replaceChildren(...houseLevels.map((l, i) => el('button', {
    type: 'button', className: 'st-level', textContent: l.name, onclick: () => setLevel(i),
    ariaPressed: String(i === hs.level),
  })));
  $$('#h-levels button').forEach((b, i) => b.setAttribute('aria-pressed', String(i === hs.level)));
  $('#h-lname').value = level().name;
  $('#h-lheight').value = metersText(level().height);
  $('#h-dellevel').disabled = houseLevels.length < 2;
}

function drawRooms() {
  const { rooms, coveredM2 } = hs.analysis;
  $('#h-rooms').replaceChildren(...rooms.map((r) => {
    const dims = r.rect ? ` · ${fmtM(r.bbox.w)} × ${fmtM(r.bbox.h)}` : '';
    const row = el('li', {}, el('span', { text: `${r.name || 'Ambiente sin nombre'} — ${m2(r.area)}${dims}` }));
    if (r.rect) row.append(small('Amoblar', () => emit('furnish:room', { w: r.bbox.w, l: r.bbox.h, name: r.name })));
    const fin = finishOf(level(), hs.analysis, r);
    const pick = (key, cat, none) => {
      const s = selectInput([['', none], ...Object.entries(cat).map(([k, v]) => [k, v.label])], fin[key] ?? '');
      s.className = 'h-mini';
      s.setAttribute('aria-label', `${none.split(':')[0]} de ${r.name || 'este ambiente'}`);
      s.addEventListener('change', () => edit((h, l) => setFinish(h, l, hs.analysis, r, { [key]: s.value || null })));
      return s;
    };
    row.append(el('div', { className: 'h-finish' }, pick('floor', FLOORS, 'Piso: sin definir'), pick('wall', WALLS, 'Paredes: sin definir')));
    return row;
  }));
  const useful = rooms.reduce((s, r) => s + r.area, 0);
  $('#h-totals').textContent = rooms.length
    ? `Superficie útil: ${m2(useful)} · Cubierta total con muros: ${m2(coveredM2)}`
    : 'Dibujá muros que cierren un espacio y los ambientes aparecen solos.';
}

// Estado de los controles fijos: deshacer/rehacer, secciones según la capa y barra de estado.
function drawChrome() {
  $('#h-thickfield').hidden = hs.layer !== 'arq';
  $('#h-elec').hidden = hs.layer !== 'electric';
  $('#h-san').hidden = hs.layer !== 'sanitary';
  $('#h-net').hidden = !LAYERS[hs.layer];
  $('#h-arq').hidden = hs.layer !== 'arq';
  $('#h-undo').disabled = !hs.hist.length;
  $('#h-redo').disabled = !hs.fut.length;
  $('#st-sel').textContent = hs.sel.length ? `${hs.sel.length} ${hs.sel.length === 1 ? 'elemento elegido' : 'elementos elegidos'}` : 'Nada elegido';
  $('#st-level').textContent = `${level().name} · ${metersComma(level().height)} m de alto`;
  $('#st-snap').setAttribute('aria-pressed', String(hs.snap));
  $('#st-snap').textContent = hs.snap ? 'Imán: sí' : 'Imán: no';
}

const kg = (n) => String(n).replace('.', ',');

function drawQuant() {
  if (hs.layer !== 'arq') return;
  const analyses = hs.house.levels.map((l, i) => (i === hs.level ? hs.analysis : analyzeLevel(l)));
  const q = computeQuantities(hs.house, analyses);
  const t = q.totals;
  const lines = [
    `Muros: ${kg(t.wallLengthM)} m lineales · ${kg(t.wallNetM2)} m² netos`,
    `Revoque (las dos caras): ${kg(t.plasterM2)} m²`,
    ...q.masonry.map((m) => `Ladrillo ${m.kind}: ~${m.units} u (${kg(m.netM2)} m²)`),
    ...q.openings.map((o) => `${o.count} × ${o.type === 'door' ? (o.count === 1 ? 'puerta' : 'puertas') : (o.count === 1 ? 'ventana' : 'ventanas')} de ${fmtM(o.width)} × ${fmtM(o.h)}`),
    `Pisos: ${kg(t.floorM2)} m² útiles · losa o cubierta: ${kg(t.slabM2)} m²`,
    ...(t.roofM2 ? [`Techo: ${kg(t.roofM2)} m² de cubierta`] : []),
    ...(t.stairs ? [`Escaleras: ${t.stairs}`] : []),
  ];
  $('#h-quant').replaceChildren(...(t.wallLengthM ? lines : ['Dibujá muros y acá aparece el cómputo.']).map((x) => el('div', { text: x })));
}

function drawElec() {
  if (hs.layer !== 'electric') return;
  const analyses = hs.house.levels.map((l, i) => (i === hs.level ? hs.analysis : analyzeLevel(l)));
  $('#h-checks').replaceChildren(...checkElectric(hs.house, analyses).map((c) => el('li', { className: c.severity },
    el('span', { text: c.text }), el('span', { className: 'src', text: c.source === 'AEA' ? ' (AEA 90364)' : '' }))));
  const comp = computeElectric(hs.house);
  const rows = Object.entries(comp.counts).map(([t, n]) => `${n} × ${POINT_TYPES[t].label.replace(/^./, (c) => c.toLowerCase())}`);
  const lines = [
    ...comp.circuits.map((c) => `${c.name}${hs.house.levels.length > 1 ? ` (${c.level})` : ''}: ${c.points} ${c.points === 1 ? 'punto' : 'puntos'}${c.routed ? ` · ~${Math.ceil(c.conduitM)} m` : ''} · cable ${kg(c.section)} mm²`),
    ...(rows.length ? [`Puntos: ${rows.join(', ')}`] : []),
    ...(comp.conduitM ? [`Canalización: ~${comp.conduitM} m`] : []),
    ...comp.cable.map((c) => `Cable de ${kg(c.section)} mm²: ~${c.m} m`),
  ];
  $('#h-compute').replaceChildren(...lines.map((t) => el('div', { text: t })));
  void CIRCUIT_KINDS;
}

// Criterios generales de la estructura (fundación, espesor de losa y suelo).
function structureForm() {
  const cfg = hs.house.structure ?? STRUCT_DEFAULT;
  const found = selectInput(Object.entries(FOUNDATIONS), cfg.foundation);
  found.addEventListener('change', () => edit((h) => setStructure(h, { foundation: found.value })));
  const slab = numberInput(cfg.slabCm, { step: 1, min: 8, max: 30 });
  slab.addEventListener('change', () => edit((h) => setStructure(h, { slabCm: slab.value })));
  const soil = numberInput(String(cfg.soil), { step: 0.1, min: 0.3, max: 6 });
  soil.addEventListener('change', () => edit((h) => setStructure(h, { soil: soil.value })));
  return [field('Fundación', found), el('div', { className: 'pair' }, field('Losa (cm)', slab), field('Suelo (kg/cm²)', soil))];
}

// Gas, calefacción y pluvial: revisión y cómputo de la capa activa (todas comparten la misma fábrica).
function drawNet() {
  const net = LAYERS[hs.layer];
  if (!net) return;
  const analyses = hs.house.levels.map((l, i) => (i === hs.level ? hs.analysis : analyzeLevel(l)));
  $('#h-nchecks').replaceChildren(...net.check(hs.house, analyses).map((c) => el('li', { className: c.severity }, el('span', { text: c.text }))));
  const comp = net.compute(hs.house);
  const rows = Object.entries(comp.counts).map(([t, n]) => `${n} × ${net.types[t].label.replace(/^./, (c) => c.toLowerCase())}`);
  const lines = [
    ...(rows.length ? [`Puntos: ${rows.join(', ')}`] : []),
    ...comp.pipes.map((p) => `${p.label}: ~${p.m} m de caño de ${p.diameter} mm`),
    ...(comp.elbows ? [`Piezas (aprox.): ${comp.elbows} codos y ${comp.tees} uniones T`] : []),
    ...(comp.lines ?? []),
  ];
  $('#h-nextra').replaceChildren(...(net.actions ?? []).map((a) => small(a.label, () => edit((h) => a.run(h, h.levels[hs.level])))), ...(hs.layer === 'structure' ? structureForm() : []));
  $('#h-ncompute').replaceChildren(...lines.map((t) => el('div', { text: t })));
  $('#h-nhelp').textContent = net.summaryHelp;
}

function drawSan() {
  if (hs.layer !== 'sanitary') return;
  const analyses = hs.house.levels.map((l, i) => (i === hs.level ? hs.analysis : analyzeLevel(l)));
  $('#h-schecks').replaceChildren(...checkSanitary(hs.house, analyses).map((c) => el('li', { className: c.severity }, el('span', { text: c.text }))));
  const comp = computeSanitary(hs.house);
  const rows = Object.entries(comp.counts).map(([t, n]) => `${n} × ${SAN_TYPES[t].label.replace(/^./, (c) => c.toLowerCase())}`);
  const lines = [
    ...(rows.length ? [`Artefactos: ${rows.join(', ')}`] : []),
    ...comp.pipes.map((p) => `${p.label}: ~${p.m} m de caño de ${p.diameter} mm`),
    ...(comp.elbows ? [`Piezas (aprox.): ${comp.elbows} codos y ${comp.tees} uniones T`] : []),
  ];
  $('#h-scompute').replaceChildren(...lines.map((t) => el('div', { text: t })));
}

export function initPanel() {
  $('#h-thick').addEventListener('change', (e) => { hs.thick = Number(e.target.value); });
  $('#h-undo').addEventListener('click', undo);
  $('#h-redo').addEventListener('click', redo);
  $('#h-addlevel').addEventListener('click', nextLevel);
  $('#h-dellevel').addEventListener('click', removeLevel);
  $('#h-lname').addEventListener('change', (e) => renameLevel({ name: e.target.value.trim() || 'Planta' }));
  $('#h-lheight').addEventListener('change', (e) => {
    const cm = metersToCm(e.target.value);
    if (cm >= 200 && cm <= 500) renameLevel({ height: cm });
    else drawLevels();
  });
  $('#st-snap').addEventListener('click', toggleSnap);
  const refresh = () => { drawChrome(); drawSelection(); drawLevels(); drawRooms(); drawQuant(); drawElec(); drawSan(); drawNet(); };
  on('house:layer', refresh);
  on('house:changed', () => { drawChrome(); drawLevels(); drawRooms(); drawQuant(); drawElec(); drawSan(); drawNet(); if (!document.activeElement?.closest('#h-sel')) drawSelection(); });
  on('house:selection', () => { drawChrome(); drawSelection(); if (hs.sel.length) showTab('props'); });
  on('house:view', drawChrome);
  on('house:level', refresh);
  refresh();
}
