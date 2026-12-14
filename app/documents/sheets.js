// Hojas de la documentación de una casa: plantas, replanteo, instalaciones, fachadas, cortes, implantación y tablas.
// `listSheets` dice qué hojas hay; `buildSheet` arma una; `buildDocument` arma las elegidas con carátula, listas para el PDF.
// Sin DOM: recibe la casa y devuelve dibujos técnicos neutros (poly/text) o tablas.
import { fmtM } from '../units.js';
import { buildHouseDrawing } from '../house/export.js';
import { analyzeLevel } from '../house/rooms.js';
import { computeQuantities } from '../house/quantities.js';
import { buildImplantacion } from '../site/export.js';
import { buildEstimate, sanitizeEstimateSettings } from '../estimate/model.js';
import { buildElevation, buildSection, SIDE_NAME } from './elevations.js';
import { effectiveCuts } from './project.js';
import { openingSchedule, typeName } from './schedule.js';
import { LAYERS } from '../installations/registry.js';

const nf = (v, d = 1) => String(Math.round(v * 10 ** d) / 10 ** d).replace('.', ',');
const money = (v) => new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 }).format(v);

/** Hojas disponibles para esta casa: [{ id, group, title }] en el orden en que van en el PDF. */
export function listSheets(house) {
  const out = [];
  house.levels.forEach((l, i) => out.push({ id: `plan:${i}`, group: 'Plantas', title: `Planta - ${l.name}` }));
  house.levels.forEach((l, i) => { if (l.walls.length) out.push({ id: `layout:${i}`, group: 'Replanteo', title: `Replanteo - ${l.name}` }); });
  for (const side of ['S', 'N', 'E', 'W']) out.push({ id: `elev:${side}`, group: 'Fachadas y cortes', title: `Fachada ${SIDE_NAME[side]}` });
  for (const c of effectiveCuts(house)) out.push({ id: `cut:${c.id}`, group: 'Fachadas y cortes', title: `Corte ${c.label}-${c.label}` });
  house.levels.forEach((l, i) => {
    if (l.electric?.points?.length) out.push({ id: `electric:${i}`, group: 'Instalaciones', title: `Instalacion electrica - ${l.name}` });
    if (l.sanitary?.points?.length) out.push({ id: `sanitary:${i}`, group: 'Instalaciones', title: `Instalacion sanitaria - ${l.name}` });
    for (const n of Object.values(LAYERS)) if (l[n.key]?.points?.length) out.push({ id: `${n.key}:${i}`, group: 'Instalaciones', title: `${n.title.replace(' (esquema)', '')} - ${l.name}` });
  });
  if (house.lot) out.push({ id: 'site', group: 'Terreno', title: 'Implantacion' });
  out.push({ id: 'schedule', group: 'Tablas', title: 'Planilla de aberturas' }, { id: 'quantities', group: 'Tablas', title: 'Computo de obra' }, { id: 'estimate', group: 'Tablas', title: 'Presupuesto' });
  return out;
}

function scheduleSheet(house) {
  const { rows, summary } = openingSchedule(house);
  return {
    kind: 'text', title: 'Planilla de aberturas',
    sections: [
      { heading: 'Resumen por medida', columns: [{ title: 'Tipo' }, { title: 'Ancho', align: 'r' }, { title: 'Alto', align: 'r' }, { title: 'Antepecho', align: 'r' }, { title: 'Cant.', align: 'r' }, { title: 'Marcas' }], rows: summary.map((g) => [typeName(g.type), fmtM(g.width), fmtM(g.h), fmtM(g.sill), g.count, g.tags.join(', ')]), note: 'Medidas del vano (el hueco libre del muro). Las marcas son las del plano de replanteo.' },
      { heading: 'Detalle', columns: [{ title: 'Nivel' }, { title: 'Marca' }, { title: 'Tipo' }, { title: 'Ancho', align: 'r' }, { title: 'Alto', align: 'r' }, { title: 'Antepecho', align: 'r' }, { title: 'Ubicacion' }], rows: rows.map((r) => [r.level, r.tag, typeName(r.type), fmtM(r.width), fmtM(r.h), fmtM(r.sill), r.where]) },
    ],
  };
}

