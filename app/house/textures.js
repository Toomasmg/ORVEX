// Texturas de los pisos, dibujadas en un lienzo (sin imágenes externas). Cada una es una baldosa que se repite cada `tileCm`.
// Fuera de un navegador (tests) no hay lienzo y se devuelve null: el piso queda de color liso.
import * as THREE from '../vendor/three/three.module.js';

export const TILE_CM = { ceramico: 40, porcelanato: 60, cemento: 100, madera: 80, vinilico: 80 };
const SIZE = 128;
const cache = new Map();

// Números pseudo-aleatorios repetibles: la misma textura siempre se ve igual.
function rng(seed) {
  let s = seed;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

const draw = {
  ceramico(g) {
    g.fillStyle = '#d8c3a0'; g.fillRect(0, 0, SIZE, SIZE);
    g.strokeStyle = '#a99977'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, SIZE - 3, SIZE - 3);
  },
  porcelanato(g) {
    const r = rng(7);
    g.fillStyle = '#b9bec6'; g.fillRect(0, 0, SIZE, SIZE);
    g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1;
    for (let k = 0; k < 6; k++) { g.beginPath(); g.moveTo(r() * SIZE, 0); g.lineTo(r() * SIZE, SIZE); g.stroke(); }
    g.strokeStyle = '#8f959d'; g.lineWidth = 2; g.strokeRect(1, 1, SIZE - 2, SIZE - 2);
  },
  cemento(g) {
    const r = rng(11);
    g.fillStyle = '#a8a49d'; g.fillRect(0, 0, SIZE, SIZE);
    for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '60,55,50'},${0.05 + r() * 0.08})`; g.fillRect(r() * SIZE, r() * SIZE, 2 + r() * 3, 2 + r() * 3); }
  },
  madera(g, base = [185, 138, 90]) {
    const r = rng(3);
    const planks = 4, h = SIZE / planks;
    for (let p = 0; p < planks; p++) {
      const k = 0.88 + r() * 0.24;
      g.fillStyle = `rgb(${base.map((v) => Math.min(255, Math.round(v * k))).join(',')})`;
      g.fillRect(0, p * h, SIZE, h);
      g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 1;
      for (let v = 0; v < 4; v++) { const y = p * h + 4 + r() * (h - 8); g.beginPath(); g.moveTo(0, y); g.lineTo(SIZE, y + (r() - 0.5) * 3); g.stroke(); }
      g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(0, p * h); g.lineTo(SIZE, p * h); g.stroke();
      const cut = 20 + r() * 88;
      g.beginPath(); g.moveTo(cut, p * h); g.lineTo(cut, p * h + h); g.stroke();
    }
  },
  vinilico(g) { draw.madera(g, [143, 157, 176]); },
};

/** Textura repetible del piso `key`, o null si no hay lienzo o no existe ese piso. */
export function floorTexture(key) {
  if (typeof document === 'undefined' || !draw[key]) return null;
  if (!cache.has(key)) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    draw[key](canvas.getContext('2d'));
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    cache.set(key, tex);
  }
  return cache.get(key);
}
