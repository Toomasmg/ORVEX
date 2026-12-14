// Paleta de muebles: aparece en la pestaña Propiedades mientras está elegida la herramienta Mueble.
import { $, el } from '../../ui/dom.js';
import { on } from '../../state.js';
import { FURNITURE, FURNITURE_GROUPS } from '../../furniture/catalog.js';
import { fmtM } from '../../units.js';
import { hs } from './store.js';
import { draw } from './canvas.js';

function render() {
  const box = $('#h-furn');
  box.hidden = hs.tool !== 'furn';
  if (box.hidden) return;
  box.replaceChildren(
    el('h3', { text: 'Muebles y artefactos' }),
    el('p', { className: 'help', text: 'Elegí uno y hacé clic en el plano. R lo gira antes de ponerlo.' }),
    ...FURNITURE_GROUPS.flatMap((g) => [
      el('h4', { text: g }),
      el('div', { className: 'h-furnlist' }, ...Object.entries(FURNITURE).filter(([, f]) => f.group === g).map(([key, f]) => {
        const b = el('button', { type: 'button', className: 'h-furnbtn', title: `${f.label}: ${fmtM(f.w)} × ${fmtM(f.d)}`, onclick: () => { hs.furnType = key; render(); draw(); } },
          el('span', { className: 'sw', style: `background:${f.color}` }), el('span', { text: f.label }));
        b.dataset.furn = key;
        b.setAttribute('aria-pressed', String(hs.furnType === key));
        return b;
      })),
    ]),
  );
}

export function initFurnPanel() {
  on('house:tool', render);
  on('house:layer', render);
  render();
}
