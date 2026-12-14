// Panel "Terreno y techo": datos del lote con sus retiros y del techo, con la verificación y la exportación de la implantación.
import { $, el } from '../../ui/dom.js';
import { on } from '../../state.js';
import { metersText } from '../../units.js';
import { toPdf } from '../../export/pdf.js';
import { toDxf } from '../../export/dxf.js';
import { createLot, removeLot, patchLot } from '../../site/model.js';
import { checkSite } from '../../site/check.js';
import { buildImplantacion } from '../../site/export.js';
import { setRoof, removeRoof, addDormer, removeDormer, ROOF_TYPES, MAX_DORMERS } from '../../roof/model.js';
import { roofGeometry } from '../../roof/geometry.js';
import { isLicensed } from '../../license/state.js';
import { hs, edit } from './store.js';
import { fitView } from './canvas.js';
import { field, numberInput, small, selectInput, metersToCm, cmToMeters } from './form.js';

const kg = (n) => String(n).replace('.', ',');
const dir = (s) => ({ N: 'Norte (arriba)', S: 'Sur (abajo)', E: 'Este (derecha)', W: 'Oeste (izquierda)' })[s];
const sides = ['N', 'S', 'E', 'W'].map((s) => [s, dir(s)]);

let refs = []; // campos enlazados al modelo: se actualizan al deshacer o al cambiar la casa sin rehacer el formulario
let analysesOf = () => [];

// Crea un campo numérico enlazado: `get` lee el valor del modelo (ya en la unidad que se muestra) y `set` lo aplica.
function bound(input, get, set) {
  input.value = get();
  input.addEventListener('change', () => { if (!set(input.value)) input.value = get(); });
  refs.push({ input, get });
  return input;
}

const apply = (fn) => edit((h) => fn(h));
const metersField = (label, get, set) => field(label, bound(numberInput('', { step: 0.1 }), get, set));

function lotForm(box, exportFile) {
  const lot = hs.house.lot;
  if (!lot) {
    box.replaceChildren(
      el('p', { className: 'help', text: 'Cargá el terreno para ver cómo entra la casa, los retiros y la ocupación del suelo.' }),
      small('Crear terreno', () => { apply((h) => { createLot(h); }); fitView(hs.house.lot); }),
    );
    return;
  }
  const L = () => hs.house.lot;
  const lotNum = (key) => metersField(
    { w: 'Ancho (m)', h: 'Largo (m)', x: 'Posición X (m)', y: 'Posición Y (m)' }[key],
    () => cmToMeters(L()[key]), (v) => apply((h) => patchLot(h, { [key]: metersToCm(v) })));
  const setback = (key, label) => metersField(label, () => cmToMeters(L().setbacks[key]), (v) => apply((h) => patchLot(h, { setbacks: { [key]: metersToCm(v) } })));
  const street = selectInput(sides, lot.street);
  street.addEventListener('change', () => apply((h) => patchLot(h, { street: street.value })));
  refs.push({ input: street, get: () => L().street });
  const slopeHigh = selectInput(sides, lot.slope?.high ?? 'N');
  slopeHigh.addEventListener('change', () => apply((h) => patchLot(h, { slope: h.lot.slope ? { ...h.lot.slope, high: slopeHigh.value } : null })));
  refs.push({ input: slopeHigh, get: () => L().slope?.high ?? 'N' });
  const limit = (key, label, step) => field(label, bound(numberInput('', { step, min: 0, placeholder: 'Sin límite' }), () => L()[key] ?? '', (v) => apply((h) => patchLot(h, { [key]: v === '' ? null : v }))));
  box.replaceChildren(
    el('div', { className: 'pair' }, lotNum('w'), lotNum('h')),
    el('div', { className: 'pair' }, lotNum('x'), lotNum('y')),
    field('La calle está al', street),
    el('h4', { text: 'Retiros' }),
    el('div', { className: 'pair' }, setback('front', 'Frente (m)'), setback('back', 'Fondo (m)')),
    el('div', { className: 'pair' }, setback('left', 'Lateral izq. (m)'), setback('right', 'Lateral der. (m)')),
    el('p', { className: 'help', text: 'Izquierda y derecha se miden mirando desde la calle hacia el terreno. Los valores iniciales son de ejemplo: cargá los de tu municipio.' }),
    el('h4', { text: 'Pendiente del terreno' }),
    el('div', { className: 'pair' },
      field('Sube hacia el', slopeHigh),
      field('Pendiente (%)', bound(numberInput('', { step: 1, min: 0, max: 60 }), () => L().slope?.pct ?? 0, (v) => apply((h) => patchLot(h, { slope: Number(v) ? { high: h.lot.slope?.high ?? 'N', pct: Number(v) } : null }))))),
    el('p', { className: 'help', text: '10 % = sube 1 m cada 10 m. La casa se apoya en una plataforma a nivel del centro: ORVEX estima la excavación, el relleno y el muro de contención.' }),
    el('div', { className: 'pair' }, limit('maxFos', 'FOS máx. (%)', 1), limit('maxFot', 'FOT máx.', 0.1)),
    el('ul', { className: 'h-checks', id: 'h-lot-checks' }),
    el('div', { className: 'h-row' },
      small('Implantación en PDF', () => exportFile({ ext: 'pdf', filterName: 'Plano de implantación (PDF)', mime: 'application/pdf', name: 'orvex-implantacion', make: () => toPdf(buildImplantacion(hs.house, analysesOf()), { unlicensed: !isLicensed() }) })),
      small('Implantación en DXF', () => exportFile({ ext: 'dxf', filterName: 'Plano de implantación (DXF)', mime: 'application/dxf', name: 'orvex-implantacion', make: () => toDxf(buildImplantacion(hs.house, analysesOf())) })),
      small('Ver todo el terreno', () => fitView(hs.house.lot)),
      small('Quitar terreno', () => apply((h) => { removeLot(h); }))),
  );
}

