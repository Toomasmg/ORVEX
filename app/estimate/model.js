// Presupuesto de obra: arma las líneas (materiales y cantidades) a partir del plano y las valoriza con los precios que carga la persona.
// No hay catálogo comercial incluido: sin precio, la línea queda "pendiente". Funciones puras.
import { metersComma } from '../units.js';
import { computeQuantities } from '../house/quantities.js';
import { computeFinishes } from '../finishes/compute.js';
import { computeElectric } from '../installations/electric/compute.js';
import { computeStructure } from '../structure/compute.js';
import { earthworks } from '../site/check.js';
import { NETWORKS } from '../installations/registry.js';
import { computeSanitary } from '../installations/sanitary/compute.js';
import { POINT_TYPES as ELEC } from '../installations/electric/model.js';
import { POINT_TYPES as SAN } from '../installations/sanitary/model.js';
import { roofGeometry } from '../roof/geometry.js';
const r1 = (v) => Math.round(v * 10) / 10;

const MAX_PRICE = 1_000_000_000;
const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const slug = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const cm = metersComma;
const round2 = (v) => Math.round(v * 100) / 100;

/** Precios guardados { currency, labourPct, contingencyPct, prices: { idLinea: número } } dejados en forma segura. */
export function sanitizeEstimateSettings(raw) {
  const prices = {};
  const source = raw?.prices && typeof raw.prices === 'object' ? raw.prices : {};
  for (const [id, v] of Object.entries(source)) {
    const n = Number(v);
    if (/^[a-z0-9:._-]{1,80}$/.test(id) && Number.isFinite(n) && n > 0 && n <= MAX_PRICE) prices[id] = round2(n);
  }
  const pct = (v) => { const n = Number(v); return Number.isFinite(n) && n >= 0 && n <= 300 ? round2(n) : 0; };
  const currency = typeof raw?.currency === 'string' ? raw.currency.trim().slice(0, 6) : '';
  return { currency: currency || '$', labourPct: pct(raw?.labourPct), contingencyPct: pct(raw?.contingencyPct), prices };
}

/** Líneas del presupuesto por rubro: [{ name, rows: [{ id, name, qty, unit }] }] (sin precios). */
export function estimateLines(house, analyses) {
  const q = computeQuantities(house, analyses);
  const fin = computeFinishes(house, analyses);
  const elec = computeElectric(house), san = computeSanitary(house);
  const roof = roofGeometry(house);
  const groups = [];
  const add = (name, rows) => { const list = rows.filter((r) => r.qty > 0); if (list.length) groups.push({ name, rows: list }); };
  add('Mampostería y revoques', [
    ...q.masonry.map((m) => ({ id: `brick:${slug(m.kind)}`, name: `Ladrillo ${m.kind}`, qty: m.units, unit: 'u' })),
    { id: 'plaster', name: 'Revoque grueso y fino (ambas caras)', qty: q.totals.plasterM2, unit: 'm²' },
  ]);
  add('Aberturas', q.openings.map((o) => ({ id: `open:${o.type}:${o.width}x${o.h}`, name: `${o.type === 'door' ? 'Puerta' : 'Ventana'} ${cm(o.width)} × ${cm(o.h)} m`, qty: o.count, unit: 'u' })));
  add('Pisos y revestimientos', [
    ...fin.floors.map((f) => ({ id: `floor:${f.key}`, name: `Piso ${lower(f.label)}`, qty: f.m2, unit: 'm²' })),
    ...fin.walls.map((w) => ({ id: `wall:${w.key}`, name: `Paredes: ${lower(w.label)}`, qty: w.m2, unit: 'm²' })),
  ]);
  add('Techo y escaleras', [
    { id: 'roof', name: 'Cubierta de techo', qty: roof ? Math.round(roof.slopeM2 * 10) / 10 : 0, unit: 'm²' },
    { id: 'stairs', name: 'Escaleras', qty: q.totals.stairs, unit: 'u' },
  ]);
  add('Instalación eléctrica', [
    ...Object.entries(elec.counts).map(([t, n]) => ({ id: `elec:${t}`, name: ELEC[t].label, qty: n, unit: 'u' })),
    { id: 'elec:conduit', name: 'Caño o conducto', qty: elec.conduitM, unit: 'm' },
    ...elec.cable.map((c) => ({ id: `elec:cable:${String(c.section).replace('.', '_')}`, name: `Cable de ${String(c.section).replace('.', ',')} mm²`, qty: c.m, unit: 'm' })),
  ]);
  add('Instalación sanitaria', [
    ...Object.entries(san.counts).map(([t, n]) => ({ id: `san:${t}`, name: SAN[t].label, qty: n, unit: 'u' })),
    ...san.pipes.map((p) => ({ id: `san:pipe:${p.net}:${p.diameter}`, name: `${p.label} · caño de ${p.diameter} mm`, qty: p.m, unit: 'm' })),
    { id: 'san:elbows', name: 'Codos (aprox.)', qty: san.elbows, unit: 'u' },
    { id: 'san:tees', name: 'Uniones T (aprox.)', qty: san.tees, unit: 'u' },
  ]);
  const st = computeStructure(house);
  if (st.concreteM3) {
    add('Estructura de hormigón', [
      { id: 'struct:concrete', name: 'Hormigón H-21 (columnas, vigas, losas y fundaciones)', qty: r1(st.concreteM3), unit: 'm³' },
      { id: 'struct:steel', name: 'Acero para armaduras', qty: Math.round(st.steelKg), unit: 'kg' },
      { id: 'struct:cement', name: 'Cemento para el hormigón (bolsas de 50 kg)', qty: st.cementBags, unit: 'u' },
      { id: 'struct:sand', name: 'Arena para el hormigón', qty: r1(st.sandM3), unit: 'm³' },
      { id: 'struct:gravel', name: 'Piedra partida para el hormigón', qty: r1(st.gravelM3), unit: 'm³' },
    ]);
  }
  const ew = earthworks(house);
  if (ew) add('Movimiento de suelo', [{ id: 'earth:cut', name: 'Excavación (terreno en pendiente)', qty: Math.round(ew.cutM3 * 10) / 10, unit: 'm³' }, { id: 'earth:fill', name: 'Relleno', qty: Math.round(ew.fillM3 * 10) / 10, unit: 'm³' }]);
  for (const net of Object.values(NETWORKS)) {
    const c = net.compute(house);
    add(`Instalación de ${net.label.toLowerCase()}`, [
      ...Object.entries(c.counts).map(([t, n]) => ({ id: `${net.key}:${t}`, name: net.types[t].label, qty: n, unit: 'u' })),
      ...c.pipes.map((p) => ({ id: `${net.key}:pipe:${p.net}:${p.diameter}`, name: `${p.label} · caño de ${p.diameter} mm`, qty: p.m, unit: 'm' })),
      { id: `${net.key}:elbows`, name: 'Codos (aprox.)', qty: c.elbows, unit: 'u' },
    ]);
  }
  return groups;
}

