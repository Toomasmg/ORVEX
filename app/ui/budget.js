// Panel de presupuesto: precios por mueble (los carga la persona), total y lista de compras en CSV.
import { buildBudget, budgetToCsv } from '../budget.js';
import { loadPrices, savePrices } from '../storage.js';
import { saveTextFile } from '../platform.js';
import { state, cur, on } from '../state.js';
import { $, el, say } from './dom.js';

let data = { currency: '$', prices: {} };
const money = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 });

const current = () => buildBudget(cur(), data.prices);
const fmt = (n) => `${data.currency} ${money.format(n)}`;

function drawTotals() {
  const b = current();
  $('#b-total').textContent = fmt(b.total);
  b.rows.forEach((r) => { const td = $(`[data-sub="${r.id}"]`); if (td) td.textContent = fmt(r.subtotal); });
  const pending = $('#b-pending');
  pending.hidden = b.pending === 0;
  pending.textContent = b.pending ? `Falta el precio de ${b.pending} ${b.pending === 1 ? 'mueble' : 'muebles'}: el total es parcial.` : '';
}

function draw() {
  if (!cur()) return;
  $('#b-currency').value = data.currency;
  const { rows } = current();
  $('#b-body').replaceChildren(...rows.map((r) => {
    const input = el('input', { type: 'number', min: '0', step: '1', inputMode: 'decimal', value: r.unit || '', placeholder: '0' });
    input.setAttribute('aria-label', `Precio unitario de ${r.name}`);
    input.addEventListener('input', () => {
      const n = Number(input.value);
      if (n > 0) data.prices[r.id] = n; else delete data.prices[r.id];
      savePrices(data);
      drawTotals();
    });
    const sub = el('td', { className: 'num' });
    sub.dataset.sub = r.id;
    return el('tr', {}, el('td', { text: r.name }), el('td', { className: 'num', text: String(r.qty) }), el('td', {}, input), sub);
  }));
  drawTotals();
}

async function downloadCsv() {
  try {
    const res = await saveTextFile({
      defaultName: `orvex-${state.cfg.use}-lista-de-compras.csv`,
      text: budgetToCsv(current(), data.currency),
      mime: 'text/csv',
      filterName: 'Lista de compras (CSV)',
      ext: 'csv',
    });
    if (res.saved) say(res.path ? `Lista guardada en ${res.path}.` : 'Lista descargada.');
  } catch {
    say('No se pudo guardar el archivo. Probá con otra carpeta.');
  }
}

export function initBudget() {
  data = loadPrices();
  $('#b-currency').addEventListener('input', (e) => {
    data.currency = e.target.value.trim() || '$';
    savePrices(data);
    drawTotals();
  });
  $('#b-csv').addEventListener('click', downloadCsv);
  on('variant:shown', draw);
  on('layout:changed', draw);
}