function roofForm(box) {
  const roof = hs.house.roof;
  const type = selectInput([['none', 'Sin techo'], ...Object.entries(ROOF_TYPES)], roof?.type ?? 'none');
  type.addEventListener('change', () => apply((h) => (type.value === 'none' ? removeRoof(h) : setRoof(h, { type: type.value }))));
  refs.push({ input: type, get: () => hs.house.roof?.type ?? 'none' });
  const nodes = [field('Tipo de techo', type)];
  if (roof) {
    const R = () => hs.house.roof;
    nodes.push(el('div', { className: 'pair' },
      field('Pendiente (%)', bound(numberInput('', { step: 1, min: 0, max: 150 }), () => R().pitch, (v) => apply((h) => setRoof(h, { pitch: v })))),
      field('Alero (m)', bound(numberInput('', { step: 0.05, min: 0, max: 1.5 }), () => cmToMeters(R().overhang), (v) => apply((h) => setRoof(h, { overhang: metersToCm(v) }))))));
    if (roof.type === 'gable' || roof.type === 'gambrel') {
      nodes.push(field('Alero de los frentes (m)', bound(numberInput('', { step: 0.05, min: 0, max: 1.5, placeholder: 'Igual al lateral' }), () => (R().overhangEnd == null ? '' : cmToMeters(R().overhangEnd)), (v) => apply((h) => setRoof(h, { overhangEnd: v === '' ? null : metersToCm(v) })))));
    }
    if (roof.type === 'gambrel') {
      nodes.push(el('div', { className: 'pair' },
        field('Pendiente alta (%)', bound(numberInput('', { step: 1, min: 0, max: 150 }), () => R().pitch2, (v) => apply((h) => setRoof(h, { pitch2: v })))),
        field('Quiebre (%)', bound(numberInput('', { step: 5, min: 15, max: 85 }), () => R().breakAt, (v) => apply((h) => setRoof(h, { breakAt: v }))))),
        el('p', { className: 'help', text: 'La pendiente de arriba es el tramo bajo y empinado; la alta es el tramo de arriba, más suave. El quiebre dice a qué altura del ancho cambia.' }));
    }
    if (roof.type === 'gable' || roof.type === 'gambrel') {
      const axis = selectInput([['auto', 'Automática (lado largo)'], ['x', 'Horizontal'], ['y', 'Vertical']], roof.axis);
      axis.addEventListener('change', () => apply((h) => setRoof(h, { axis: axis.value })));
      refs.push({ input: axis, get: () => R().axis });
      nodes.push(field('Dirección de la cumbrera', axis));
    }
    if (roof.type === 'gable') {
      nodes.push(el('h4', { text: 'Lucarnas' }));
      roof.dormers.forEach((d, i) => {
        const side = selectInput([['A', 'Lado norte/oeste'], ['B', 'Lado sur/este']], d.side);
        side.addEventListener('change', () => apply((h) => { h.roof = { ...h.roof, dormers: h.roof.dormers.map((x, j) => (j === i ? { ...x, side: side.value } : x)) }; setRoof(h, {}); }));
        refs.push({ input: side, get: () => R().dormers[i]?.side ?? 'A' });
        const pos = bound(numberInput('', { step: 5, min: 5, max: 95 }), () => R().dormers[i]?.pos ?? 50, (v) => apply((h) => setRoof(h, { dormers: h.roof.dormers.map((x, j) => (j === i ? { ...x, pos: v } : x)) })));
        const width = bound(numberInput('', { step: 0.1, min: 0.6, max: 3 }), () => cmToMeters(R().dormers[i]?.width ?? 120), (v) => apply((h) => setRoof(h, { dormers: h.roof.dormers.map((x, j) => (j === i ? { ...x, width: metersToCm(v) } : x)) })));
        nodes.push(el('div', { className: 'pair' }, field(`Lucarna ${i + 1}: lado`, side), field('Posición (%)', pos)), el('div', { className: 'pair' }, field('Ancho (m)', width), small('Quitar', () => apply((h) => { removeDormer(h, i); }))));
      });
      if (roof.dormers.length < MAX_DORMERS) nodes.push(small('Agregar lucarna', () => apply((h) => { addDormer(h, { pos: 20 + ((hs.house.roof?.dormers.length ?? 0) * 30) % 70 }); })));
    }
    if (roof.type === 'shed') {
      const high = selectInput(sides, roof.high);
      high.addEventListener('change', () => apply((h) => setRoof(h, { high: high.value })));
      refs.push({ input: high, get: () => R().high });
      nodes.push(field('Lado más alto', high));
    }
    nodes.push(el('div', { className: 'h-compute', id: 'h-roof-res' }),
      el('p', { className: 'help', text: 'El techo se apoya sobre el último nivel. La pendiente mínima depende del material (chapa, teja, membrana): confirmala con el fabricante.' }));
  } else {
    nodes.push(el('p', { className: 'help', text: 'Elegí un tipo de techo para verlo en 3D y sumar su superficie al cómputo.' }));
  }
  box.replaceChildren(...nodes);
}

