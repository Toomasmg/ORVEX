// Datos del proyecto (para la carátula y el rótulo de cada hoja) y líneas de corte. Se guardan dentro de la casa.
//   house.project = { name, owner, author, license, address }
//   house.cuts    = [{ id, label, axis: 'EW' | 'NS', at }]
//                   EW: la línea de corte va de este a oeste, en y = at, y se mira hacia el norte.
//                   NS: la línea va de norte a sur, en x = at, y se mira hacia el oeste.
import { registerHouseExtension, nextId } from '../house/model.js';
import { levelBounds } from '../house/rooms.js';

export const PROJECT_KEY = 'project';
export const CUTS_KEY = 'cuts';
const MAX_CUTS = 4;
const FIELDS = { name: 60, owner: 60, author: 60, license: 20, address: 80 };

const clean = (v, max) => String(v ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, max);

registerHouseExtension({
  key: PROJECT_KEY,
  empty: () => Object.fromEntries(Object.keys(FIELDS).map((k) => [k, ''])),
  sanitize(raw) {
    return Object.fromEntries(Object.entries(FIELDS).map(([k, max]) => [k, clean(raw?.[k], max)]));
  },
});

const labelOf = (i) => String.fromCharCode(65 + i);

registerHouseExtension({
  key: CUTS_KEY,
  empty: () => [],
  sanitize(raw, { house, num }) {
    const out = [];
    for (const c of (Array.isArray(raw) ? raw : []).slice(0, MAX_CUTS)) {
      const at = num(c?.at, -6000, 6000);
      const axis = c?.axis === 'NS' ? 'NS' : c?.axis === 'EW' ? 'EW' : null;
      if (at != null && axis) out.push({ id: typeof c?.id === 'string' && /^c\d+$/.test(c.id) ? c.id : nextId(house, 'c'), label: labelOf(out.length), axis, at });
    }
    return out;
  },
});

export function setProject(house, patch) {
  for (const [k, max] of Object.entries(FIELDS)) if (k in patch) house[PROJECT_KEY][k] = clean(patch[k], max);
}

/** Agrega un corte (hasta 4). Devuelve el corte o null si ya hay el máximo. */
export function addCut(house, { axis = 'EW', at }) {
  if (house[CUTS_KEY].length >= MAX_CUTS) return null;
  const cut = { id: nextId(house, 'c'), label: labelOf(house[CUTS_KEY].length), axis: axis === 'NS' ? 'NS' : 'EW', at: Math.round(at) };
  house[CUTS_KEY].push(cut);
  return cut;
}

export function removeCut(house, id) {
  house[CUTS_KEY] = house[CUTS_KEY].filter((c) => c.id !== id);
  house[CUTS_KEY].forEach((c, i) => { c.label = labelOf(i); });
}

export function setCut(house, id, patch) {
  const c = house[CUTS_KEY].find((x) => x.id === id);
  if (!c) return false;
  if (patch.axis === 'EW' || patch.axis === 'NS') c.axis = patch.axis;
  if (Number.isFinite(patch.at)) c.at = Math.max(-6000, Math.min(6000, Math.round(patch.at)));
  return true;
}

/** Cortes a dibujar: los de la casa, o uno por defecto si no se definió ninguno: por el medio y a lo ancho del lado corto (así se ve el perfil del techo). */
export function effectiveCuts(house) {
  if (house[CUTS_KEY]?.length) return house[CUTS_KEY];
  const b = levelBounds(house.levels[0]);
  if (!b) return [];
  return [b.w >= b.h
    ? { id: 'auto', label: 'A', axis: 'NS', at: Math.round(b.x + b.w / 2) }
    : { id: 'auto', label: 'A', axis: 'EW', at: Math.round(b.y + b.h / 2) }];
}
