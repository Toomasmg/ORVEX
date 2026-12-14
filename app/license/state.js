// Estado de la licencia en esta computadora: la clave pegada se guarda y se vuelve a verificar al abrir la app.
import { verifyLicense } from './verify.js';
import { LICENSE_PUBLIC_KEY } from './public-key.js';

const KEY = 'orvex.license.v1';
/** @type {{ ok: boolean, reason?: string, info?: any }} */
let current = { ok: false };

export const license = () => current;
export const isLicensed = () => current.ok;

const store = (v) => { try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch { /* sin almacenamiento: dura mientras la app está abierta */ } };

/** Lee y verifica la licencia guardada (si hay). */
export async function loadLicense() {
  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch { /* nada */ }
  current = saved ? await verifyLicense(saved, LICENSE_PUBLIC_KEY) : { ok: false };
  return current;
}

/** Verifica una clave pegada y, si sirve, la guarda. */
export async function activateLicense(text) {
  const r = await verifyLicense(text, LICENSE_PUBLIC_KEY);
  if (r.ok) { current = r; store(String(text).replace(/\s+/g, '')); }
  return r;
}

export function removeLicense() { current = { ok: false }; store(null); }
