// Escena 3D de la casa con three.js: muros, losas, escaleras, techo, pisos con textura, vidrios, terreno y luz de sol con sombras.
// Recibe la casa y devuelve objetos de three.js; no toca la pantalla (eso lo hace ui/view3d.js). Unidades de la escena: metros,
// con x hacia el este, y hacia arriba y z hacia el sur (el mismo sentido que el plano).
import * as THREE from '../vendor/three/three.module.js';
import { houseBoxes, WALL_COLOR, SLAB, CUT_HEIGHT } from './iso.js';
import { wallColors } from '../finishes/model.js';
import { analyzeLevel } from './rooms.js';
import { elevationOf, openingGeometry, isHoriz } from './model.js';
import { roofGeometry } from '../roof/geometry.js';
import { floorTexture, TILE_CM } from './textures.js';

const M = 0.01; // cm → m
const ROOF_COLOR = '#b85c3c';
const GLASS = '#bfe3f5';

const matCache = () => {
  const cache = new Map();
  return (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };
};

/** Posición del sol según la hora del día t (0 = 7:00, 1 = 19:00): sale por el este, pasa por el norte y se pone por el oeste. */
export function sunDirection(t) {
  const a = Math.max(0, Math.min(1, t)) * Math.PI;
  const dir = new THREE.Vector3(Math.cos(a), 0.12 + 0.78 * Math.sin(a), -0.55 * Math.sin(a)); // el norte del plano es -z
  return dir.normalize();
}

function boxMesh(b, material) {
  const geo = new THREE.BoxGeometry((b.x1 - b.x0) * M, (b.z1 - b.z0) * M, (b.y1 - b.y0) * M);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(((b.x0 + b.x1) / 2) * M, ((b.z0 + b.z1) / 2) * M, ((b.y0 + b.y1) / 2) * M);
  return mesh;
}

// Escala las coordenadas de textura de la cara de arriba para que la baldosa se repita cada TILE_CM.
function tileTopUv(geo, widthCm, depthCm, tileCm) {
  const uv = geo.attributes.uv;
  for (let i = 8; i < 12; i++) uv.setXY(i, uv.getX(i) * (widthCm / tileCm), uv.getY(i) * (depthCm / tileCm)); // las caras de BoxGeometry: +x, -x, +y(arriba)…
  uv.needsUpdate = true;
}

// Terreno en pendiente: un plano inclinado que pasa por el centro de la casa a nivel del piso (la casa está en una plataforma).
// Alturas en metros; el lado `high` sube `pct` % cada 100 cm.
export function terrainHeightCm(slope, cx, cy, x, y) {
  const s = slope.pct / 100;
  return s * { N: cy - y, S: y - cy, E: x - cx, W: cx - x }[slope.high];
}

function slopedLot(l, slope, center, std) {
  const cx = center[0] / M, cy = center[2] / M;
  const corners = [[l.x, l.y], [l.x + l.w, l.y], [l.x + l.w, l.y + l.h], [l.x, l.y + l.h]];
  const pos = corners.flatMap(([x, y]) => [x * M, (terrainHeightCm(slope, cx, cy, x, y) - 2) * M, y * M]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex([0, 2, 1, 0, 3, 2]);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, std('#c9deb0', { side: THREE.DoubleSide }));
  mesh.receiveShadow = true;
  return mesh;
}

// Prisma vertical sobre un cuadrilátero del plano (muros en diagonal o curvos), entre las alturas z0 y z1 (cm).
function prismMesh(quad, z0, z1, material) {
  const pos = [];
  const P = (p, z) => [p[0] * M, z * M, p[1] * M];
  const tri = (a, b, c) => pos.push(...a, ...b, ...c);
  const lo = quad.map((p) => P(p, z0)), hi = quad.map((p) => P(p, z1));
  tri(hi[0], hi[1], hi[2]); tri(hi[0], hi[2], hi[3]); // tapa
  tri(lo[0], lo[2], lo[1]); tri(lo[0], lo[3], lo[2]);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; tri(lo[i], lo[j], hi[j]); tri(lo[i], hi[j], hi[i]); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, material);
}

