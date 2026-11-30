// Helpers de DOM compartidos por los módulos de interfaz.
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export const nf = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 });
export const clone = (x) => structuredClone(x);
export const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const isNarrow = () => matchMedia('(max-width: 63.99rem)').matches;

// Crea un elemento sin pasar por innerHTML: el texto siempre se inserta como texto.
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  const { text, ...rest } = props;
  Object.assign(node, rest);
  if (text != null) node.textContent = text;
  node.append(...children);
  return node;
}

// Anuncia un mensaje a lectores de pantalla (región aria-live del documento).
export function say(msg) {
  const live = $('#live');
  live.textContent = '';
  setTimeout(() => { live.textContent = msg; }, 30);
}

export function scrollToResults() {
  const target = $('#resultados');
  target.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' });
  target.focus({ preventScroll: true });
}
