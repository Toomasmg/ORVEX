// Secciones del proyecto: un solo menú que reparte el trabajo entre el diseño de un ambiente y los planos de la casa.
// «Ambiente» abre el diseñador de una habitación; las demás secciones son vistas del editor de la casa
// (capa, panel y vista 3D que corresponden), así que no hay que andar cambiando de modo a mano.
import { interpretRequest } from '../intent.js';
import { on, emit } from '../state.js';
import { $, $$, say } from './dom.js';
import { applyConfig, submitForm } from './form.js';
import { hs, setLayer } from '../house/ui/store.js';
import { showTab } from '../house/ui/toolbar.js';
import { INSTALLATIONS } from '../installations/registry.js';

/** Secciones: a qué capa, panel lateral y vista del editor de la casa llevan. */
export const SECTIONS = {
  plano: { house: true, layer: 'arq', tab: 'props', tabs: ['props', 'layers', 'rooms'] },
  ambiente: { house: false },
  instalaciones: { house: true, installs: true, tab: 'install', tabs: ['install', 'layers', 'props'] },
  estructura: { house: true, layer: 'structure', tab: 'install', tabs: ['install', 'layers', 'props'] },
  terreno: { house: true, layer: 'arq', tab: 'site', tabs: ['site'] },
  vista3d: { house: true, layer: 'arq', tab: 'props', view3d: true, tabs: ['props', 'rooms'] },
  documentos: { house: true, layer: 'arq', tab: 'docs', tabs: ['docs'] },
  presupuesto: { house: true, layer: 'arq', tab: 'budget', tabs: ['budget'] },
};

const isInstall = (layer) => layer !== 'arq' && layer !== 'structure' && layer in INSTALLATIONS;
let inRoom = true; // arranca en el diseño de un ambiente, como siempre
let tab = 'props';
let lastInstall = 'electric';

/** Sección que corresponde al estado actual del editor. */
export function currentSection() {
  if (inRoom) return 'ambiente';
  if (hs.is3d) return 'vista3d';
  if (hs.layer === 'structure') return 'estructura';
  if (isInstall(hs.layer)) return 'instalaciones';
  if (tab === 'site') return 'terreno';
  if (tab === 'docs') return 'documentos';
  if (tab === 'budget') return 'presupuesto';
  return 'plano';
}

export function showMode(mode) {
  inRoom = mode !== 'house';
  $('main.layout').hidden = !inRoom;
  $('#house').hidden = inRoom;
  if (!inRoom) emit('house:show');
  paint();
}

function setView3d(want) {
  if (hs.is3d !== want) $('#h-3d').click();
}

export function showSection(name) {
  const s = SECTIONS[name];
  if (!s) return;
  if (!s.house) { showMode('room'); return; }
  showMode('house');
  const layer = s.installs ? (isInstall(hs.layer) ? hs.layer : lastInstall) : s.layer;
  if (hs.layer !== layer) setLayer(layer);
  setView3d(!!s.view3d);
  if (s.tab) showTab(s.tab);
  paint();
}

function paint() {
  const now = currentSection();
  $$('#sections [data-sec]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.sec === now)));
  if (isInstall(hs.layer)) lastInstall = hs.layer;
  // el panel lateral solo muestra las pestañas que sirven en esta sección (más la que esté abierta)
  const allowed = SECTIONS[now].tabs ?? [];
  $$('#h-tabs [data-tab]').forEach((b) => { b.hidden = !!allowed.length && !allowed.includes(b.dataset.tab) && b.dataset.tab !== tab; });
  const sub = $('#sec-sub');
  sub.hidden = now !== 'instalaciones';
  $$('#sec-sub button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.layer === hs.layer)));
}

// «Amoblar» un ambiente de la casa: se pasa a la sección Ambiente con sus medidas.
function furnish({ w, l, name }) {
  const meters = (cm) => (Math.round(cm / 5) * 5) / 100;
  const hint = /dormitorio|habitaci|cuarto|oficina|comedor|cocina|ba[ñn]o|lavadero|living/i.test(name || '') ? name : 'living';
  const { cfg } = interpretRequest(`${hint} de ${meters(w)} x ${meters(l)}`);
  if (!cfg) return;
  showMode('room');
  applyConfig(cfg);
  submitForm();
  say(`Ambiente de ${meters(w)} × ${meters(l)} m cargado. Revisá la ubicación de puertas y ventanas en el paso 3.`);
}

export function initModes() {
  const sub = $('#sec-sub');
  const layers = Object.values(INSTALLATIONS).filter((l) => isInstall(l.key));
  sub.replaceChildren(...layers.map((l) => Object.assign(document.createElement('button'), { type: 'button', textContent: l.label, onclick: () => { setLayer(l.key); showTab('install'); paint(); } })));
  $$('#sec-sub button').forEach((b, i) => { b.dataset.layer = layers[i].key; });
  $('#sections').addEventListener('click', (e) => { const b = e.target.closest('[data-sec]'); if (b) showSection(b.dataset.sec); });
  on('furnish:room', furnish);
  on('house:tab', (name) => { tab = name; paint(); });
  on('house:layer', paint);
  $('#h-3d').addEventListener('click', () => setTimeout(paint, 0));
  paint();
}
