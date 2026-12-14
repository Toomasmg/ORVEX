// Geometría de los muros libres (en diagonal o curvos). Sin dependencias: la usan el análisis de ambientes, el dibujo,
// el 3D y las exportaciones. Un muro libre es { x1, y1, x2, y2, thick, sag }: va del punto 1 al 2 y, si `sag` no es 0,
// se curva en un arco cuya flecha (distancia del punto medio de la cuerda al punto más alejado del arco) es `sag`.
// `sag` > 0 curva hacia la izquierda de quien va del punto 1 al 2 (en pantalla, con y hacia abajo, es hacia el lado de `(dy, -dx)`).

const SEGMENT_ANGLE = Math.PI / 24; // un tramo cada 7,5° de arco: se ve liso y la trama de ambientes lo sigue bien

export const chordLength = (w) => Math.hypot(w.x2 - w.x1, w.y2 - w.y1);

/** Flecha máxima: la de una media circunferencia. */
export const maxSag = (w) => chordLength(w) / 2;

/** Radio del arco, o Infinity si el muro es recto. */
export function radiusOf(w) {
  const c = chordLength(w), s = Math.abs(w.sag || 0);
  return s < 0.5 ? Infinity : (c * c / 4 + s * s) / (2 * s);
}

// Normal unitaria a la izquierda de la cuerda (la que pide sag > 0).
function leftNormal(w) {
  const c = chordLength(w) || 1;
  return [(w.y2 - w.y1) / c, -(w.x2 - w.x1) / c];
}

/** Longitud del muro medida sobre su eje (la del arco si es curvo), en cm. */
export function lengthOf(w) {
  const c = chordLength(w), R = radiusOf(w);
  if (R === Infinity) return c;
  const s = Math.min(Math.abs(w.sag), c / 2);
  const theta = s * 2 > c ? 2 * Math.PI - 2 * Math.asin(Math.min(1, c / (2 * R))) : 2 * Math.asin(Math.min(1, c / (2 * R)));
  return R * theta;
}

/**
 * Puntos del eje con su dirección: [{ x, y, nx, ny }] (n = normal hacia la izquierda de la marcha).
 * Los muros rectos tienen dos puntos.
 */
export function centerline(w) {
  const c = chordLength(w);
  const [lx, ly] = leftNormal(w);
  const R = radiusOf(w);
  if (R === Infinity || c < 1) {
    return [{ x: w.x1, y: w.y1, nx: lx, ny: ly }, { x: w.x2, y: w.y2, nx: lx, ny: ly }];
  }
  const s = Math.min(Math.abs(w.sag), c / 2) * Math.sign(w.sag);
  const mx = (w.x1 + w.x2) / 2, my = (w.y1 + w.y2) / 2;
  // el centro está del lado opuesto al abultamiento (si el arco pasa de media circunferencia, del mismo lado)
  const k = s - Math.sign(s) * R; // posición del centro a lo largo de la normal izquierda
  const cx = mx + lx * k, cy = my + ly * k;
  const a0 = Math.atan2(w.y1 - cy, w.x1 - cx);
  const major = Math.abs(s) * 2 > c;
  const theta = major ? 2 * Math.PI - 2 * Math.asin(Math.min(1, c / (2 * R))) : 2 * Math.asin(Math.min(1, c / (2 * R)));
  const at = (dir, t) => { const a = a0 + dir * theta * t; return [cx + R * Math.cos(a), cy + R * Math.sin(a)]; };
  // el sentido correcto es el que pasa por el punto más alejado de la cuerda
  const apex = [mx + lx * s, my + ly * s];
  const dir = (() => {
    const p = at(1, 0.5), q = at(-1, 0.5);
    return Math.hypot(p[0] - apex[0], p[1] - apex[1]) <= Math.hypot(q[0] - apex[0], q[1] - apex[1]) ? 1 : -1;
  })();
  const n = Math.max(2, Math.ceil(theta / SEGMENT_ANGLE));
  const out = [];
  for (let i = 0; i <= n; i++) {
    const [x, y] = at(dir, i / n);
    const rx = (x - cx) / R, ry = (y - cy) / R; // radial hacia afuera del centro
    // la normal izquierda de la marcha es radial hacia afuera si el arco gira en sentido horario en pantalla
    const outward = Math.sign(s) === 1 ? 1 : -1;
    out.push({ x, y, nx: rx * outward, ny: ry * outward });
  }
  // fuerza el primer punto y el último a coincidir con los extremos exactos
  out[0].x = w.x1; out[0].y = w.y1; out[out.length - 1].x = w.x2; out[out.length - 1].y = w.y2;
  return out;
}

