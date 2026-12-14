// Emite una licencia firmada. Uso: node tools/license/issue.mjs --name "Nombre Apellido" [--plan personal|profesional|estudio] [--days 365] [--key ruta-privada]
// Sin --days la licencia no vence. Imprime la clave para mandársela a la persona.
import { createPrivateKey, randomBytes, sign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const arg = (n, d = null) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const name = arg('name');
const plan = arg('plan', 'personal');
if (!name || !['personal', 'profesional', 'estudio'].includes(plan)) { console.error('Uso: --name "Nombre" [--plan personal|profesional|estudio] [--days N]'); process.exit(1); }
const days = arg('days');
const exp = days ? new Date(Date.now() + Number(days) * 86400000).toISOString().slice(0, 10) : null;
const priv = createPrivateKey({ key: JSON.parse(readFileSync(arg('key', join(homedir(), '.orvex', 'license-private.json')), 'utf8')), format: 'jwk' });
const body = Buffer.from(JSON.stringify({ v: 1, name, plan, id: randomBytes(5).toString('hex'), exp })).toString('base64url');
const sig = sign('sha256', Buffer.from(`ORVEX1.${body}`), { key: priv, dsaEncoding: 'ieee-p1363' }).toString('base64url');
console.log(`ORVEX1.${body}.${sig}`);
