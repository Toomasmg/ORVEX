// Presupuesto y lista de compras: los precios los carga la persona (no hay catálogo comercial incluido).
// Funciones puras: sin DOM ni almacenamiento.
import { PIECES } from './catalog.js';

const MAX_PRICE = 1_000_000_000;
const MAX_CURRENCY = 6;

// Precios guardados { currency, prices: { idDeMueble: número } } dejados en forma segura.
export function sanitizePrices(raw) {
  const prices = {};
  const source = raw?.prices && typeof raw.prices === 'object' ? raw.prices : {};
  for (const [id, v] of Object.entries(source)) {
    const n = Number(v);
    if (Object.hasOwn(PIECES, id) && Number.isFinite(n) && n > 0 && n <= MAX_PRICE) prices[id] = Math.round(n * 100) / 100;
  }
  const currency = typeof raw?.currency === 'string' ? raw.currency.trim().slice(0, MAX_CURRENCY) : '';
  return { currency: currency || '$', prices };
}

// Filas agrupadas por mueble con cantidad, precio unitario y subtotal.
export function buildBudget(variant, prices = {}) {
  const map = new Map();
  for (const p of variant.placed) {
    const row = map.get(p.id) || { id: p.id, name: p.name, qty: 0, unit: prices[p.id] || 0 };
    row.qty++;
    map.set(p.id, row);
  }
  const rows = [...map.values()].map((r) => ({ ...r, subtotal: Math.round(r.qty * r.unit * 100) / 100 }));
  const total = Math.round(rows.reduce((s, r) => s + r.subtotal, 0) * 100) / 100;
  const pending = rows.filter((r) => !r.unit).length; // muebles sin precio
  return { rows, total, pending };
}

const cell = (v) => `"${String(v).replace(/"/g, '""')}"`;
const num = (n) => String(n).replace('.', ',');

// CSV para Excel en español: separador «;», coma decimal y BOM para que respete las tildes.
export function budgetToCsv({ rows, total }, currency) {
  const lines = [['Mueble', 'Cantidad', `Precio unitario (${currency})`, `Subtotal (${currency})`].map(cell).join(';')];
  for (const r of rows) lines.push([cell(r.name), r.qty, num(r.unit), num(r.subtotal)].join(';'));
  lines.push([cell('Total'), '', '', num(total)].join(';'));
  return `﻿${lines.join('\r\n')}\r\n`;
}
