// Barra de herramientas (a la izquierda) y panel de capas. Las herramientas del plano están acá; las de cada
// instalación salen del registro (installations/registry.js), así sumar una capa no obliga a tocar este archivo.
import { $, $$, el } from '../../ui/dom.js';
import { on, emit } from '../../state.js';
import { INSTALLATIONS } from '../../installations/registry.js';
import { hs, setTool, setLayer, toggleVisible, toggleLocked } from './store.js';

const svgIcon = (body) => `<svg viewBox="0 0 40 40" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

const COMMON = [
  { tool: 'select', label: 'Elegir', key: 'V', icon: svgIcon('<path d="M11 6v26l7-7 5 10 4-2-5-10h10z"/>') },
  { tool: 'hand', label: 'Mano', key: 'H', icon: svgIcon('<path d="M15 22V11a2 2 0 0 1 4 0v8M19 18V8a2 2 0 0 1 4 0v10M23 18V10a2 2 0 0 1 4 0v12c0 7-4 11-9 11-4 0-6-2-9-7l-2-4a2 2 0 0 1 3-2l3 3"/>') },
];

const PLAN_TOOLS = [
  { tool: 'wall', group: 'Dibujar', label: 'Muro', key: 'M', icon: svgIcon('<rect x="4" y="15" width="32" height="10" fill="currentColor" fill-opacity=".25"/><path d="M10 15v10M18 15v10M26 15v10"/>') },
  { tool: 'fwall', label: 'Diagonal', key: 'D', icon: svgIcon('<path d="M7 31 31 9" stroke-width="7" stroke-opacity=".35"/><path d="M5 28 28 7M12 35 35 13"/>') },
  { tool: 'arc', label: 'Curvo', key: 'U', icon: svgIcon('<path d="M6 31a22 22 0 0 1 28-2" stroke-width="7" stroke-opacity=".35"/><path d="M6 27a24 24 0 0 1 28-2M8 35a22 22 0 0 1 27-2"/>') },
  { tool: 'door', group: 'Aberturas', label: 'Puerta', key: 'P', icon: svgIcon('<path d="M8 33h24M8 33V9"/><path d="M8 9a24 24 0 0 1 24 24" stroke-dasharray="3 3"/>') },
  { tool: 'window', label: 'Ventana', key: 'W', icon: svgIcon('<rect x="5" y="15" width="30" height="10"/><path d="M5 20h30"/>') },
  { tool: 'label', group: 'Anotar', label: 'Nombre', key: 'N', icon: svgIcon('<path d="M8 30 15 10l7 20M10.5 24h9"/><path d="M26 18h8M26 25h8"/>') },
  { tool: 'dim', label: 'Cota', key: 'C', icon: svgIcon('<path d="M6 24h28M6 18v12M34 18v12"/><path d="M16 14h8"/>') },
  { tool: 'furn', group: 'Amoblar', label: 'Mueble', key: 'F', icon: svgIcon('<rect x="6" y="16" width="28" height="14" rx="2"/><path d="M10 16v-5h20v5M9 30v3M31 30v3"/>') },
  { tool: 'stair', label: 'Escalera', key: 'E', icon: svgIcon('<rect x="6" y="6" width="28" height="28"/><path d="M6 13h28M6 20h28M6 27h28"/>') },
];

/** @returns {{tool: string, label: string, key: string, icon: string, group?: string}[]} */
function toolsOf(layer) {
  if (layer === 'arq') return [...COMMON, ...PLAN_TOOLS];
  const api = INSTALLATIONS[layer];
  const keyOf = Object.fromEntries(Object.entries(api.toolKeys).map(([k, t]) => [t, k.toUpperCase()]));
  return [...COMMON, ...Object.entries(api.types).map(([type, def]) => ({
    tool: type, label: def.short ?? def.label,
    key: keyOf[type] ?? '', icon: api.icon(type),
  })), ...(api.extraTools ?? [])];
}

function drawTools() {
  let last = null;
  $('#h-tools').replaceChildren(...toolsOf(hs.layer).flatMap((t) => {
    const b = el('button', { type: 'button', className: 'st-tool', title: `${t.label}${t.key ? ` (${t.key})` : ''}` });
    b.dataset.tool = t.tool;
    b.setAttribute('aria-pressed', String(hs.tool === t.tool));
    b.innerHTML = `${t.icon}<span>${t.label}</span>`;
    const title = t.group && t.group !== last ? [el('div', { className: 'st-tool-group', text: t.group })] : [];
    if (t.group) last = t.group;
    return [...title, b];
  }));
}

/** @type {{key: string, label: string, fixed?: boolean}[]} */
const LAYER_ROWS = [{ key: 'arq', label: 'Plano (muros, aberturas, escaleras)', fixed: true }, ...Object.values(INSTALLATIONS).map((l) => ({ key: l.key, label: l.label }))];
const EYE = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';

function drawLayers() {
  $('#h-layers').replaceChildren(...LAYER_ROWS.map((row) => {
    const visible = row.fixed || hs.visible[row.key];
    const active = hs.layer === row.key;
    const name = el('button', { type: 'button', className: 'st-layer-name', text: row.label, onclick: () => setLayer(row.key) });
    name.setAttribute('aria-pressed', String(active));
    const eye = el('button', { type: 'button', className: 'st-icon-btn', title: visible ? 'Ocultar capa' : 'Mostrar capa', disabled: !!row.fixed, onclick: () => toggleVisible(row.key) });
    eye.innerHTML = EYE;
    eye.setAttribute('aria-pressed', String(visible));
    eye.setAttribute('aria-label', `Mostrar ${row.label}`);
    const lock = el('button', { type: 'button', className: 'st-icon-btn', title: hs.locked[row.key] ? 'Desbloquear capa' : 'Bloquear capa', onclick: () => toggleLocked(row.key) });
    lock.innerHTML = LOCK;
    lock.setAttribute('aria-pressed', String(hs.locked[row.key]));
    lock.setAttribute('aria-label', `Bloquear ${row.label}`);
    const li = el('li', { className: `st-layer${active ? ' is-active' : ''}` }, name, eye, lock);
    return li;
  }));
  $$('#h-tabs [data-install]').forEach((b) => { b.hidden = false; });
}

function showTab(name) {
  $$('#h-tabs [data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === name)));
  $$('.st-panel').forEach((p) => { p.hidden = p.dataset.panel !== name; });
  emit('house:tab', name);
}

export function initToolbar() {
  $('#h-tools').addEventListener('click', (e) => { const b = e.target.closest('[data-tool]'); if (b) setTool(b.dataset.tool); });
  $('#h-tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) showTab(b.dataset.tab); });
  showTab('props');
  const refresh = () => { drawTools(); drawLayers(); };
  on('house:layer', refresh);
  on('house:tool', () => $$('#h-tools [data-tool]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tool === hs.tool))));
  refresh();
}

export { showTab };
