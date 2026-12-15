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

/** Punto del eje a `s` cm del inicio (medidos sobre el eje; se acota al largo del muro). */
export function pointAt(w, s) {
  const pts = centerline(w);
  const f = Math.max(0, Math.min(1, s / (lengthOf(w) || 1))) * (pts.length - 1);
  const i = Math.min(pts.length - 2, Math.floor(f)), t = f - i;
  return [pts[i].x + (pts[i + 1].x - pts[i].x) * t, pts[i].y + (pts[i + 1].y - pts[i].y) * t];
}

/** Punto del eje más cercano a (x, y): { along (cm desde el inicio, sobre el eje), across (distancia al eje) }. */
export function project(w, x, y) {
  const pts = centerline(w), L = lengthOf(w), n = pts.length - 1;
  let best = null;
  for (let i = 0; i < n; i++) {
    const ax = pts[i].x, ay = pts[i].y, dx = pts[i + 1].x - ax, dy = pts[i + 1].y - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / ((dx * dx + dy * dy) || 1)));
    const across = Math.hypot(x - (ax + dx * t), y - (ay + dy * t));
    if (!best || across < best.across) best = { along: ((i + t) / n) * L, across };
  }
  return best;
}

// Normal izquierda del eje en `s` (en un arco, radial), a partir de dos puntos vecinos.
function normalAt(w, s) {
  const L = lengthOf(w), d = Math.min(1, L / 4);
  const p = pointAt(w, Math.max(0, s - d)), q = pointAt(w, Math.min(L, s + d));
  const c = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
  return [(q[1] - p[1]) / c, -(q[0] - p[0]) / c];
}

/** Cuadriláteros del muro entre `s0` y `s1` (cm sobre el eje), de a lo sumo `step` cm cada uno. */
export function spanQuads(w, s0, s1, step = 40) {
  const L = lengthOf(w), h = w.thick / 2, straight = radiusOf(w) === Infinity;
  const dir = [(w.x2 - w.x1) / (chordLength(w) || 1), (w.y2 - w.y1) / (chordLength(w) || 1)];
  const edge = (s) => {
    const [x, y] = pointAt(w, s), [nx, ny] = normalAt(w, s);
    const ext = straight && s <= 0 ? -h : straight && s >= L ? h : 0; // los rectos se prolongan medio espesor en las puntas
    const px = x + dir[0] * ext, py = y + dir[1] * ext;
    return { l: [px + nx * h, py + ny * h], r: [px - nx * h, py - ny * h] };
  };
  const n = Math.max(1, Math.ceil((s1 - s0) / step));
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = edge(s0 + ((s1 - s0) * i) / n), b = edge(s0 + ((s1 - s0) * (i + 1)) / n);
    out.push([a.l, b.l, b.r, a.r]);
  }
  return out;
}

/**
 * El muro en trozos con su altura, salteando los huecos de sus aberturas (`openings` = las del nivel; se toman las de
 * este muro). Devuelve [{ poly, z0, z1 }] con z relativa al piso del nivel; `top` = altura del muro.
 */
export function wallPieces(w, openings, top, step = 40) {
  const cuts = openings.filter((o) => o.wall === w.id).sort((a, b) => a.pos - b.pos);
  const L = lengthOf(w), out = [];
  const add = (s0, s1, z0, z1) => { if (s1 - s0 > 0.5 && z1 > z0) for (const poly of spanQuads(w, s0, s1, step)) out.push({ poly, z0, z1 }); };
  let at = 0;
  for (const o of cuts) {
    add(at, o.pos, 0, top);
    if (o.sill > 0) add(o.pos, o.pos + o.width, 0, Math.min(o.sill, top)); // antepecho
    if (o.sill + o.h < top) add(o.pos, o.pos + o.width, o.sill + o.h, top); // dintel
    at = o.pos + o.width;
  }
  add(at, L, 0, top);
  return out;
}
