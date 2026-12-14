// Diálogo "Licencia y actualizaciones": versión, estado de la licencia, activar una clave y buscar una versión nueva.
import { $, el } from './dom.js';
import { license, loadLicense, activateLicense, removeLicense } from '../license/state.js';

const tauri = () => /** @type {any} */ (window).__TAURI__;

async function version() {
  try { return await tauri().app.getVersion(); } catch { return null; }
}

function licenseBlock(render) {
  const l = license();
  const key = Object.assign(document.createElement('textarea'), { rows: 3, placeholder: 'Pegá acá tu clave (empieza con ORVEX1.)', spellcheck: false });
  key.setAttribute('aria-label', 'Clave de licencia');
  const msg = el('p', { className: 'help', role: 'status' });
  const activate = el('button', { type: 'button', className: 'btn primary small', text: 'Activar', onclick: async () => {
    const r = await activateLicense(key.value);
    if (r.ok) render(); else msg.textContent = r.reason ?? 'No se pudo activar.';
  } });
  if (l.ok) {
    return el('div', {},
      el('p', { text: `Licencia ${l.info.plan} a nombre de ${l.info.name}${l.info.expires ? `, vigente hasta ${l.info.expires}` : ', sin vencimiento'}.` }),
      el('button', { type: 'button', className: 'btn ghost small', text: 'Quitar licencia de esta computadora', onclick: () => { removeLicense(); render(); } }));
  }
  return el('div', {},
    el('p', { className: 'help', text: 'Sin licencia ORVEX funciona completo, pero los PDF salen marcados como "versión de prueba".' }),
    key, el('div', { className: 'h-row' }, activate), msg);
}

function updateBlock() {
  const msg = el('p', { className: 'help', role: 'status' });
  const check = el('button', { type: 'button', className: 'btn ghost small', text: 'Buscar actualizaciones' });
  check.addEventListener('click', async () => {
    if (!tauri()?.updater) { msg.textContent = 'Las actualizaciones automáticas funcionan en la app instalada.'; return; }
    check.disabled = true; msg.textContent = 'Buscando…';
    try {
      const up = await tauri().updater.check();
      if (!up) { msg.textContent = 'Ya tenés la última versión.'; return; }
      msg.textContent = `Hay una versión nueva (${up.version}). Descargando…`;
      await up.downloadAndInstall();
      msg.textContent = 'Listo. Reiniciando…';
      await tauri().process.relaunch();
    } catch { msg.textContent = 'No se pudo buscar actualizaciones (¿hay conexión a internet?).'; } finally { check.disabled = false; }
  });
  return el('div', {}, check, msg);
}

export function initAbout() {
  const dlg = $('#about-dlg');
  const body = $('#about-body');
  const render = async () => {
    const v = await version();
    body.replaceChildren(
      el('p', { text: `ORVEX${v ? ` ${v}` : ''} · anteproyecto orientativo: los planos deben revisarse y firmarse por un profesional matriculado.` }),
      el('h3', { text: 'Licencia' }), licenseBlock(render),
      el('h3', { text: 'Actualizaciones' }), updateBlock());
    $('#about-btn').dataset.licensed = String(license().ok);
  };
  $('#about-btn').addEventListener('click', async () => { await render(); dlg.showModal(); });
  $('#about-close').addEventListener('click', () => dlg.close());
  loadLicense().then(render);
}