function quantitiesSheet(house, analyses) {
  const q = computeQuantities(house, analyses);
  return {
    kind: 'text', title: 'Computo de obra',
    sections: [
      { heading: 'Muros y superficies por nivel', columns: [{ title: 'Nivel' }, { title: 'Muros (m)', align: 'r' }, { title: 'Muros netos (m2)', align: 'r' }, { title: 'Sup. util (m2)', align: 'r' }, { title: 'Sup. cubierta (m2)', align: 'r' }], rows: q.levels.map((l) => [l.name, nf(l.wallLengthM), nf(l.wallNetM2), nf(l.floorM2), nf(l.coveredM2)]) },
      { heading: 'Mamposteria', columns: [{ title: 'Tipo' }, { title: 'Largo (m)', align: 'r' }, { title: 'Neto (m2)', align: 'r' }, { title: 'Ladrillos (con 10 % de desperdicio)', align: 'r' }], rows: q.masonry.map((m) => [m.kind, nf(m.lengthM), nf(m.netM2), m.units]) },
      { heading: 'Totales', columns: [{ title: 'Concepto' }, { title: 'Cantidad', align: 'r' }], rows: [['Muros netos (m2)', nf(q.totals.wallNetM2)], ['Revoque, las dos caras (m2)', nf(q.totals.plasterM2)], ['Pisos (m2)', nf(q.totals.floorM2)], ['Losas (m2)', nf(q.totals.slabM2)], ['Cubierta inclinada (m2)', nf(q.totals.roofM2)], ['Puertas', q.totals.doors], ['Ventanas', q.totals.windows], ['Escaleras', q.totals.stairs]], note: 'Cantidades orientativas: los coeficientes son criterios de ORVEX y hay que verificarlos con el proveedor.' },
    ],
  };
}

function estimateSheet(house, analyses, settings) {
  const est = buildEstimate(house, analyses, settings);
  const c = settings.currency;
  return {
    kind: 'text', title: `Presupuesto de obra (${c})`,
    sections: [
      ...est.groups.map((g) => ({ heading: g.name, columns: [{ title: 'Concepto' }, { title: 'Cant.', align: 'r' }, { title: 'Un.' }, { title: 'Precio', align: 'r' }, { title: 'Subtotal', align: 'r' }], rows: g.rows.map((r) => [r.name, nf(r.qty, 2), r.unit, r.price ? money(r.price) : 'sin precio', r.price ? money(r.subtotal) : '-']) })),
      { heading: 'Resumen', columns: [{ title: 'Concepto' }, { title: 'Importe', align: 'r' }], rows: [['Materiales', money(est.materials)], [`Mano de obra (${nf(settings.labourPct)} %)`, money(est.labour)], [`Imprevistos (${nf(settings.contingencyPct)} %)`, money(est.contingency)], Object.assign(['TOTAL', money(est.total)], { bold: true })], note: est.pending ? `Hay ${est.pending} concepto(s) sin precio: el total no los incluye.` : 'Precios cargados por el usuario; no son cotizaciones.' },
    ],
  };
}

/** Arma una hoja por su id. `ctx.estimate` = ajustes de precios (opcional). */
export function buildSheet(house, analyses, id, ctx = {}) {
  const an = (i) => analyses?.[i] ?? analyzeLevel(house.levels[i]);
  const [kind, arg] = id.split(':');
  const title = listSheets(house).find((s) => s.id === id)?.title ?? id;
  let page;
  switch (kind) {
    case 'plan': page = buildHouseDrawing({ level: house.levels[+arg], analysis: an(+arg), mode: 'plano', house }); break;
    case 'layout': page = buildHouseDrawing({ level: house.levels[+arg], analysis: an(+arg), mode: 'replanteo', house }); break;
    case 'electric': page = buildHouseDrawing({ level: house.levels[+arg], analysis: an(+arg), mode: 'electrico', house }); break;
    case 'sanitary': page = buildHouseDrawing({ level: house.levels[+arg], analysis: an(+arg), mode: 'sanitario', house }); break;
    case 'gas': case 'pluvial': case 'heating': case 'structure': page = buildHouseDrawing({ level: house.levels[+arg], analysis: an(+arg), mode: kind, house }); break;
    case 'elev': page = buildElevation(house, house.levels.map((_, i) => an(i)), arg); break;
    case 'cut': { const cut = effectiveCuts(house).find((c) => c.id === arg); if (!cut) return null; page = buildSection(house, house.levels.map((_, i) => an(i)), cut); break; }
    case 'site': page = house.lot ? buildImplantacion(house, house.levels.map((_, i) => an(i))) : null; break;
    case 'schedule': return { id, title, ...scheduleSheet(house) };
    case 'quantities': return { id, title, ...quantitiesSheet(house, house.levels.map((_, i) => an(i))) };
    case 'estimate': return { id, title, ...estimateSheet(house, house.levels.map((_, i) => an(i)), ctx.estimate ?? sanitizeEstimateSettings(null)) };
    default: return null;
  }
  return page && { kind: 'drawing', id, title, ...page };
}

export const todayText = (d = new Date()) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;

/**
 * Documento completo: carátula + las hojas elegidas (`ids`, o todas). Devuelve { sheets, project } para `toPdfDocument`.
 */
export function buildDocument(house, analyses, { ids = null, estimate = null, date = new Date(), unlicensed = false } = {}) {
  const wanted = listSheets(house).filter((s) => !ids || ids.includes(s.id));
  const sheets = wanted.map((s) => buildSheet(house, analyses, s.id, { estimate })).filter(Boolean);
  const project = { ...house.project, date: todayText(date), unlicensed };
  return { sheets: [{ kind: 'cover', title: 'Caratula', index: sheets.map((s) => s.title) }, ...sheets], project };
}