// Resultados que se recalculan en cada cambio sin tocar los campos.
function results() {
  const info = checkSite(hs.house, analysesOf());
  const list = $('#h-lot-checks');
  if (list && info) list.replaceChildren(...info.checks.map((c) => el('li', { className: c.severity === 'ok' || c.severity === 'info' ? '' : 'warn', text: c.text })));
  const res = $('#h-roof-res');
  const g = roofGeometry(hs.house);
  if (res) {
    res.replaceChildren(...(g ? [
      `Superficie de cubierta: ${kg(g.slopeM2.toFixed(1))} m² (en planta ${kg(g.planM2.toFixed(1))} m²)`,
      ...(g.rise ? [`Altura sobre el último nivel: ${kg(metersText(g.rise))} m`] : []),
      ...(g.dormersAsked ? [g.dormersPlaced === g.dormersAsked ? `Lucarnas: ${g.dormersPlaced}` : `Lucarnas dibujadas: ${g.dormersPlaced} de ${g.dormersAsked}. Las demás no entran: el techo necesita más pendiente (unos 45 %) o más ancho.`] : []),
      `Inclinación: ${kg(g.slopeDeg.toFixed(1))}°${g.ridgeM ? ` · cumbrera ${kg(g.ridgeM.toFixed(1))} m` : ''}`,
    ] : ['Dibujá muros en el último nivel para calcular el techo.']).map((t) => el('div', { text: t })));
  }
}

let structure = '';
const structureOf = () => `${hs.house.lot ? 'lot' : 'nolot'}|${hs.house.roof?.type ?? 'none'}|${hs.house.roof?.dormers.length ?? 0}`;

function sync() {
  if (structureOf() !== structure) {
    structure = structureOf();
    refs = [];
    lotForm($('#h-lot'), exportRef);
    roofForm($('#h-roof'));
  }
  for (const { input, get } of refs) if (document.activeElement !== input) input.value = get();
  results();
}

let exportRef = () => {};

export function initSitePanel({ exportFile, drawing3d }) {
  exportRef = exportFile;
  analysesOf = drawing3d;
  sync();
  on('house:changed', sync);
  on('house:level', sync);
}

