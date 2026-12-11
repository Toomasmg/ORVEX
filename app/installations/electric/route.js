// Recorrido sugerido de la canalización: desde el tablero a cada punto de un circuito, en tramos rectos
// (horizontal y vertical) como se tiende en obra. Es un esquema: no evita cañerías ni muros.
import { KEY } from './model.js';

const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function routeCircuit(level, circuit) {
  const e = level[KEY];
  const board = e.points.find((p) => p.type === 'tablero');
  const pts = e.points.filter((p) => p.circuit === circuit.id);
  if (!board || !pts.length) return { paths: [], length: 0 };
  const connected = [board];
  const left = [...pts];
  const paths = [];
  let length = 0;
  while (left.length) {
    let best = null;
    for (const p of left) for (const c of connected) {
      const d = dist(p, c);
      if (!best || d < best.d) best = { p, c, d };
    }
    const { p, c, d } = best;
    const path = [[c.x, c.y]];
    if (p.x !== c.x && p.y !== c.y) path.push([p.x, c.y]);
    path.push([p.x, p.y]);
    paths.push(path);
    length += d;
    connected.push(p);
    left.splice(left.indexOf(p), 1);
  }
  return { paths, length };
}

export const routeLevel = (level) => level[KEY].circuits.map((circuit) => ({ circuit, ...routeCircuit(level, circuit) }));
