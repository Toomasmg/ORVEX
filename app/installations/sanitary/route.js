// Recorrido sugerido de cada red: desde las fuentes (o hacia el desagüe) a cada artefacto, en tramos rectos.
// Es un esquema: no evita muros ni vigas, y las pendientes y ventilaciones las define el proyecto real.
import { KEY, POINT_TYPES } from './model.js';

const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

// Puntos que alimentan o reciben cada red, y artefactos que la usan.
function roles(level, net) {
  const pts = level[KEY].points;
  const roots = pts.filter((p) => {
    const d = POINT_TYPES[p.type];
    return net === 'cloaca' ? d.role === 'sink' : d.role === 'source' && (net === 'fria' ? p.type === 'entrada' : p.type === 'calentador');
  });
  const targets = pts.filter((p) => {
    const d = POINT_TYPES[p.type];
    return d.nets.includes(net) && !roots.includes(p) && d.role !== 'sink' && !(net === 'fria' && p.type === 'entrada');
  });
  return { roots, targets };
}

/**
 * Árbol de cañerías de una red. Cada tramo: { path, length, to } con `to` = el punto al que lleva (el artefacto)
 * y `run` = distancia total por cañería desde la raíz hasta ese artefacto.
 */
export function routeNet(level, net) {
  const { roots, targets } = roles(level, net);
  if (!roots.length || !targets.length) return { net, segments: [], length: 0, rooted: roots.length > 0 };
  const nodes = roots.map((p) => ({ p, run: 0 }));
  const left = [...targets];
  const segments = [];
  let length = 0;
  while (left.length) {
    let best = null;
    for (const t of left) for (const n of nodes) {
      const d = dist(t, n.p);
      if (!best || d < best.d) best = { t, n, d };
    }
    const { t, n, d } = best;
    const path = [[n.p.x, n.p.y]];
    if (t.x !== n.p.x && t.y !== n.p.y) path.push([t.x, n.p.y]);
    path.push([t.x, t.y]);
    const run = n.run + d;
    segments.push({ path, length: d, to: t, from: n.p, run });
    nodes.push({ p: t, run });
    length += d;
    left.splice(left.indexOf(t), 1);
  }
  return { net, segments, length, rooted: true };
}

export const routeLevel = (level) => ['fria', 'caliente', 'cloaca'].map((net) => routeNet(level, net));
