// Licencia offline: una clave "ORVEX1.<datos>.<firma>" que firmó el vendedor con su clave privada (ECDSA P-256).
// La app solo trae la clave pública: puede comprobar que la licencia es auténtica pero no fabricar otras.
// Sin DOM: usa WebCrypto, que existe en el navegador y en Node.

const b64u = {
  decode: (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)),
  encode: (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
};
export const base64url = b64u;

const PLANS = ['personal', 'profesional', 'estudio'];
const MAX_KEY = 2000;

/**
 * Comprueba una clave de licencia.
 * @param {string} text  la clave tal como la pegó la persona
 * @param {JsonWebKey} publicJwk  clave pública del vendedor
 * @param {Date} [now]
 * @returns {Promise<{ ok: boolean, reason?: string, info?: { name: string, plan: string, id: string, expires: string | null } }>}
 */
export async function verifyLicense(text, publicJwk, now = new Date()) {
  const key = String(text ?? '').replace(/\s+/g, '');
  if (!key || key.length > MAX_KEY) return { ok: false, reason: 'No es una clave de licencia.' };
  const [tag, body, sig, extra] = key.split('.');
  if (tag !== 'ORVEX1' || !body || !sig || extra !== undefined) return { ok: false, reason: 'No es una clave de licencia de ORVEX.' };
  try {
    const pub = await crypto.subtle.importKey('jwk', publicJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    const valid = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, b64u.decode(sig), new TextEncoder().encode(`${tag}.${body}`));
    if (!valid) return { ok: false, reason: 'La clave no es auténtica (puede estar mal copiada).' };
    const data = JSON.parse(new TextDecoder().decode(b64u.decode(body)));
    if (data?.v !== 1 || typeof data.name !== 'string' || !PLANS.includes(data.plan) || typeof data.id !== 'string') return { ok: false, reason: 'La clave tiene un formato desconocido.' };
    const expires = data.exp == null ? null : String(data.exp);
    if (expires != null) {
      const t = Date.parse(`${expires}T23:59:59Z`);
      if (!Number.isFinite(t)) return { ok: false, reason: 'La clave tiene una fecha inválida.' };
      if (t < now.getTime()) return { ok: false, reason: `La licencia venció el ${expires}.` };
    }
    return { ok: true, info: { name: data.name.slice(0, 80), plan: data.plan, id: data.id.slice(0, 40), expires } };
  } catch {
    return { ok: false, reason: 'La clave está dañada o mal copiada.' };
  }
}
