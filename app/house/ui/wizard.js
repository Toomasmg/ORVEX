// Asistente de casa (programa → planta) y "Mis casas" (casas guardadas en esta computadora).
import { $, el, say } from '../../ui/dom.js';
import { generateHouse, TEMPLATES, sanitizeProgram, LIMITS } from '../generate.js';
import { buildHouseDrawing } from '../export.js';
import { analyzeLevel } from '../rooms.js';
import { drawingToSvg } from '../../export/svg.js';
import { listHouses, saveHouseAs, loadSavedHouse, deleteSavedHouse, houseText } from '../../projects/houses.js';
import { bundleAssets, restoreAssets } from '../../underlay/assets.js';
import { assetsFromFileText } from '../model.js';
import { metersText, metersComma } from '../../units.js';
import { hs } from './store.js';
import { field, numberInput, selectInput } from './form.js';

/** @type {Record<string, any>} */
let program = { ...TEMPLATES[1] };
let onUse = (_house) => {};

// Una vista por planta (con dos plantas, una al lado de la otra y con su nombre).
function previewOf(result) {
  const many = result.house.levels.length > 1;
  return result.house.levels.map((lvl) => {
    const d = buildHouseDrawing({ level: lvl, analysis: analyzeLevel(lvl), mode: 'plano', house: result.house });
    return `<figure class="gen-level">${many ? `<figcaption>${lvl.name}</figcaption>` : ''}${drawingToSvg(d, { width: many ? 300 : 420 })}</figure>`;
  }).join('');
}

function renderWizard() {
  const box = $('#gen-body');
  const result = generateHouse(program);
  const num = (key, label, props) => {
    const i = numberInput(String(program[key]), props);
    i.addEventListener('change', () => { program = { ...program, [key]: Number(i.value) }; program = { ...program, ...sanitizeProgram(program) }; renderWizard(); });
    return field(label, i);
  };
  const meters = (key, label, min, max) => {
    const i = numberInput(metersText(program[key]), { step: 0.5, min: min / 100, max: max / 100 });
    i.addEventListener('change', () => { program = { ...program, [key]: Math.round(Number(i.value.replace(',', '.')) * 100) }; program = { ...program, ...sanitizeProgram(program) }; renderWizard(); });
    return field(label, i);
  };
  const levels = selectInput([['1', 'Una planta'], ['2', 'Dos plantas (dormitorios arriba)']], String(program.levels ?? 1));
  levels.addEventListener('change', () => { program = { ...program, levels: Number(levels.value) }; renderWizard(); });
  const street = selectInput([['S', 'Sur (abajo)'], ['N', 'Norte (arriba)'], ['E', 'Este (derecha)'], ['W', 'Oeste (izquierda)']], program.street ?? 'S');
  street.addEventListener('change', () => { program = { ...program, street: street.value }; renderWizard(); });
  const kitchen = Object.assign(document.createElement('input'), { type: 'checkbox', checked: program.openKitchen });
  kitchen.addEventListener('change', () => { program = { ...program, openKitchen: kitchen.checked }; renderWizard(); });
  const chips = el('div', { className: 'h-row' }, ...TEMPLATES.map((t) => {
    const b = el('button', { type: 'button', className: 'btn ghost small', text: t.name, onclick: () => { program = { ...t }; renderWizard(); } });
    b.setAttribute('aria-pressed', String(program.id === t.id));
    return b;
  }));
  const preview = el('div', { className: 'h-docprev gen-preview' });
  preview.innerHTML = previewOf(result);
  box.replaceChildren(
    el('p', { className: 'help', text: 'Elegí una plantilla o cargá tu programa: ORVEX arma una planta de ejemplo con el estar del lado de la calle y los dormitorios al fondo. Después la editás como cualquier casa.' }),
    chips,
    el('div', { className: 'pair' }, num('bedrooms', 'Dormitorios', { min: LIMITS.bedrooms[0], max: LIMITS.bedrooms[1], step: 1 }), num('bathrooms', 'Baños', { min: LIMITS.bathrooms[0], max: LIMITS.bathrooms[1], step: 1 })),
    field('Plantas', levels),
    el('label', { className: 'h-check' }, kitchen, el('span', { text: 'Cocina integrada al estar' })),
    el('div', { className: 'pair' }, meters('lotW', 'Ancho del terreno (m)', LIMITS.lotW[0], LIMITS.lotW[1]), meters('lotH', 'Largo del terreno (m)', LIMITS.lotH[0], LIMITS.lotH[1])),
    field('La calle está al', street),
    el('p', { className: 'help', text: `${result.house.levels.length > 1 ? 'Dos plantas' : 'Planta'} de ${metersComma(result.size.w)} × ${metersComma(result.size.d)} m · ${String(result.coveredM2).replace('.', ',')} m² cubiertos${result.house.levels.length > 1 ? ' en total' : ''}.` }),
    ...result.warnings.map((w) => el('p', { className: 'help warn', role: 'alert', text: `⚠ ${w}` })),
    preview,
  );
  $('#gen-use').onclick = () => { $('#gen-dlg').close(); onUse(result.house); };
}

function renderMine() {
  const list = $('#myh-list');
  const items = listHouses();
  list.replaceChildren(...(items.length ? items.map((h) => {
    const open = el('button', { type: 'button', className: 'btn ghost small', text: 'Abrir', onclick: () => {
      const house = loadSavedHouse(h.id);
      if (!house) { say('Esa casa guardada está dañada.'); return; }
      restoreAssets(assetsFromFileText(houseText(h.id) ?? ''));
      $('#myh-dlg').close(); onUse(house);
    } });
    const del = el('button', { type: 'button', className: 'btn ghost small', text: 'Borrar', onclick: () => { deleteSavedHouse(h.id); renderMine(); } });
    del.setAttribute('aria-label', `Borrar ${h.name}`);
    open.setAttribute('aria-label', `Abrir ${h.name}`);
    return el('li', { className: 'myh-item' }, el('span', { className: 'strong', text: h.name }), el('span', { className: 'help', text: new Date(h.updated).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' }) }), open, del);
  }) : [el('li', { className: 'help', text: 'Todavía no guardaste casas. Se guardan solo en esta computadora; para llevarlas a otra usá Guardar (archivo).' })]));
}

export function initWizard({ replaceHouse }) {
  onUse = (house) => { replaceHouse(house); say('Casa lista. Con Ctrl+Z volvés a la anterior.'); };
  $('#h-wizard').addEventListener('click', () => { renderWizard(); $('#gen-dlg').showModal(); });
  $('#gen-close').addEventListener('click', () => $('#gen-dlg').close());
  $('#h-mine').addEventListener('click', () => { $('#myh-name').value = hs.house.project?.name || ''; renderMine(); $('#myh-dlg').showModal(); });
  $('#myh-close').addEventListener('click', () => $('#myh-dlg').close());
  $('#myh-save').addEventListener('click', () => {
    const r = saveHouseAs(hs.house, $('#myh-name').value, bundleAssets(hs.house));
    $('#myh-msg').textContent = r.ok ? 'Guardada.' : r.reason;
    renderMine();
  });
}
