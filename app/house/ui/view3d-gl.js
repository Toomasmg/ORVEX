// Vista 3D con WebGL (three.js): órbita alrededor de la casa, sol con sombras y recorrido en primera persona.
// La escena la arma ../scene3d.js; el movimiento y los choques, ../walk.js. Devuelve null si el equipo no tiene WebGL.
import * as THREE from '../../vendor/three/three.module.js';
import { hs } from './store.js';
import { analyzeLevel } from '../rooms.js';
import { buildHouseScene } from '../scene3d.js';
import { buildWalkWorld, spawnPoint, EYE } from '../walk.js';

const M = 0.01;
const SKY = '#cfe3f2';
const ORBIT_DEFAULT = { yaw: (35 * Math.PI) / 180, pitch: (30 * Math.PI) / 180 };
const WALK_SPEED = 150; // cm por segundo
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** @param {HTMLElement} container  @param {{ onWalkChange?: (on: boolean) => void, compass?: HTMLElement|null }} [opts] */
export function createGlView(container, { onWalkChange = () => {}, compass = null } = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true });
    if (!renderer.getContext()) return null;
  } catch {
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(SKY);
  container.replaceChildren(renderer.domElement);
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Vista 3D de la casa. Arrastrá para girarla. Con el botón Recorrer caminás por adentro con W A S D.');

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SKY);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 800);
  camera.rotation.order = 'YXZ';

  const o = { ...ORBIT_DEFAULT, dist: 10, target: new THREE.Vector3(), fitted: false };
  const opts = { roof: true, cut: false, sun: 0.45 };
  let built = null, world = null, dirty = true, frame = 0, walking = false, last = 0;
  const walk = { x: 0, y: 0, z: 0, eye: EYE, yaw: 0, pitch: 0 };
  const keys = new Set();

  function rebuild() {
    dirty = false;
    if (built) { scene.remove(built.root); built.dispose(); }
    const analyses = hs.house.levels.map((l, i) => (i === hs.level ? hs.analysis : analyzeLevel(l)));
    built = buildHouseScene(hs.house, analyses, { cut: opts.cut });
    built.roof.visible = opts.roof;
    built.setSunTime(opts.sun);
    scene.add(built.root);
    world = buildWalkWorld(hs.house, analyses);
    if (!walking) fitOrbit(false);
  }

  function fitOrbit(reset) {
    if (!built) return;
    o.target.fromArray(built.center);
    if (reset || !o.fitted) { o.dist = built.radius * 3.3; o.fitted = true; }
  }

  function applyCamera() {
    if (walking) {
      camera.position.set(walk.x * M, walk.eye * M, walk.y * M);
      camera.rotation.set(walk.pitch, -walk.yaw, 0);
    } else {
      const cp = Math.cos(o.pitch);
      camera.position.set(o.target.x + o.dist * Math.sin(o.yaw) * cp, o.target.y + o.dist * Math.sin(o.pitch), o.target.z + o.dist * Math.cos(o.yaw) * cp);
      camera.lookAt(o.target);
    }
    if (compass) compass.style.transform = `rotate(${walking ? -walk.yaw : o.yaw}rad)`;
  }

  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function render() {
    frame = 0;
    if (dirty && hs.house) rebuild();
    if (!built) return;
    resize();
    applyCamera();
    renderer.render(scene, camera);
  }

  const request = () => { if (!frame) frame = requestAnimationFrame(render); };

  // Bucle del recorrido: se mueve según las teclas apretadas.
  function tick(now) {
    if (!walking) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const f = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
    const r = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0);
    const turn = (keys.has('arrowright') ? 1 : 0) - (keys.has('arrowleft') ? 1 : 0);
    walk.yaw += turn * 1.6 * dt;
    if (f || r) {
      const speed = WALK_SPEED * (keys.has('shift') ? 1.8 : 1) * dt;
      const len = Math.hypot(f, r) || 1;
      const dx = (Math.sin(walk.yaw) * f + Math.cos(walk.yaw) * r) / len, dy = (-Math.cos(walk.yaw) * f + Math.sin(walk.yaw) * r) / len;
      Object.assign(walk, world.move({ x: walk.x, y: walk.y, z: walk.z }, dx * speed, dy * speed));
    }
    walk.eye += (walk.z + EYE - walk.eye) * Math.min(1, dt * 12); // las escaleras se suben suavemente
    render();
    requestAnimationFrame(tick);
  }

  function setWalking(on) {
    if (on === walking) return walking;
    if (on) {
      if (dirty) rebuild();
      const analyses = hs.house.levels.map((l, i) => (i === hs.level ? hs.analysis : analyzeLevel(l)));
      const s = spawnPoint(analyses, { x: built.center[0] / M, y: built.center[2] / M });
      Object.assign(walk, s, { eye: s.z + EYE, yaw: 0, pitch: 0 });
      walking = true;
      last = performance.now();
      requestAnimationFrame(tick);
    } else {
      walking = false;
      keys.clear();
    }
    onWalkChange(walking);
    request();
    return walking;
  }

  // Mouse: órbita (o mirar alrededor al caminar), mover con Shift o botón derecho, zoom con la rueda.
  let drag = null;
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); canvas.focus(); drag = { x: e.clientX, y: e.clientY, pan: !walking && (e.shiftKey || e.button === 1 || e.button === 2) }; });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY;
    if (walking) {
      walk.yaw += dx * 0.004;
      walk.pitch = clamp(walk.pitch - dy * 0.004, -1.3, 1.3);
    } else if (drag.pan) {
      const k = (o.dist * 0.0016);
      const right = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0), up = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 1);
      o.target.addScaledVector(right, -dx * k).addScaledVector(up, dy * k);
    } else {
      o.yaw -= dx * 0.008;
      o.pitch = clamp(o.pitch + dy * 0.006, 0.05, 1.5);
    }
    request();
  });
  const end = () => { drag = null; };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (walking) return;
    o.dist = clamp(o.dist * Math.exp(e.deltaY * 0.0015), built ? built.radius * 0.4 : 1, 400);
    request();
  }, { passive: false });
  canvas.addEventListener('dblclick', () => { if (!walking) api.reset(); });

  const typing = (e) => e.target?.matches?.('input, select, textarea');
  document.addEventListener('keydown', (e) => {
    if (!walking || typing(e)) return;
    const k = e.key.toLowerCase();
    if (k === 'escape') { setWalking(false); return; }
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) { keys.add(k); e.preventDefault(); }
  });
  document.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());
  canvas.addEventListener('keydown', (e) => {
    if (walking) return;
    const step = 0.12;
    if (e.key === 'ArrowLeft') o.yaw += step; else if (e.key === 'ArrowRight') o.yaw -= step;
    else if (e.key === 'ArrowUp') o.pitch = clamp(o.pitch + step, 0.05, 1.5); else if (e.key === 'ArrowDown') o.pitch = clamp(o.pitch - step, 0.05, 1.5);
    else if (e.key === '+' || e.key === '=') o.dist = Math.max(1, o.dist / 1.15); else if (e.key === '-') o.dist = Math.min(400, o.dist * 1.15);
    else return;
    e.preventDefault();
    request();
  });
  new ResizeObserver(request).observe(container);

  const api = {
    draw() { dirty = true; request(); },
    reset() { Object.assign(o, ORBIT_DEFAULT); fitOrbit(true); request(); },
    setRoof(v) { opts.roof = v; if (built && !opts.cut) built.roof.visible = v; request(); return opts.roof; },
    toggleRoof() { return api.setRoof(!opts.roof); },
    toggleCut() { opts.cut = !opts.cut; dirty = true; request(); return opts.cut; },
    toggleWalk() { return setWalking(!walking); },
    stop() { setWalking(false); },
    setSun(t) { opts.sun = t; if (built) built.setSunTime(t); request(); },
    get walking() { return walking; },
  };
  return api;
}
