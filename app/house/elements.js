// Registro de elementos del plano que agregan otros dominios (muebles, cotas manuales…). Cada uno vive en una lista del
// nivel (`level[key]`) y el editor lo trata como cualquier otro: elegir, mover, copiar, borrar, girar y dibujar.
// Así sumar un tipo de elemento no obliga a tocar edit.js, render.js ni canvas.js.

/**
 * @typedef {object} ElementDef
 * @property {string} type  nombre del tipo dentro de la selección ({ type, id })
 * @property {string} key  lista del nivel donde viven (level[key])
 * @property {string} prefix  prefijo de sus identificadores
 * @property {(o: any) => { x: number, y: number, w: number, h: number }} bounds  rectángulo que ocupa
 * @property {(o: any, dx: number, dy: number) => void} translate  lo mueve
 * @property {(o: any) => void} [rotate]  lo gira 90° (si se puede)
 * @property {(o: any, ctx: { px: number, selected: boolean }) => string} svg  su dibujo en el editor
 */

/** @type {Record<string, ElementDef>} */
export const ELEMENTS = {};

/** @param {ElementDef} def */
export function registerElement(def) { ELEMENTS[def.type] = def; }

export const elementDefs = () => Object.values(ELEMENTS);
export const listOf = (level, def) => level[def.key] ?? [];
