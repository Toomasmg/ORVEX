// Vista 3D: usa WebGL (three.js) con sombras y recorrido; si el equipo no lo soporta, cae a la vista de lienzo 2D sin dependencias.
import { $ } from '../../ui/dom.js';
import { createGlView } from './view3d-gl.js';
import * as canvasView from './view3d-canvas.js';

let gl = null;

export const hasGl = () => gl != null;

/** @param {{ onWalkChange?: (on: boolean) => void }} [opts] */
export function initView3d({ onWalkChange } = {}) {
  gl = createGlView($('#h-iso'), { onWalkChange, compass: $('#h-compass') });
  if (!gl) canvasView.initView3d();
}

export const draw3d = () => (gl ? gl.draw() : canvasView.draw3d());
export const resetView3d = () => (gl ? gl.reset() : canvasView.resetView3d());
export const toggleCut3d = () => (gl ? gl.toggleCut() : canvasView.toggleCut3d());
export const toggleRoof3d = () => (gl ? gl.toggleRoof() : canvasView.toggleRoof3d());
export const toggleWalk3d = () => (gl ? gl.toggleWalk() : false);
export const stop3d = () => gl?.stop();
export const setSun3d = (t) => gl?.setSun(t);
