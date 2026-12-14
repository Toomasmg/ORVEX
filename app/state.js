// Estado de la sesión (único lugar donde vive) y un bus de eventos mínimo para
// que los módulos de UI se comuniquen sin importarse entre sí en círculo.

export const state = {
  cfg: null, // configuración con la que se generó lo que se ve
  variants: [], // propuestas; cada una trae placed, orig, metrics, warnings, conflicts, hist, fut
  current: 0,
  edit: { on: false, sel: null },
  view: { mode: 'plan', rot: 0 }, // 'plan' (2D, editable) o '3d' (isométrica, solo para mirar)
};

export const cur = () => state.variants[state.current];

const handlers = new Map();

export function on(event, fn) {
  if (!handlers.has(event)) handlers.set(event, new Set());
  handlers.get(event).add(fn);
}

// Un manejador que falla no corta a los demás: si no, un error al redibujar dejaba la pantalla a medias (por ejemplo la paleta de herramientas).
export function emit(event, payload) {
  handlers.get(event)?.forEach((fn) => {
    try { fn(payload); } catch (err) { console.error(`[${event}]`, err); }
  });
}
