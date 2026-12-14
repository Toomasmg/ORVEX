// Interpreta un pedido escrito en español ("dormitorio de 3,5 x 3 con cama de 2 plazas y placard")
// y lo convierte en una configuración del formulario. Son reglas locales: no usa internet ni IA.
// Si más adelante se conecta una IA, solo tiene que devolver la misma forma: { cfg, understood, notes }.
import { USES, STYLES } from './catalog.js';
import { sanitizeConfig } from './config.js';
import { notchRect, openingRect, overlap } from './engine/geometry.js';

const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const has = (t, re) => re.test(t);

/** @type {[string, RegExp][]} */
const USE_WORDS = [
  ['lavadero', /\blavadero\b/],
  ['bano', /\bbanos?\b|\btoilette?\b/],
  ['cocina', /\bcocina\b|\bkitchen\b/],
  ['comedor', /\bcomedor\b/],
  ['oficina', /\boficina\b|\bhome ?office\b|\bestudio\b|\bdespacho\b/],
  ['dormitorio', /\bdormitorio\b|\bhabitacion\b|\bcuarto\b|\bpieza\b|\bsuite\b/],
  ['living', /\bliving\b|\bsala\b|\bestar\b|\bsalon\b/],
];

const NUM = '(\\d+(?:[.,]\\d+)?)';
const num = (s) => Number(String(s).replace(',', '.'));

// "4x3", "4,2 x 3,5 m", "4 por 3", "de 4 metros por 3"
function findSize(t) {
  const m = t.match(new RegExp(`${NUM}\\s*(?:m|mts?|metros?)?\\s*(?:x|por|\\*)\\s*${NUM}`));
  if (!m) return null;
  let a = num(m[1]), b = num(m[2]);
  if (a >= 100 && b >= 100) { a /= 100; b /= 100; } // el usuario escribió en cm
  return a >= 1.5 && a <= 12 && b >= 1.5 && b <= 12 ? { w: a, l: b } : null;
}

// "20 m2", "de 18 metros cuadrados": se reparte en una proporción cómoda.
function findArea(t) {
  const m = t.match(new RegExp(`${NUM}\\s*(?:m2|m²|mts?2|metros? cuadrados?)`));
  if (!m) return null;
  const a = num(m[1]);
  if (a < 3 || a > 80) return null;
  const w = Math.round(Math.sqrt(a * 1.25) * 20) / 20;
  return { w, l: Math.round((a / w) * 20) / 20 };
}

const MAIN_RULES = {
  living: [
    ['sofaL', /\ben l\b|\besquinero|\brinconero|\bchaise|\bchaise\b/],
    ['sofa2', /(?:2|dos)\s*cuerpos/],
    ['sofa3', /(?:3|tres)\s*cuerpos/],
  ],
  dormitorio: [
    ['cama3', /\bqueen\b|\bking\b|\b160\b/],
    ['cama1', /(?:1|una|un)\s*plaza\b|\bindividual\b|\bsimple\b/],
    ['cama2', /(?:2|dos)\s*plazas?\b|\bmatrimonial\b|\bdoble\b/],
  ],
  oficina: [['escritorioG', /escritorio (?:amplio|grande)|\bamplio\b/]],
  bano: [
    ['banera', /\bbanera\b|\btina\b/],
    ['ducha90', /ducha (?:de )?90|\b90 ?x ?90\b/],
    ['ducha80', /\bducha\b/],
  ],
  cocina: [['cocina80', /(?:cocina|hornallas?).{0,12}\b80\b|\b80 ?cm\b/]],
  lavadero: [['piletaLavarG', /pileta doble|doble pileta|\bdoble\b/]],
};

const EXTRA_RULES = {
  living: [['sillon', /\bsillon(?:es)?\b|\bpoltrona/], ['biblioteca', /\bbiblioteca|\blibrero|\bestante/]],
  dormitorio: [
    ['mesaLuz', /mesas? de luz|mesitas?/],
    ['placardCorredizo', /(?:placard|ropero|guardarropa).{0,20}corred|corred.{0,20}(?:placard|ropero)/],
    ['placard', /\bplacard|\bropero|\bguardarropa/],
    ['cuna', /\bcuna\b|\bbebe\b/],
    ['comoda', /\bcomoda|\bcajonera/],
    ['escritorio', /\bescritorio\b/],
  ],
  oficina: [['biblioteca', /\bbiblioteca|\blibrero|\bestante/], ['archivero', /\barchiv/], ['sillon', /\bsillon|\bpoltrona|\blectura/]],
  comedor: [['aparador', /\baparador|\bbuffet|\bcredenza/], ['biblioteca', /\bvitrina|\bbiblioteca/]],
  cocina: [['heladera', /\bheladera|\brefrigerador|\bfreezer/], ['mesadaTrabajo', /mesada de trabajo|\bisla\b|\bmesada extra/]],
  bano: [['bidet', /\bbidet?\b/], ['lavarropas', /\blavarropas|\blavadora/]],
  lavadero: [['lavarropas', /\blavarropas|\blavadora/], ['secarropas', /\bsecarropas|\bsecadora/], ['estante', /\bestante|\bestanteria/]],
};

