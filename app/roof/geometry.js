// Geometría del techo: caras en 3D (cm, y hacia abajo como el plano), superficie inclinada y alturas. Sin DOM.
import { levelBounds } from '../house/rooms.js';
import { elevationOf } from '../house/model.js';

const FLAT_THICK = 15;

// Área de un polígono 3D plano (método de Newell), en cm².
export function polygonArea(pts) {
  let nx = 0, ny = 0, nz = 0;
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length];
    nx += (p[1] - q[1]) * (p[2] + q[2]);
    ny += (p[2] - q[2]) * (p[0] + q[0]);
    nz += (p[0] - q[0]) * (p[1] + q[1]);
  });
  return Math.hypot(nx, ny, nz) / 2;
}

const face = (kind, ...pts) => ({ kind, pts });
const swapXY = (f) => ({ ...f, pts: f.pts.map(([x, y, z]) => [y, x, z]) });

// Dos aguas con la cumbrera paralela al eje x; para el eje y se gira el rectángulo (y se desgira el resultado).
function gableX(x0, y0, x1, y1, z0, p) {
  const ym = (y0 + y1) / 2, zr = z0 + ((y1 - y0) / 2) * p;
  return [
    face('slope', [x0, y1, z0], [x1, y1, z0], [x1, ym, zr], [x0, ym, zr]),
    face('slope', [x0, y0, z0], [x1, y0, z0], [x1, ym, zr], [x0, ym, zr]),
    face('end', [x0, y0, z0], [x0, y1, z0], [x0, ym, zr]),
    face('end', [x1, y0, z0], [x1, y1, z0], [x1, ym, zr]),
  ];
}

// Cuatro aguas con la cumbrera paralela al eje x (la pendiente es la misma en las cuatro caras).
function hipX(x0, y0, x1, y1, z0, p) {
  const run = Math.min(x1 - x0, y1 - y0) / 2, ym = (y0 + y1) / 2, zr = z0 + run * p;
  return [
    face('slope', [x0, y1, z0], [x1, y1, z0], [x1 - run, ym, zr], [x0 + run, ym, zr]),
    face('slope', [x0, y0, z0], [x1, y0, z0], [x1 - run, ym, zr], [x0 + run, ym, zr]),
    face('slope', [x0, y0, z0], [x0, y1, z0], [x0 + run, ym, zr]),
    face('slope', [x1, y0, z0], [x1, y1, z0], [x1 - run, ym, zr]),
  ];
}

function shed(x0, y0, x1, y1, z0, p, high) {
  const rise = p * (high === 'N' || high === 'S' ? y1 - y0 : x1 - x0);
  const h = { nw: 0, ne: 0, se: 0, sw: 0 };
  if (high === 'N') h.nw = h.ne = rise; else if (high === 'S') h.sw = h.se = rise;
  else if (high === 'E') h.ne = h.se = rise; else h.nw = h.sw = rise;
  const out = [face('slope', [x0, y0, z0 + h.nw], [x1, y0, z0 + h.ne], [x1, y1, z0 + h.se], [x0, y1, z0 + h.sw])];
  const edge = (a, b, ha, hb) => { if (ha || hb) out.push(face('end', [a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z0 + hb], [a[0], a[1], z0 + ha])); };
  edge([x0, y0], [x1, y0], h.nw, h.ne); edge([x1, y0], [x1, y1], h.ne, h.se); edge([x1, y1], [x0, y1], h.se, h.sw); edge([x0, y1], [x0, y0], h.sw, h.nw);
  return { faces: out, rise };
}

/**
 * @returns null si no hay techo ni muros en el último nivel; si no:
 *   { type, faces[{kind:'slope'|'end', pts}], rect, z0, rise, ridgeM, slopeM2, planM2, slopeDeg, perimeterM, center }
 *   z0 = altura del apoyo; slopeM2 = superficie inclinada de cubierta (sin los frentes triangulares).
 */
export function roofGeometry(house) {
  const roof = house.roof;
  if (!roof) return null;
  const top = house.levels.length - 1;
  const b = levelBounds(house.levels[top]);
  if (!b) return null;
  const o = roof.overhang;
  const x0 = b.x - o, y0 = b.y - o, x1 = b.x + b.w + o, y1 = b.y + b.h + o;
  const W = x1 - x0, D = y1 - y0;
  const z0 = elevationOf(house, top) + house.levels[top].height;
  const p = roof.pitch / 100;
  const alongX = roof.axis === 'auto' ? W >= D : roof.axis === 'x';
  let faces, rise = 0, ridge = 0;
  if (roof.type === 'flat') {
    const z1 = z0 + FLAT_THICK;
    faces = [face('slope', [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]),
      face('end', [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]), face('end', [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]),
      face('end', [x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1]), face('end', [x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1])];
  } else if (roof.type === 'shed') {
    ({ faces, rise } = shed(x0, y0, x1, y1, z0, p, roof.high));
  } else if (roof.type === 'gable') {
    faces = alongX ? gableX(x0, y0, x1, y1, z0, p) : gableX(y0, x0, y1, x1, z0, p).map(swapXY);
    rise = (alongX ? D : W) / 2 * p; ridge = alongX ? W : D;
  } else {
    const long = W >= D; // en el cuatro aguas la cumbrera siempre sigue el lado largo
    faces = long ? hipX(x0, y0, x1, y1, z0, p) : hipX(y0, x0, y1, x1, z0, p).map(swapXY);
    rise = Math.min(W, D) / 2 * p; ridge = Math.abs(W - D);
  }
  const slopeM2 = faces.filter((f) => f.kind === 'slope').reduce((s, f) => s + polygonArea(f.pts), 0) / 1e4;
  return {
    type: roof.type, faces, rect: { x0, y0, x1, y1 }, z0, rise, ridgeM: ridge / 100, slopeM2,
    planM2: (W * D) / 1e4, slopeDeg: (Math.atan(p) * 180) / Math.PI, perimeterM: (2 * (W + D)) / 100,
    center: [(x0 + x1) / 2, (y0 + y1) / 2, z0 + rise / 3],
  };
}
