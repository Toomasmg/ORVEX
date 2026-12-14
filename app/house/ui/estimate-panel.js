// Panel "Presupuesto": líneas de materiales con sus cantidades, precios que carga la persona y totales. Se exporta a CSV (Excel).
import { $, el } from '../../ui/dom.js';
import { on } from '../../state.js';
import { loadEstimateSettings, saveEstimateSettings } from '../../storage.js';
import { buildEstimate, estimateToCsv, sanitizeEstimateSettings } from '../../estimate/model.js';
import { hs } from './store.js';
import { field, numberInput, small } from './form.js';

let analysesOf = () => [];
/** @type {(opts: object) => unknown} */
let exportFile = () => {};
let settings = sanitizeEstimateSettings(null);
let dirty = true;

const nf = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2, minimumFractionDigits: 0 });
const money = (v) => `${settings.currency} ${nf.format(v)}`;
const visible = () => !$('[data-panel="budget"]').hidden;

function persist() { saveEstimateSettings(settings); }

// Recalcula solo los números (subtotales y totales) para no perder el foco mientras se escribe un precio.
function updateNumbers(refs, est) {
  est.groups.forEach((g, gi) => g.rows.forEach((r, ri) => { refs.rows[gi][ri].textContent = r.price ? money(r.subtotal) : '—'; }));
  refs.totals.materials.textContent = money(est.materials);
  refs.totals.labour.textContent = money(est.labour);
  refs.totals.contingency.textContent = money(est.contingency);
  refs.totals.total.textContent = money(est.total);
  refs.pending.textContent = est.pending ? `Faltan precios en ${est.pending} ${est.pending === 1 ? 'línea' : 'líneas'}: el total no las incluye.` : 'Todas las líneas tienen precio.';
}

function render() {
  dirty = false;
  const box = $('#h-estimate');
  const est = buildEstimate(hs.house, analysesOf(), settings);
  const refs = { rows: [], totals: {}, pending: el('p', { className: 'help' }) };
  const nodes = [];
  if (!est.groups.length) {
    box.replaceChildren(el('p', { className: 'help', text: 'Dibujá muros, aberturas o instalaciones y acá aparece la lista de materiales para presupuestar.' }));
    return;
  }
  const cur = Object.assign(document.createElement('input'), { type: 'text', value: settings.currency, maxLength: 6 });
  cur.addEventListener('change', () => { settings = sanitizeEstimateSettings({ ...settings, currency: cur.value }); persist(); render(); });
  const pct = (key, label) => {
    const i = numberInput(settings[key], { step: 1, min: 0, max: 300 });
    i.addEventListener('change', () => { settings = sanitizeEstimateSettings({ ...settings, [key]: i.value }); persist(); updateNumbers(refs, buildEstimate(hs.house, analysesOf(), settings)); });
    return field(label, i);
  };
  nodes.push(el('div', { className: 'triple' }, field('Moneda', cur), pct('labourPct', 'Mano obra %'), pct('contingencyPct', 'Imprevistos %')));
  nodes.push(el('p', { className: 'help', text: 'Cargá el precio de cada línea. No hay precios incluidos: los materiales y la mano de obra varían por zona y por proveedor.' }));
  est.groups.forEach((g, gi) => {
    nodes.push(el('h4', { text: g.name }));
    refs.rows[gi] = [];
    for (const r of g.rows) {
      const price = numberInput(r.price || '', { step: 'any', min: 0, placeholder: 'Precio' });
      price.setAttribute('aria-label', `Precio de ${r.name}`);
      price.addEventListener('change', () => {
        const n = Number(price.value);
        const prices = { ...settings.prices };
        if (n > 0) prices[r.id] = n; else delete prices[r.id];
        settings = sanitizeEstimateSettings({ ...settings, prices });
        persist();
        updateNumbers(refs, buildEstimate(hs.house, analysesOf(), settings));
      });
      const sub = el('span', { className: 'sub' });
      refs.rows[gi].push(sub);
      nodes.push(el('div', { className: 'est-row' }, el('span', { className: 'est-name', text: r.name }), el('span', { className: 'qty', text: `${nf.format(r.qty)} ${r.unit}` }), price, sub));
    }
  });
  const t = (label, key, cls = '') => { const v = el('span'); refs.totals[key] = v; return [el('span', { className: cls, text: label }), Object.assign(v, { className: cls })]; };
  nodes.push(el('div', { className: 'est-total' }, ...t('Materiales', 'materials'), ...t('Mano de obra', 'labour'), ...t('Imprevistos', 'contingency'), ...t('Total', 'total', 'grand')));
  nodes.push(refs.pending);
  nodes.push(el('div', { className: 'h-row' }, small('Descargar para Excel (CSV)', () => exportFile({
    ext: 'csv', filterName: 'Presupuesto (CSV)', mime: 'text/csv', name: 'orvex-presupuesto', make: () => estimateToCsv(buildEstimate(hs.house, analysesOf(), settings), settings),
  }))));
  box.replaceChildren(...nodes);
  updateNumbers(refs, est);
}

export function initEstimatePanel({ exportFile: save, analyses }) {
  exportFile = save;
  analysesOf = analyses;
  settings = loadEstimateSettings();
  const refresh = () => { dirty = true; if (visible() && !document.activeElement?.closest('#h-estimate')) render(); };
  on('house:changed', refresh);
  on('house:level', refresh);
  on('house:tab', (name) => { if (name === 'budget' && dirty) render(); });
}
