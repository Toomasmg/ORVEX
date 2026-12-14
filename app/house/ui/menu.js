// Menú que aparece con el clic derecho sobre el plano.
import { $, el } from '../../ui/dom.js';

export function hideContextMenu() {
  const m = $('#st-menu');
  if (m) m.hidden = true;
}

/** @param ctx `{ count, hasStair, canPaste, actions: { duplicateSelected, copySelected, ... } }` */
export function showContextMenu(x, y, { count, hasStair, canPaste, actions }) {
  const m = $('#st-menu');
  const rows = [];
  if (count) rows.push(['Duplicar', 'Ctrl+D', actions.duplicateSelected], ['Copiar', 'Ctrl+C', actions.copySelected]);
  if (canPaste) rows.push(['Pegar', 'Ctrl+V', actions.pasteClipboard]);
  if (hasStair) rows.push(['Girar escalera', 'R', actions.rotateSelected]);
  if (count) rows.push(['Eliminar', 'Supr', actions.removeSelected]);
  rows.push(null, ['Seleccionar todo', 'Ctrl+A', actions.selectAll], ['Encuadrar todo', '0', actions.fitView]);
  m.replaceChildren(...rows.map((r) => (r
    ? el('button', { type: 'button', className: 'st-menu-item', role: 'menuitem', onclick: () => { hideContextMenu(); r[2](); } },
      el('span', { text: r[0] }), el('kbd', { text: r[1] }))
    : el('hr'))));
  m.hidden = false;
  const { width, height } = m.getBoundingClientRect();
  m.style.left = `${Math.max(4, Math.min(x, innerWidth - width - 4))}px`;
  m.style.top = `${Math.max(4, Math.min(y, innerHeight - height - 4))}px`;
}

document.addEventListener('pointerdown', (e) => { if (!/** @type {Element} */ (e.target).closest?.('#st-menu')) hideContextMenu(); });