/** Valoriza las líneas. `pending` = líneas sin precio (el total no las incluye). */
export function buildEstimate(house, analyses, settings = sanitizeEstimateSettings(null)) {
  let materials = 0, pending = 0;
  const groups = estimateLines(house, analyses).map((g) => {
    const rows = g.rows.map((r) => {
      const price = settings.prices[r.id] ?? 0;
      if (!price) pending++;
      const subtotal = round2(r.qty * price);
      materials += subtotal;
      return { ...r, price, subtotal };
    });
    return { name: g.name, rows, subtotal: round2(rows.reduce((s, r) => s + r.subtotal, 0)) };
  });
  const labour = round2(materials * (settings.labourPct / 100));
  const contingency = round2((materials + labour) * (settings.contingencyPct / 100));
  return { groups, materials: round2(materials), labour, contingency, total: round2(materials + labour + contingency), pending };
}

const cell = (v) => `"${String(v).replace(/"/g, '""')}"`;
const num = (n) => String(n).replace('.', ',');

// CSV para Excel en español: separador «;», coma decimal y BOM para respetar las tildes.
export function estimateToCsv(est, settings) {
  const c = settings.currency;
  const lines = [['Rubro', 'Concepto', 'Cantidad', 'Unidad', `Precio unitario (${c})`, `Subtotal (${c})`].map(cell).join(';')];
  for (const g of est.groups) for (const r of g.rows) lines.push([cell(g.name), cell(r.name), num(r.qty), cell(r.unit), num(r.price), num(r.subtotal)].join(';'));
  lines.push([cell('Materiales'), '', '', '', '', num(est.materials)].join(';'));
  lines.push([cell(`Mano de obra (${num(settings.labourPct)} %)`), '', '', '', '', num(est.labour)].join(';'));
  lines.push([cell(`Imprevistos (${num(settings.contingencyPct)} %)`), '', '', '', '', num(est.contingency)].join(';'));
  lines.push([cell('Total'), '', '', '', '', num(est.total)].join(';'));
  return `﻿${lines.join('\r\n')}\r\n`;
}
