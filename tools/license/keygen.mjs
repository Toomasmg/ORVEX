// Crea el par de claves para firmar licencias. La privada se guarda FUERA del repo (por defecto ~/.orvex/license-private.json)
// y no se comparte nunca; la pública se escribe en app/license/public-key.js para que la app pueda verificar.
// Uso: node tools/license/keygen.mjs [ruta-de-la-privada]   (no pisa una clave existente)
import { generateKeyPairSync } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = process.argv[2] ?? join(homedir(), '.orvex', 'license-private.json');
if (existsSync(out)) { console.error(`Ya existe ${out}: no la piso (las licencias ya emitidas dejarían de valer).`); process.exit(1); }
const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(privateKey.export({ format: 'jwk' })), { mode: 0o600 });
const pub = publicKey.export({ format: 'jwk' });
const target = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'app', 'license', 'public-key.js');
writeFileSync(target, `// Clave pública para verificar licencias (la privada NO está en el repo). Se regenera con tools/license/keygen.mjs.\nexport const LICENSE_PUBLIC_KEY = ${JSON.stringify({ kty: pub.kty, crv: pub.crv, x: pub.x, y: pub.y })};\n`);
console.log(`Clave privada: ${out}\nClave pública: ${target}`);