// Lo que se menciona con "sin ..." se descarta.
const negated = (t, re) => {
  const m = t.match(re);
  if (!m) return false;
  const before = t.slice(Math.max(0, m.index - 14), m.index);
  return /\bsin\s+(?:\w+\s+)?$|\bno\s+(?:quiero|necesito|hace falta)\s+(?:\w+\s+)?$/.test(before);
};

/** @type {[string, RegExp][]} */
const STYLE_WORDS = [
  ['nordico', /\bnordic|\bescandinav|\bclaro\b|\bluminos/],
  ['moderno', /\bmoderno|\bminimalista|\bcontemporane/],
  ['industrial', /\bindustrial|\bloft\b/],
  ['calido', /\bcalido|\brustico|\bacogedor|\bclasico/],
];

const label = (list, id) => list.find((x) => x.id === id)?.label;

export function interpretRequest(raw) {
  const text = norm(raw);
  const notes = [];
  const understood = [];
  if (text.trim().length < 3) return { cfg: null, understood, notes: ['Escribí qué ambiente querés, por ejemplo: «dormitorio de 3,5 x 3 con cama de 2 plazas y placard».'] };

  const useId = USE_WORDS.find(([, re]) => re.test(text))?.[0];
  if (!useId) return { cfg: null, understood, notes: ['No encontré qué ambiente es. Probá con living, dormitorio, oficina, comedor, cocina, baño o lavadero.'] };
  const use = USES[useId];
  understood.push(use.label);

  const d = use.defaults;
  let room = { w: d.room.w, l: d.room.l };
  const size = findSize(text) || findArea(text);
  if (size) {
    room = { w: Math.round(size.w * 100), l: Math.round(size.l * 100) };
    understood.push(`${String(size.w).replace('.', ',')} × ${String(size.l).replace('.', ',')} m`);
  } else notes.push(`No encontré las medidas: puse las típicas (${d.room.w / 100} × ${d.room.l / 100} m). Cambialas en el paso 2.`);

  if (/\bforma de l\b|\bambiente en l\b|\ben forma de l\b|\bliving en l\b|\bcomedor en l\b/.test(text)) {
    room.notch = { corner: 'NE', w: Math.round((room.w * 0.4) / 5) * 5, l: Math.round((room.l * 0.4) / 5) * 5 };
    understood.push('Forma de L');
    notes.push('Puse un recorte de la L estimado; ajustá la esquina y las medidas reales en el paso 2.');
  }

  let main = use.defMain || use.main[0].id;
  const mainHit = (MAIN_RULES[useId] || []).find(([, re]) => re.test(text));
  if (mainHit) main = mainHit[0];
  if (useId === 'comedor') {
    const p = text.match(/para\s*(\d+)|(\d+)\s*(?:personas|comensales|sillas|invitados)/);
    const n = p ? Number(p[1] || p[2]) : 0;
    if (n) main = n <= 4 ? 'mesa4' : n <= 6 ? 'mesa6' : 'mesa8';
  }
  if (useId === 'living' && !mainHit) {
    const p = text.match(/para\s*(\d+)\s*personas?/);
    if (p) main = Number(p[1]) <= 2 ? 'sofa2' : 'sofa3';
  }
  const mainLabel = label(use.main, main);
  if (mainLabel) understood.push(mainLabel);

  const extras = use.extras
    .filter((e) => e.def)
    .map((e) => e.id);
  const wanted = new Set(extras);
  for (const [id, re] of EXTRA_RULES[useId] || []) {
    if (!has(text, re) || !use.extras.some((e) => e.id === id)) continue;
    if (negated(text, re)) wanted.delete(id);
    else wanted.add(id);
  }
  // "placard corredizo" reemplaza al placard común
  if (wanted.has('placardCorredizo')) wanted.delete('placard');
  const picked = use.extras.filter((e) => wanted.has(e.id));
  understood.push(...picked.map((e) => e.label.replace(/ \(.*\)$/, '')));

  const style = STYLE_WORDS.find(([, re]) => re.test(text))?.[0] || 'nordico';
  if (STYLE_WORDS.some(([, re]) => re.test(text))) understood.push(`Estilo ${STYLES[style].label.toLowerCase()}`);

  // Puertas y ventanas típicas, acomodadas para que entren en las paredes nuevas.
  const noWindow = /\bsin ventanas?\b/.test(text);
  const openings = d.openings
    .filter((o) => !(noWindow && o.type === 'window'))
    .map((o) => {
      const len = o.wall === 'N' || o.wall === 'S' ? room.w : room.l;
      const width = Math.min(o.width, len - 40);
      return { ...o, width, pos: Math.max(0, Math.min(o.pos, len - width - 20)) };
    });
  if (room.notch) { // la esquina del recorte que no tape ninguna abertura
    const free = ['NE', 'NW', 'SE', 'SW'].find((corner) => {
      const cut = notchRect({ ...room, notch: { ...room.notch, corner } });
      return !openings.some((o) => overlap(openingRect(room, o, 10), cut));
    });
    if (free) room.notch.corner = free;
  }
  notes.push('Puse una puerta y una ventana típicas: corregí su ubicación en el paso 3.');

  const cfg = sanitizeConfig({ use: useId, main, extras: picked.map((e) => e.id), style, room, openings });
  if (!cfg) return { cfg: null, understood, notes: [...notes, 'No pude armar un ambiente válido con esos datos.'] };
  return { cfg, understood, notes };
}
