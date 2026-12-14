// Vista 3D libre: se gira la casa arrastrando, se mueve con Shift o el botón derecho y se acerca con la rueda.
// La geometría vive en ../view3d.js (sin DOM); acá solo se maneja el lienzo y el mouse.
import { $ } from '../../ui/dom.js';
import { hs } from './store.js';
import { analyzeLevel } from '../rooms.js';
import { projectScene, viewVectors, clampPitch, DEFAULT_VIEW } from '../view3d.js';

const view = { ...DEFAULT_VIEW, zoom: 1, px: 0, py: 0, cut: true, roof: true };
const PAPER = '#f4f1ea';
let canvas = null;
let pending = 0;

export function resetView3d() {
  Object.assign(view, DEFAULT_VIEW, { zoom: 1, px: 0, py: 0 });
  draw3d();
}

export function toggleCut3d() {
  view.cut = !view.cut;
  draw3d();
  return view.cut;
}

export function toggleRoof3d() {
  view.roof = !view.roof;
  draw3d();
  return view.roof;
}

// Se pide un cuadro y se dibuja una sola vez por cuadro aunque lleguen muchos eventos del mouse.
const schedule = () => { if (!pending) pending = requestAnimationFrame(() => { pending = 0; draw3d(); }); };

export function draw3d() {
  if (!canvas || !hs.is3d) return;
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, w, h);
  const analyses = hs.house.levels.map((l, i) => (i === hs.level ? hs.analysis : analyzeLevel(l)));
  const scene = projectScene(hs.house, analyses, view);
  if (!scene.faces.length) {
    ctx.fillStyle = '#6b6560'; ctx.font = '15px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('Dibujá algunos muros para verlos en 3D.', w / 2, h / 2);
    return;
  }
  const scale = (Math.min(w, h) / (2 * scene.radius)) * 0.92 * view.zoom;
  const ox = w / 2 + view.px, oy = h / 2 + view.py;
  ctx.lineJoin = 'round';
  ctx.lineWidth = 0.7;
  for (const f of scene.faces) {
    ctx.beginPath();
    f.pts.forEach(([x, y], i) => (i ? ctx.lineTo(ox + x * scale, oy - y * scale) : ctx.moveTo(ox + x * scale, oy - y * scale)));
    ctx.closePath();
    ctx.fillStyle = f.color;
    ctx.strokeStyle = f.edge;
    ctx.fill();
    ctx.stroke();
  }
  // Rosa de los vientos: hacia dónde queda el norte del plano (arriba en el dibujo) desde esta cámara.
  const { r, u } = viewVectors(view.yaw, view.pitch);
  const cx = 40, cy = 48, len = 22;
  const dx = r[1] * len, dy = -u[1] * len;
  ctx.strokeStyle = '#2b2622'; ctx.fillStyle = '#2b2622'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + dx, cy + dy); ctx.stroke();
  ctx.font = '600 12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('N', cx + dx * 1.35, cy + dy * 1.35);
}

export function initView3d() {
  canvas = Object.assign(document.createElement('canvas'), { tabIndex: 0 });
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Vista 3D de la casa. Arrastrá para girarla; con el teclado, las flechas la giran y + y − acercan o alejan.');
  $('#h-iso').replaceChildren(canvas);
  let drag = null;
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, pan: e.shiftKey || e.button === 1 || e.button === 2 };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY;
    if (drag.pan) { view.px += dx; view.py += dy; } else { view.yaw -= dx * 0.008; view.pitch = clampPitch(view.pitch + dy * 0.006); }
    schedule();
  });
  const end = () => { drag = null; };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    view.zoom = Math.max(0.3, Math.min(8, view.zoom * Math.exp(-e.deltaY * 0.0015)));
    schedule();
  }, { passive: false });
  canvas.addEventListener('dblclick', resetView3d);
  canvas.addEventListener('keydown', (e) => {
    const step = 0.12;
    if (e.key === 'ArrowLeft') view.yaw += step;
    else if (e.key === 'ArrowRight') view.yaw -= step;
    else if (e.key === 'ArrowUp') view.pitch = clampPitch(view.pitch + step);
    else if (e.key === 'ArrowDown') view.pitch = clampPitch(view.pitch - step);
    else if (e.key === '+' || e.key === '=') view.zoom = Math.min(8, view.zoom * 1.15);
    else if (e.key === '-') view.zoom = Math.max(0.3, view.zoom / 1.15);
    else if (e.key === '0') Object.assign(view, DEFAULT_VIEW, { zoom: 1, px: 0, py: 0 });
    else return;
    e.preventDefault();
    schedule();
  });
  new ResizeObserver(schedule).observe($('#h-iso'));
}
