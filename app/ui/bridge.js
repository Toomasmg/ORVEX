// Ida y vuelta entre el diseñador de ambientes y la casa (la lógica vive en bridge/room-house.js).
//  - «Amoblar» en la lista de ambientes de la casa abre el diseñador con las medidas, puertas y ventanas de ese ambiente.
//  - «Llevar a la casa» pone la propuesta elegida en ese ambiente; si el diseño empezó en el diseñador, dibuja el ambiente nuevo.
import { roomToConfig, variantPieces, furnishRoom, roomIntoHouse } from '../bridge/room-house.js';
import { sanitizeConfig } from '../config.js';
import { state, cur, on } from '../state.js';
import { $, say } from './dom.js';
import { applyConfig, submitForm } from './form.js';
import { hs, level, edit, setLevel } from '../house/ui/store.js';
import { fitView } from '../house/ui/canvas.js';

/** @type {{ levelId: string, x: number, y: number, w: number, l: number, name: string } | null} */
let target = null;
let goTo = (_section) => {};

const meters = (cm) => String(Math.round(cm) / 100).replace('.', ',');

function paintBanner() {
  const box = $('#bridge-note');
  if (!box) return;
  box.hidden = !target;
  if (target) $('#bridge-text').textContent = `Estás amoblando «${target.name}» de la casa (${meters(target.w)} × ${meters(target.l)} m).`;
  $('#to-house').textContent = target ? `Llevar a «${target.name}»` : 'Llevar a la casa';
}

function furnish(room) {
  const r = roomToConfig(level(), room);
  if ('error' in r) { say(r.error); return; }
  const cfg = sanitizeConfig(r.cfg);
  if (!cfg) { say('No se pudo leer ese ambiente.'); return; }
  target = r.target;
  goTo('ambiente');
  applyConfig(cfg);
  submitForm();
  paintBanner();
  say(`Diseñando «${target.name}»: elegí una propuesta y tocá «Llevar a la casa».`);
}

function toHouse() {
  const v = cur();
  if (!v || !state.cfg) { say('Primero generá las propuestas.'); return; }
  const pieces = variantPieces(v, state.cfg.style);
  const same = target && state.cfg.room.w === target.w && state.cfg.room.l === target.l && !state.cfg.room.notch
    && hs.house.levels.some((l) => l.id === target.levelId);
  if (target && !same) { say('Cambiaste las medidas del ambiente: lo dibujo como un ambiente nuevo en el plano.'); target = null; }
  let where = null;
  if (target) {
    const t = target;
    edit((h) => { furnishRoom(h, h.levels.find((l) => l.id === t.levelId), t, pieces); });
    where = t;
  } else {
    edit((h, lvl) => { const res = roomIntoHouse(h, lvl, state.cfg, pieces); target = res.target; where = res.target; });
  }
  const index = hs.house.levels.findIndex((l) => l.id === where.levelId);
  goTo('plano');
  if (index >= 0 && index !== hs.level) setLevel(index);
  setTimeout(() => fitView({ x: where.x, y: where.y, w: where.w, h: where.l }), 60); // después de que el plano se acomode
  paintBanner();
  say(`${pieces.length} muebles en «${where.name}». Con Ctrl+Z lo deshacés.`);
}

/** @param {{ showSection: (name: string) => void }} deps */
export function initBridge({ showSection }) {
  goTo = showSection;
  on('furnish:room', furnish);
  $('#to-house').addEventListener('click', toHouse);
  $('#bridge-forget').addEventListener('click', () => { target = null; paintBanner(); });
  paintBanner();
}
