// Casas guardadas en esta computadora ("Mis casas"): lista con nombre y fecha, hasta 30. Cada una se guarda como el mismo
// texto del archivo .orvexcasa (con su plano de fondo si lo tiene), así abrirla pasa por la misma validación que abrir un archivo.
import { houseFromFileText, houseToFileText } from '../house/model.js';

const KEY = 'orvex.houses.v1';
export const MAX_HOUSES = 30;
const MAX_CHARS = 3_000_000; // por casa: un plano de fondo grande no debe llenar el almacenamiento

const store = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };

function readAll() {
  try {
    const list = JSON.parse(store()?.getItem(KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((e) => e && typeof e.id === 'string' && typeof e.text === 'string') : [];
  } catch { return []; }
}

const writeAll = (list) => { try { store().setItem(KEY, JSON.stringify(list)); return true; } catch { return false; } };

/** @returns {{ id: string, name: string, updated: string, bytes: number }[]} más reciente primero */
export const listHouses = () => readAll().map(({ id, name, updated, text }) => ({ id, name, updated, bytes: text.length })).sort((a, b) => b.updated.localeCompare(a.updated));

/** Guarda (o reemplaza, si pasás `id`) una casa. Devuelve `{ ok, id?, reason? }`. */
export function saveHouseAs(house, name, assets = null, { id = null, now = new Date() } = {}) {
  const text = houseToFileText(house, assets);
  if (text.length > MAX_CHARS) return { ok: false, reason: 'La casa es demasiado pesada para guardarla acá (¿un plano de fondo muy grande?). Usá Guardar para hacer un archivo.' };
  const list = readAll();
  const entry = { id: id && list.some((e) => e.id === id) ? id : `h${now.getTime().toString(36)}${Math.random().toString(36).slice(2, 5)}`, name: String(name).trim().slice(0, 60) || 'Casa sin nombre', updated: now.toISOString(), text };
  const next = [entry, ...list.filter((e) => e.id !== entry.id)].slice(0, MAX_HOUSES);
  return writeAll(next) ? { ok: true, id: entry.id } : { ok: false, reason: 'No hay lugar para guardar más en esta computadora. Borrá alguna casa guardada o usá Guardar.' };
}

/** Texto del archivo de una casa guardada (o null). */
export const houseText = (id) => readAll().find((e) => e.id === id)?.text ?? null;

/** Casa ya validada (o null si falta o está dañada). */
export const loadSavedHouse = (id) => { const t = houseText(id); return t ? houseFromFileText(t) : null; };

export const deleteSavedHouse = (id) => writeAll(readAll().filter((e) => e.id !== id));