function roofGroup(house, mat) {
  const g = roofGeometry(house);
  const group = new THREE.Group();
  group.name = 'techo';
  if (!g) return group;
  const build = (kind, color) => {
    const pos = [];
    for (const f of g.faces.filter((x) => x.kind === kind)) {
      const p = f.pts.map(([x, y, z]) => [x * M, z * M, y * M]);
      for (let i = 1; i < p.length - 1; i++) pos.push(...p[0], ...p[i], ...p[i + 1]);
    }
    if (!pos.length) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat(`roof:${color}`, () => new THREE.MeshStandardMaterial({ color, roughness: 0.85, side: THREE.DoubleSide })));
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  };
  build('slope', ROOF_COLOR);
  build('end', WALL_COLOR);
  return group;
}

/**
 * @param cut  corta todos los muros a 1,10 m para ver el interior (y no dibuja el techo)
 * @returns `{ root, roof, center:[x,y,z] m, radius m, sun, hemi, setSunTime(t), dispose() }`
 *   root = todo lo que se dibuja; roof = el techo (se puede ocultar); sun = luz con sombras.
 */
export function buildHouseScene(house, analyses = null, { cut = false } = {}) {
  const per = house.levels.map((l, i) => analyses?.[i] ?? analyzeLevel(l));
  const mat = matCache();
  const root = new THREE.Group();
  const std = (color, extra = {}) => mat(`std:${color}:${JSON.stringify(extra)}`, () => new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0, ...extra }));

  for (const b of houseBoxes(house, per, () => cut)) {
    let material = std(b.color);
    if (b.floorKey) {
      const tex = floorTexture(b.floorKey);
      material = tex ? mat(`floor:${b.floorKey}`, () => new THREE.MeshStandardMaterial({ map: tex, roughness: b.floorKey === 'madera' ? 0.6 : 0.4 })) : std(b.color);
    }
    const mesh = b.free ? prismMesh(b.free, b.z0, b.z1, material) : boxMesh(b, material); // los muros libres son prismas, no cajas
    if (b.floorKey && floorTexture(b.floorKey)) tileTopUv(mesh.geometry, b.x1 - b.x0, b.y1 - b.y0, TILE_CM[b.floorKey]);
    mesh.castShadow = !b.floor;
    mesh.receiveShadow = true;
    root.add(mesh);
  }

  // Vidrio de las ventanas
  house.levels.forEach((level, i) => {
    const z = elevationOf(house, i);
    const byId = new Map(level.walls.map((w) => [w.id, w]));
    for (const o of level.openings) {
      const w = byId.get(o.wall);
      if (!w || o.type !== 'window') continue;
      const { a, b } = openingGeometry(w, o);
      const horiz = isHoriz(w);
      const glass = new THREE.Mesh(
        new THREE.BoxGeometry((horiz ? o.width : 2) * M, o.h * M, (horiz ? 2 : o.width) * M),
        std(GLASS, { transparent: true, opacity: 0.35, roughness: 0.1 }),
      );
      glass.position.set(((a[0] + b[0]) / 2) * M, (z + o.sill + o.h / 2) * M, ((a[1] + b[1]) / 2) * M);
      root.add(glass);
    }
  });

  // Revestimiento de paredes: una lámina finita pegada a cada borde del ambiente, salvo donde hay puertas o ventanas.
  house.levels.forEach((level, i) => {
    const z = elevationOf(house, i);
    const byId = new Map(level.walls.map((w) => [w.id, w]));
    const gaps = level.openings.map((o) => { const w = byId.get(o.wall); const { a, b } = openingGeometry(w, o); return { x0: Math.min(a[0], b[0]) - 3, x1: Math.max(a[0], b[0]) + 3, y0: Math.min(a[1], b[1]) - 3, y1: Math.max(a[1], b[1]) + 3, t: w.thick / 2 + 3 }; });
    const inGap = (x, y) => gaps.some((g) => (g.x1 - g.x0 > g.y1 - g.y0 ? x >= g.x0 && x <= g.x1 && y >= g.y0 - g.t && y <= g.y1 + g.t : y >= g.y0 && y <= g.y1 && x >= g.x0 - g.t && x <= g.x1 + g.t));
    for (const { room, color } of wallColors(level, per[i])) {
      const material = std(color, { roughness: 0.95 });
      const top = cut ? Math.min(level.height - SLAB, CUT_HEIGHT) : level.height - SLAB; // con los muros cortados, el revestimiento también
      const sheet = (x0, y0, x1, y1) => { const m = boxMesh({ x0, y0, x1, y1, z0: z, z1: z + top }, material); m.receiveShadow = true; root.add(m); };
      const T = 1.5, STEP = 20;
      for (const r of room.rects) {
        for (let t = r.x; t < r.x + r.w; t += STEP) {
          const t1 = Math.min(t + STEP, r.x + r.w), mx = (t + t1) / 2;
          if (per[i].roomAt(mx, r.y - 4) !== room && !inGap(mx, r.y)) sheet(t, r.y, t1, r.y + T);
          if (per[i].roomAt(mx, r.y + r.h + 4) !== room && !inGap(mx, r.y + r.h)) sheet(t, r.y + r.h - T, t1, r.y + r.h);
        }
        for (let t = r.y; t < r.y + r.h; t += STEP) {
          const t1 = Math.min(t + STEP, r.y + r.h), my = (t + t1) / 2;
          if (per[i].roomAt(r.x - 4, my) !== room && !inGap(r.x, my)) sheet(r.x, t, r.x + T, t1);
          if (per[i].roomAt(r.x + r.w + 4, my) !== room && !inGap(r.x + r.w, my)) sheet(r.x + r.w - T, t, r.x + r.w, t1);
        }
      }
    }
  });

  // Bounds y centro de la casa
  const rects = per.flatMap((p) => p.footprint);
  const x0 = Math.min(...rects.map((r) => r.x), 0), x1 = Math.max(...rects.map((r) => r.x + r.w), 1);
  const y0 = Math.min(...rects.map((r) => r.y), 0), y1 = Math.max(...rects.map((r) => r.y + r.h), 1);
  const height = house.levels.reduce((s, l) => s + l.height, 0);
  const center = [((x0 + x1) / 2) * M, (height / 2) * M, ((y0 + y1) / 2) * M];
  const radius = Math.max(2, (Math.hypot(x1 - x0, y1 - y0, height) / 2) * M);

  // Suelo, terreno y calle
  const plane = (w, d, color, y, cx, cz) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), std(color));
    m.rotation.x = -Math.PI / 2;
    m.position.set(cx, y, cz);
    m.receiveShadow = true;
    return m;
  };
  const slope = house.lot?.slope ?? null;
  if (!slope) root.add(plane(600, 600, '#dfe3d6', -0.03, center[0], center[2]));
  if (house.lot) {
    const l = house.lot;
    if (slope) root.add(slopedLot(l, slope, center, std));
    else root.add(plane(l.w * M, l.h * M, '#c9deb0', -0.02, (l.x + l.w / 2) * M, (l.y + l.h / 2) * M));
    const road = 3;
    const bar = { N: [l.w * M, road, (l.x + l.w / 2) * M, l.y * M - road / 2], S: [l.w * M, road, (l.x + l.w / 2) * M, (l.y + l.h) * M + road / 2], E: [road, l.h * M, (l.x + l.w) * M + road / 2, (l.y + l.h / 2) * M], W: [road, l.h * M, l.x * M - road / 2, (l.y + l.h / 2) * M] }[l.street];
    root.add(plane(bar[0], bar[1], '#8d8b87', -0.02, bar[2], bar[3]));
  }

  const roof = cut ? new THREE.Group() : roofGroup(house, mat);
  if (!cut) {
    // Losa/cielorraso sobre el último nivel: sin esto se vería el techo desde adentro. Se oculta junto con el techo.
    const last = house.levels.length - 1;
    const ztop = elevationOf(house, last) + house.levels[last].height;
    for (const r of per[last].footprint) {
      const m = boxMesh({ x0: r.x, y0: r.y, x1: r.x + r.w, y1: r.y + r.h, z0: ztop - SLAB, z1: ztop }, std('#f1ebdd'));
      m.castShadow = m.receiveShadow = true;
      roof.add(m);
    }
  }
  root.add(roof);

  // Luz: cielo/suelo + sol con sombras
  const hemi = new THREE.HemisphereLight('#dfeaf5', '#9a9486', 1.7);
  const sun = new THREE.DirectionalLight('#fff4e0', 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const span = radius * 1.4;
  Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 0.5, far: radius * 8 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  sun.target.position.fromArray(center);
  root.add(hemi, sun, sun.target);
  const setSunTime = (t) => {
    const d = sunDirection(t);
    sun.position.set(center[0] + d.x * radius * 3, center[1] + d.y * radius * 3, center[2] + d.z * radius * 3);
    sun.intensity = 0.5 + 2.4 * d.y;
    sun.shadow.camera.updateProjectionMatrix();
  };
  setSunTime(0.5);

  const dispose = () => root.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
  return { root, roof, center, radius, sun, hemi, setSunTime, dispose };
}
