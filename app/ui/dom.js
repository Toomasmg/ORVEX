// Helpers de DOM compartidos por los módulos de interfaz.
/** @param {string} sel  @param {ParentNode} [root]  @returns {any} el elemento (la interfaz lo usa como input, botón, etc. según el id) */
export const $ = (sel, root = document) => root.querySelector(sel);
/** @param {string} sel  @param {ParentNode} [root]  @returns {any[]} */
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export const nf = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 });
export const clone = (x) => structuredClone(x);
export const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const isNarrow = () => matchMedia('(max-width: 63.99rem)').matches;

// Crea un elemento sin pasar por innerHTML: el texto siempre se inserta como texto.
/** @param {string} tag  @param {Record<string, any>} [props]  @param {...(Node|string)} children  @returns {any} */
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  const { text, ...rest } = props;
  Object.assign(node, rest);
  if (text != null) node.textContent = text;
  node.append(...children);
  return node;
}

// Opción de radio/casilla con aspecto de tarjeta. El texto se inserta como texto.
export function choice(type, name, value, title, sub, checked) {
  const label = document.createElement('label');
  label.className = 'card';
  label.innerHTML = `<input type="${type}" name="${name}" value="${value}"${checked ? ' checked' : ''}><b></b>${sub ? '<small></small>' : ''}`;
  $('b', label).textContent = title;
  if (sub) $('small', label).textContent = sub;
  return label;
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
