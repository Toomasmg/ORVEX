import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generate } from '../app/engine/index.js';
import { buildBudget, budgetToCsv, sanitizePrices } from '../app/budget.js';
import { renderIso } from '../app/render/iso.js';

test('el presupuesto agrupa por mueble, suma y avisa lo que falta', () => {
  const v = { placed: [{ id: 'mesaLuz', name: 'Mesa de luz' }, { id: 'mesaLuz', name: 'Mesa de luz' }, { id: 'cama2', name: 'Cama 2 plazas' }] };
  const b = buildBudget(v, { mesaLuz: 15000.5 });
  assert.deepEqual(b.rows.map((r) => [r.id, r.qty, r.subtotal]), [['mesaLuz', 2, 30001], ['cama2', 1, 0]]);
  assert.equal(b.total, 30001);
  assert.equal(b.pending, 1);
});

test('sanitizePrices descarta ids, valores y monedas inválidos', () => {
  const s = sanitizePrices({ currency: '  USD  ', prices: { cama2: '250000', nada: 5, mesaLuz: -3, placard: 'x', sofa3: 1e12 } });
  assert.deepEqual(s, { currency: 'USD', prices: { cama2: 250000 } });
  assert.deepEqual(sanitizePrices(null), { currency: '$', prices: {} });
});

test('el CSV usa ; y coma decimal, escapa comillas y lleva BOM', () => {
  const csv = budgetToCsv({ rows: [{ name: 'Mesa "chica"', qty: 2, unit: 10.5, subtotal: 21 }], total: 21 }, '$');
  assert.ok(csv.startsWith('﻿"Mueble";"Cantidad"'));
  assert.ok(csv.includes('"Mesa ""chica""";2;10,5;21'));
  assert.ok(csv.endsWith('"Total";;;21\r\n'));
});

test('la vista 3D se genera en las 4 orientaciones y no deja coordenadas inválidas', () => {
  const cfg = {
    use: 'living', main: 'sofaL', extras: ['sillon', 'biblioteca'], style: 'calido',
    room: { w: 520, l: 420, notch: { corner: 'NE', w: 160, l: 140 }, columns: [{ x: 0, y: 200, w: 40, l: 40 }] },
    openings: [{ type: 'door', wall: 'S', pos: 40, width: 80 }, { type: 'window', wall: 'N', pos: 60, width: 200 }],
  };
  const variant = generate(cfg).variants[0];
  for (let rot = 0; rot < 4; rot++) {
    const svg = renderIso({ room: cfg.room, openings: cfg.openings, variant, styleId: 'calido', rot });
    assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'));
    assert.ok(!svg.includes('NaN') && !svg.includes('Infinity'), `coordenadas inválidas en la vista ${rot}`);
    assert.ok((svg.match(/<polygon/g) || []).length > variant.placed.length * 3);
  }
});
