// Prueba de punta a punta con el .exe real: arma una variante de prueba (con el puerto de depuración abierto), la abre con un
// perfil temporal, corre tools/e2e/audit.js adentro y cierra SOLO el proceso que abrió. Uso: npm run e2e [-- --no-build]
import { spawn, execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const work = mkdtempSync(join(tmpdir(), 'orvex-e2e-'));
const PORT = 9223;

if (!process.argv.includes('--no-build')) {
  const conf = {
    app: { windows: [{ label: 'main', title: 'ORVEX (prueba)', width: 1280, height: 820, minWidth: 960, minHeight: 640, backgroundColor: '#0d0d12', useHttpsScheme: true, additionalBrowserArgs: `--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection --remote-debugging-port=${PORT}` }] },
    bundle: { active: false },
  };
  const confPath = join(work, 'conf.json');
  writeFileSync(confPath, JSON.stringify(conf));
  console.log('Compilando la variante de prueba…');
  execFileSync('npx', ['tauri', 'build', '--config', confPath, '--no-bundle'], { cwd: root, stdio: 'inherit', shell: true });
}
const exe = join(work, 'orvex-e2e.exe');
copyFileSync(join(root, 'src-tauri', 'target', 'release', 'orvex.exe'), exe);

const child = spawn(exe, [], { env: { ...process.env, WEBVIEW2_USER_DATA_FOLDER: join(work, 'profile') }, stdio: 'ignore' });
let code = 1;
try {
  let wsUrl = null;
  for (let i = 0; i < 40 && !wsUrl; i++) {
    await new Promise((r) => setTimeout(r, 500));
    try { wsUrl = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === 'page' && /^https?:/.test(t.url))?.webSocketDebuggerUrl; } catch { /* todavía no abrió */ }
  }
  if (!wsUrl) throw new Error('La app no abrió el puerto de depuración.');
  await new Promise((r) => setTimeout(r, 2500)); // que termine de cargar la página
  // Licencia de prueba firmada con la clave privada local (si existe): la auditoría comprueba que la app la acepta.
  let license = '';
  try { license = execFileSync('node', [join(root, 'tools', 'license', 'issue.mjs'), '--name', 'Prueba e2e', '--days', '2'], { encoding: 'utf8' }).trim(); } catch { /* sin clave privada: se omite esa parte */ }
  const expression = `window.__E2E_LICENSE = ${JSON.stringify(license)};\n` + readFileSync(join(root, 'tools', 'e2e', 'audit.js'), 'utf8');
  const report = await new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
    ws.onmessage = (m) => {
      const msg = JSON.parse(m.data);
      if (msg.id !== 1) return;
      ws.close();
      const r = msg.result;
      if (r?.exceptionDetails) reject(new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text));
      else resolve(String(r?.result?.value ?? ''));
    };
    ws.onerror = () => reject(new Error('No se pudo conectar con la app.'));
    setTimeout(() => reject(new Error('La auditoría tardó demasiado.')), 120000);
  });
  console.log(report);
  const failed = report.split('\n').filter((l) => l.startsWith('FALLA')).length;
  console.log(failed ? `\n${failed} verificación(es) fallaron.` : '\nTodas las verificaciones pasaron.');
  code = failed ? 1 : 0;
} catch (err) {
  console.error(err.message);
} finally {
  child.kill();
  await new Promise((r) => setTimeout(r, 800));
  rmSync(work, { recursive: true, force: true });
}
process.exit(code);