/**
 * Cuadriláteros que forman el muro: uno por tramo del eje, con el espesor completo. En los muros rectos los extremos se
 * prolongan medio espesor para cerrar las esquinas con otros muros (igual que los muros rectos del plano).
 * @returns {Array<Array<[number, number]>>}
 */
export function quads(w) {
  const pts = centerline(w);
  const h = w.thick / 2;
  const straight = pts.length === 2;
  const dirx = (w.x2 - w.x1) / (chordLength(w) || 1), diry = (w.y2 - w.y1) / (chordLength(w) || 1);
  const edge = pts.map((p, i) => {
    const ext = straight ? (i === 0 ? -h : h) : 0;
    const x = p.x + dirx * ext, y = p.y + diry * ext;
    return { l: [x + p.nx * h, y + p.ny * h], r: [x - p.nx * h, y - p.ny * h] };
  });
  const out = [];
  for (let i = 0; i < edge.length - 1; i++) out.push([edge[i].l, edge[i + 1].l, edge[i + 1].r, edge[i].r]);
  return out;
}

/** Contorno del muro como un solo polígono (cara izquierda de ida, derecha de vuelta). */
export function outline(w) {
  const q = quads(w);
  return [...q.map((s) => s[0]), q[q.length - 1][1], q[q.length - 1][2], ...q.map((s) => s[3]).reverse()];
}

/** Rectángulo { x, y, w, h } que contiene al muro. */
export function boundsOf(w) {
  const pts = outline(w);
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/** Rellena en `grid` (celdas de `cell` cm con origen ox, oy; `cols` × `rows`) las celdas cuyo centro cae dentro del muro. */
export function rasterize(w, grid, ox, oy, cell, cols, rows, value = -1) {
  for (const poly of quads(w)) {
    const ys = poly.map((p) => p[1]);
    const r0 = Math.max(0, Math.ceil((Math.min(...ys) - oy) / cell - 0.5)), r1 = Math.min(rows - 1, Math.floor((Math.max(...ys) - oy) / cell - 0.5));
    for (let r = r0; r <= r1; r++) {
      const y = oy + (r + 0.5) * cell;
      const xs = [];
      for (let i = 0; i < poly.length; i++) {
        const [ax, ay] = poly[i], [bx, by] = poly[(i + 1) % poly.length];
        if ((ay <= y && by > y) || (by <= y && ay > y)) xs.push(ax + ((y - ay) * (bx - ax)) / (by - ay));
      }
      xs.sort((m, n) => m - n);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const c0 = Math.max(0, Math.ceil((xs[k] - ox) / cell - 0.5)), c1 = Math.min(cols - 1, Math.floor((xs[k + 1] - ox) / cell - 0.5));
        for (let c = c0; c <= c1; c++) grid[r * cols + c] = value;
      }
    }
  }
}

/**
 * El muro dividido en trozos cortos (cada uno un cuadrilátero de a lo sumo `step` cm de largo sobre el eje).
 * Sirve para aproximar el muro con cajas alineadas a los ejes (vistas, cortes, colisiones).
 */
export function pieces(w, step = 40) {
  const out = [];
  for (const [a, b, c, d] of quads(w)) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.ceil(len / step));
    const lerp = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n;
      out.push([lerp(a, b, t0), lerp(a, b, t1), lerp(d, c, t1), lerp(d, c, t0)]);
    }
  }
  return out;
}

/** Rectángulo { x0, y0, x1, y1 } que contiene un polígono. */
export function polyBox(poly) {
  const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}
