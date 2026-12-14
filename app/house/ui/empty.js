// Estado vacío del plano: mientras la planta no tiene nada dibujado, ofrece tres maneras de empezar.
import { $ } from '../../ui/dom.js';
import { on } from '../../state.js';
import { hs, level, setTool } from './store.js';

const isEmpty = (l) => !l.walls.length && !(l.freewalls ?? []).length && !l.stairs.length && !(l.furniture ?? []).length && !l.labels.length;

export function initEmptyState() {
  const box = $('#h-empty');
  const update = () => { box.hidden = !(hs.layer === 'arq' && hs.tool === 'select' && !hs.is3d && isEmpty(level())); };
  $('#h-empty-wizard').addEventListener('click', () => $('#h-wizard').click());
  $('#h-empty-wall').addEventListener('click', () => { setTool('wall'); update(); $('#h-svg').focus(); });
  $('#h-empty-open').addEventListener('click', () => $('#h-mine').click());
  for (const ev of ['house:changed', 'house:layer', 'house:level', 'house:show', 'house:tool']) on(ev, update);
  $('#h-3d').addEventListener('click', () => setTimeout(update, 0));
  update();
}
