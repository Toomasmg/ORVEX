// Generador de casas por programa (sin IA): a partir de cuántos dormitorios y baños se quieren y del terreno, arma una
// planta de un nivel con dos franjas: la de día (estar, comedor y cocina) del lado de la calle, y la de noche
// (dormitorios y baños) al fondo, con puertas, ventanas, nombres y techo. Siempre devuelve lo mismo para los mismos datos.
// Con dos plantas: abajo el estar, los servicios y un hall con la escalera; arriba los dormitorios alrededor del hall.
// Todo en cm. Se calcula en un sistema propio (u a lo ancho del frente, v desde la calle hacia el fondo) y se pasa al plano.
import { newHouse, newLevel, addWall, addStair, placeOpening, nextId, isHoriz, THICK } from './model.js';
import { sanitizeLot, SETBACK_EXAMPLE } from '../site/model.js';
import { setRoof } from '../roof/model.js';

/** @type {Record<string, [number, number]>} */
export const LIMITS = { bedrooms: [1, 5], bathrooms: [1, 3], lotW: [600, 5000], lotH: [800, 8000] };

const EXT = THICK.exterior, INT = THICK.interior;
const BEDROOM = { master: 340, other: 300, min: 260 }; // anchos entre ejes
const BATH_W = 220, BATH_MIN = 180;
const DAY = { depth: 470, min: 360, minWidth: 500 };
const NIGHT = { depth: 380, min: 300 };

const clamp = (v, [lo, hi]) => Math.min(hi, Math.max(lo, Math.round(Number(v)) || lo));

/** Programas típicos para empezar (plantillas). */
export const TEMPLATES = [
  { id: 'estudio', name: 'Casa chica (1 dormitorio)', bedrooms: 1, bathrooms: 1, openKitchen: true, lotW: 800, lotH: 2000 },
  { id: 'dos', name: 'Casa de 2 dormitorios', bedrooms: 2, bathrooms: 1, openKitchen: true, lotW: 1000, lotH: 2500 },
  { id: 'tres', name: 'Casa de 3 dormitorios', bedrooms: 3, bathrooms: 2, openKitchen: false, lotW: 1200, lotH: 3000 },
  { id: 'cuatro', name: 'Casa de 4 dormitorios', bedrooms: 4, bathrooms: 2, openKitchen: false, lotW: 1800, lotH: 3500 },
  { id: 'duplex', name: 'Casa de 2 plantas (3 dormitorios)', bedrooms: 3, bathrooms: 2, openKitchen: false, lotW: 1000, lotH: 2500, levels: 2 },
];

/** Normaliza los datos del asistente (ignora lo que no sirve). */
export function sanitizeProgram(raw) {
  const street = ['N', 'S', 'E', 'W'].includes(raw?.street) ? raw.street : 'S';
  const sb = raw?.setbacks ?? {};
  const setback = (k) => Math.min(1000, Math.max(0, Math.round(Number(sb[k] ?? SETBACK_EXAMPLE[k]))) || 0);
  return {
    levels: Number(raw?.levels) === 2 ? 2 : 1,
    bedrooms: clamp(raw?.bedrooms ?? 2, LIMITS.bedrooms),
    bathrooms: clamp(raw?.bathrooms ?? 1, LIMITS.bathrooms),
    openKitchen: raw?.openKitchen !== false,
    lotW: clamp(raw?.lotW ?? 1000, LIMITS.lotW),
    lotH: clamp(raw?.lotH ?? 2500, LIMITS.lotH),
    street,
    setbacks: { front: setback('front'), back: setback('back'), left: setback('left'), right: setback('right') },
  };
}

// Orden de los ambientes de la franja de noche: dormitorio principal, su baño, los otros dormitorios, baños que sobran.
function nightRooms(bedrooms, bathrooms) {
  const rooms = [{ kind: 'bed', name: 'Dormitorio principal', w: BEDROOM.master }];
  if (bathrooms > 0) rooms.push({ kind: 'bath', name: 'Baño', w: BATH_W });
  for (let i = 2; i <= bedrooms; i++) rooms.push({ kind: 'bed', name: `Dormitorio ${i}`, w: BEDROOM.other });
  for (let i = 2; i <= bathrooms; i++) rooms.push({ kind: 'bath', name: `Baño ${i}`, w: BATH_W });
  return rooms;
}

/**
 * @param {object} raw  programa (ver sanitizeProgram)
 * @returns {{ house: any, warnings: string[], program: any, size: { w: number, d: number }, coveredM2: number }}
 */
export function generateHouse(raw) {
  const p = sanitizeProgram(raw);
  const warnings = [];
  const house = newHouse();
  const level = house.levels[0];
  level.name = 'Planta baja';

  // Terreno y zona donde se puede construir (retiros), en el plano: el lote arranca en (0, 0).
  house.lot = sanitizeLot({ x: 0, y: 0, w: p.lotW, h: p.lotH, street: p.street, setbacks: p.setbacks });
  const sb = p.setbacks;
  const alongStreet = p.street === 'N' || p.street === 'S';
  const frontage = alongStreet ? p.lotW : p.lotH, depthMax = alongStreet ? p.lotH : p.lotW;
  const avail = { w: frontage - sb.left - sb.right, d: depthMax - sb.front - sb.back };
  if (p.levels === 2) return twoStory(p, house, avail, warnings);

  // Anchos de la franja de noche: lo que se prefiere si entra y, si no, se achica hasta un mínimo habitable.
  const rooms = nightRooms(p.bedrooms, p.bathrooms);
  const pref = rooms.map((r) => r.w), min = rooms.map((r) => (r.kind === 'bed' ? BEDROOM.min : BATH_MIN));
  const sumPref = pref.reduce((a, b) => a + b, 0), sumMin = min.reduce((a, b) => a + b, 0);
  const wantW = Math.max(DAY.minWidth + EXT, sumPref + EXT);
  let W = Math.min(wantW, avail.w);
  if (W < sumMin + EXT) {
    warnings.push('El frente del terreno es muy angosto para tantos ambientes: probá con menos dormitorios o un terreno más ancho.');
    W = sumMin + EXT; // se pasa del frente: queda avisado
  }
  if (W < DAY.minWidth + EXT) { warnings.push('La casa queda con un frente muy chico.'); }
  const t = sumPref > sumMin ? Math.min(1, Math.max(0, (W - EXT - sumMin) / (sumPref - sumMin))) : 1;
  rooms.forEach((r, i) => { r.w = Math.round((min[i] + t * (pref[i] - min[i])) / 5) * 5; });
  let dDay = DAY.depth, dNight = NIGHT.depth;
  if (dDay + dNight + EXT > avail.d) {
    dDay = Math.max(DAY.min, avail.d - NIGHT.depth - EXT);
    if (dDay + dNight + EXT > avail.d) dNight = Math.max(NIGHT.min, avail.d - dDay - EXT);
    if (dDay + dNight + EXT > avail.d) warnings.push('El terreno es poco profundo: la casa no entra con los retiros. Reducí los retiros o el programa.');
  }
  const innerW = W - EXT;
  const extra = innerW - rooms.reduce((s, r) => s + r.w, 0); // lo que sobra (o falta por el redondeo) va a los dormitorios
  if (extra !== 0 && extra > -20) {
    const beds = rooms.filter((r) => r.kind === 'bed');
    const each = Math.floor(extra / beds.length / 5) * 5;
    for (const r of beds) r.w += each;
    rooms.filter((r) => r.kind === 'bed')[0].w += extra - each * beds.length; // el resto, al principal
  }
  const D = dDay + dNight + EXT;

  // Pasaje del sistema (u, v) al plano según de qué lado está la calle. La casa va pegada al frente, centrada.
  const B = { x: sb.left, y: sb.front, w: avail.w, d: avail.d };
  const bx = alongStreet ? (p.street === 'S' ? sb.left : sb.right) : (p.street === 'E' ? sb.back : sb.front);
  void B; void bx;
  const left = { S: sb.left, N: sb.right, E: sb.left, W: sb.right }[p.street]; // retiro que queda del lado donde u = 0
  const u0 = left + Math.max(0, Math.round((avail.w - W) / 2 / 10) * 10); // centrada en el frente
  const toPlan = (u, v) => {
    const uu = u0 + u;
    switch (p.street) {
      case 'S': return [uu, p.lotH - sb.front - v];
      case 'N': return [p.lotW - uu, sb.front + v];
      case 'E': return [p.lotW - sb.front - v, p.lotH - uu];
      default: return [sb.front + v, uu]; // W
    }
  };
  const wall = (u1, v1, u2, v2, thick) => addWall(house, level, { x1: toPlan(u1, v1)[0], y1: toPlan(u1, v1)[1], x2: toPlan(u2, v2)[0], y2: toPlan(u2, v2)[1], thick });
  // Pone una abertura en el muro que pasa por el punto (u, v), a lo largo del eje del muro.
  const open = (u, v, type, width = null) => {
    const [x, y] = toPlan(u, v);
    const w = level.walls.find((q) => (isHoriz(q) ? Math.abs(q.y1 - y) < 1 && x > q.x1 + 5 && x < q.x2 - 5 : Math.abs(q.x1 - x) < 1 && y > q.y1 + 5 && y < q.y2 - 5));
    return w ? placeOpening(house, level, w.id, isHoriz(w) ? x : y, type, width) : null;
  };
  const label = (u, v, text) => { const [x, y] = toPlan(u, v); level.labels.push({ id: nextId(house, 't'), x: Math.round(x), y: Math.round(y), text }); };

  const e = EXT / 2;
  const v0 = e, vS = e + dDay, v1 = e + dDay + dNight; // frente, tabique que separa día y noche, fondo (ejes)
  const uL = e, uR = W - e;
  // Perímetro (30 cm) y tabique entre franjas (15 cm).
  wall(uL, v0, uR, v0, EXT); wall(uR, v0, uR, v1, EXT); wall(uL, v1, uR, v1, EXT); wall(uL, v0, uL, v1, EXT);
  wall(uL, vS, uR, vS, INT);
  // Franja de noche: tabiques entre ambientes, puerta al estar y ventana al fondo.
  let u = uL;
  rooms.forEach((r, i) => {
    const mid = u + r.w / 2;
    if (i) wall(u, vS, u, v1, INT);
    open(mid, vS, 'door', r.kind === 'bath' ? 70 : 80);
    open(mid, v1, 'window', r.kind === 'bath' ? 60 : 120);
    label(mid, (vS + v1) / 2, r.name);
    u += r.w;
  });
  // Franja de día: estar-comedor y cocina (juntos o separados), entrada por el frente y ventanas.
  const kitchenW = 300;
  if (!p.openKitchen) {
    wall(uR - kitchenW, v0, uR - kitchenW, vS, INT);
    open(uR - kitchenW, (v0 + vS) / 2, 'door', 80);
    label(uR - kitchenW / 2, (v0 + vS) / 2, 'Cocina');
    open(uR - kitchenW / 2, v0, 'window', 120);
    label((uL + uR - kitchenW) / 2, (v0 + vS) / 2, 'Estar - comedor');
    open(Math.min(uL + 150, uR - kitchenW - 100), v0, 'door'); // entrada
    open((uL + uR - kitchenW) / 2 + 150, v0, 'window', 160);
  } else {
    label((uL + uR) / 2, (v0 + vS) / 2, 'Estar - comedor - cocina');
    open(uL + 150, v0, 'door'); // entrada
    open(uR - 220, v0, 'window', 160);
  }
  open(uL, (v0 + vS) / 2, 'window', 120);
  open(uR, (v0 + vS) / 2, 'window', 120);

  setRoof(house, { type: 'gable', pitch: 30, overhang: 40 });
  const area = (W * D) / 10000;
  if (house.lot) {
    const lotArea = (p.lotW * p.lotH) / 10000;
    if (area / lotArea > 0.6) warnings.push('La casa ocupa más del 60 % del terreno: revisá el FOS que permite tu municipio.');
  }
  return { house, warnings, program: p, size: { w: W, d: D }, coveredM2: Math.round(area * 10) / 10 };
}

/* ---------- Dos plantas ---------- */

const HALL_AX = 200; // franja del hall entre ejes: escalera de 90 cm contra un muro y paso de ~95 cm al lado
const STAIR_ZONE = 300; // largo de la escalera (270) más el arranque: ahí arriba no hay dormitorios, queda un estar abierto al hall
const BAND = { front: 400, back: 360, min: 300 };
const SERVICE = { lav: 200, toilet: 160, kitchen: 300, study: 240 };

// Pasaje (u, v) → plano y constructores de muros, aberturas, nombres y escaleras sobre un nivel.
function frameOf(house, p, avail, W) {
  const sb = p.setbacks;
  const left = { S: sb.left, N: sb.right, E: sb.left, W: sb.right }[p.street];
  const u0 = left + Math.max(0, Math.round((avail.w - W) / 2 / 10) * 10);
  const toPlan = (u, v) => {
    const uu = u0 + u;
    switch (p.street) {
      case 'S': return [uu, p.lotH - sb.front - v];
      case 'N': return [p.lotW - uu, sb.front + v];
      case 'E': return [p.lotW - sb.front - v, p.lotH - uu];
      default: return [sb.front + v, uu];
    }
  };
  return {
    wall: (level, u1, v1, u2, v2, thick) => addWall(house, level, { x1: toPlan(u1, v1)[0], y1: toPlan(u1, v1)[1], x2: toPlan(u2, v2)[0], y2: toPlan(u2, v2)[1], thick }),
    open: (level, u, v, type, width = null) => {
      const [x, y] = toPlan(u, v);
      const w = level.walls.find((q) => (isHoriz(q) ? Math.abs(q.y1 - y) < 1 && x > q.x1 + 5 && x < q.x2 - 5 : Math.abs(q.x1 - x) < 1 && y > q.y1 + 5 && y < q.y2 - 5));
      return w ? placeOpening(house, level, w.id, isHoriz(w) ? x : y, type, width) : null;
    },
    label: (level, u, v, text) => { const [x, y] = toPlan(u, v); level.labels.push({ id: nextId(house, 't'), x: Math.round(x), y: Math.round(y), text }); },
    // Escalera en el rectángulo (ua..ub, va..vb), subiendo hacia u decreciente.
    stair: (level, ua, va, ub, vb) => {
      const [ax, ay] = toPlan(ua, va), [bx, by] = toPlan(ub, vb);
      const [dx, dy] = (([x1, y1], [x2, y2]) => [x2 - x1, y2 - y1])(toPlan(1, 0), toPlan(0, 0)); // sentido de subida en el plano
      const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'E' : 'W') : (dy > 0 ? 'S' : 'N');
      return addStair(house, level, { x: Math.min(ax, bx), y: Math.min(ay, by), w: Math.abs(bx - ax), h: Math.abs(by - ay), dir });
    },
  };
}

// Reparte los ambientes de una franja para que sumen `inner` cm (entre ejes): achica hasta el mínimo y lo que sobra va a los dormitorios.
function fitStrip(rooms, inner) {
  const pref = rooms.map((r) => r.pref), min = rooms.map((r) => r.min);
  const sp = pref.reduce((a, b) => a + b, 0), sm = min.reduce((a, b) => a + b, 0);
  const t = sp > sm ? Math.min(1, Math.max(0, (inner - sm) / (sp - sm))) : 1;
  rooms.forEach((r, i) => { r.w = Math.round((min[i] + t * (pref[i] - min[i])) / 5) * 5; });
  const extra = inner - rooms.reduce((s, r) => s + r.w, 0);
  const takers = rooms.filter((r) => r.kind === 'bed' || r.kind === 'study' || r.kind === 'lav');
  const to = takers.length ? takers : rooms;
  const each = Math.floor(extra / to.length / 5) * 5;
  for (const r of to) r.w += each;
  if (to.length) to[0].w += extra - each * to.length;
}

function twoStory(p, house, avail, warnings) {
  const pb = house.levels[0];
  // Dormitorios y baños arriba, en dos franjas (frente y fondo) a los lados del hall. La del frente arranca después del estar abierto.
  const night = nightRooms(p.bedrooms, p.bathrooms).map((r) => ({ ...r, pref: r.w, min: r.kind === 'bed' ? BEDROOM.min : BATH_MIN }));
  const front = [], back = [];
  const sum = (list) => list.reduce((s, r) => s + r.pref, 0);
  for (const r of night) (STAIR_ZONE + sum(front) <= sum(back) ? front : back).push(r);
  const services = [{ kind: 'lav', name: 'Lavadero', pref: SERVICE.lav, min: 160 }, { kind: 'bath', name: 'Toilette', pref: SERVICE.toilet, min: 120 }];
  if (!p.openKitchen) services.push({ kind: 'kitchen', name: 'Cocina', pref: SERVICE.kitchen, min: 250 });
  const need = Math.max(STAIR_ZONE + sum(front), sum(back), sum(services), DAY.minWidth) + EXT;
  const minNeed = Math.max(STAIR_ZONE + front.reduce((s, r) => s + r.min, 0), back.reduce((s, r) => s + r.min, 0), services.reduce((s, r) => s + r.min, 0), DAY.minWidth) + EXT;
  let W = Math.min(need, avail.w);
  if (W < minNeed) { warnings.push('El frente del terreno es muy angosto para tantos ambientes: probá con menos dormitorios o un terreno más ancho.'); W = minNeed; }
  const inner = W - EXT;
  if (inner - sum(services) >= SERVICE.study) services.unshift({ kind: 'study', name: 'Estudio', pref: inner - sum(services), min: SERVICE.study });
  if (front.length) fitStrip(front, inner - STAIR_ZONE);
  fitStrip(back, inner);
  fitStrip(services, inner);

  let dF = BAND.front, dB = BAND.back;
  const depth = () => dF + HALL_AX + dB + EXT;
  if (depth() > avail.d) {
    dF = Math.max(BAND.min, dF - (depth() - avail.d)); dB = Math.max(BAND.min, dB - Math.max(0, depth() - avail.d));
    if (depth() > avail.d) warnings.push('El terreno es poco profundo: la casa no entra con los retiros. Reducí los retiros o el programa.');
  }
  const D = depth();
  const f = frameOf(house, p, avail, W);
  const e = EXT / 2, uL = e, uR = W - e;
  const v0 = e, vA = e + dF, vB = vA + HALL_AX, v1 = vB + dB;
  const pa = newLevel(house, 'Planta alta');
  house.levels.push(pa);

  // Las dos plantas: perímetro y los dos muros del hall (arriba, el del frente no cubre el estar abierto junto a la escalera).
  for (const lvl of [pb, pa]) {
    f.wall(lvl, uL, v0, uR, v0, EXT); f.wall(lvl, uR, v0, uR, v1, EXT); f.wall(lvl, uL, v1, uR, v1, EXT); f.wall(lvl, uL, v0, uL, v1, EXT);
    f.wall(lvl, uL, vB, uR, vB, INT);
  }
  f.wall(pb, uL, vA, uR, vA, INT);
  f.wall(pa, uL + STAIR_ZONE, vA, uR, vA, INT);
  f.wall(pa, uL + STAIR_ZONE, v0, uL + STAIR_ZONE, vA, INT);

  // Escalera contra el muro del frente del hall, al principio; sube hacia el costado (llega al estar abierto de arriba).
  f.stair(pb, uL + INT / 2 + 15, vA + INT / 2, uL + INT / 2 + 15 + 270, vA + INT / 2 + 90);
  f.label(pb, (uL + STAIR_ZONE + uR) / 2, (vA + vB) / 2, 'Hall');

  // Planta baja: estar al frente (con la entrada), servicios al fondo, todos abren al hall.
  if (p.openKitchen) f.label(pb, (uL + uR) / 2, (v0 + vA) / 2, 'Estar - comedor - cocina');
  else f.label(pb, (uL + uR) / 2, (v0 + vA) / 2, 'Estar - comedor');
  f.open(pb, uR - 150, v0, 'door'); // entrada
  f.open(pb, (uL + uR) / 2 - 60, v0, 'window', 180);
  f.open(pb, uL, (v0 + vA) / 2, 'window', 120);
  f.open(pb, Math.max(uL + STAIR_ZONE + 70, uR - 160), vA, 'door', 120); // pase del estar al hall, lejos de la escalera
  let u = uL;
  services.forEach((r, i) => {
    const mid = u + r.w / 2;
    if (i) f.wall(pb, u, vB, u, v1, INT);
    f.open(pb, mid, vB, 'door', r.kind === 'bath' ? 70 : 80);
    f.open(pb, mid, v1, 'window', r.kind === 'bath' ? 60 : r.kind === 'study' ? 120 : 100);
    f.label(pb, mid, (vB + v1) / 2, r.name);
    u += r.w;
  });

  // Planta alta: estar abierto sobre la escalera, dormitorios y baños a los dos lados del hall.
  f.label(pa, uL + STAIR_ZONE / 2, (v0 + vA) / 2, 'Estar de planta alta');
  f.open(pa, uL + STAIR_ZONE / 2, v0, 'window', 120);
  u = uL + STAIR_ZONE;
  front.forEach((r, i) => {
    const mid = u + r.w / 2;
    if (i) f.wall(pa, u, v0, u, vA, INT);
    f.open(pa, mid, vA, 'door', r.kind === 'bath' ? 70 : 80);
    f.open(pa, mid, v0, 'window', r.kind === 'bath' ? 60 : 120);
    f.label(pa, mid, (v0 + vA) / 2, r.name);
    u += r.w;
  });
  u = uL;
  back.forEach((r, i) => {
    const mid = u + r.w / 2;
    if (i) f.wall(pa, u, vB, u, v1, INT);
    f.open(pa, mid, vB, 'door', r.kind === 'bath' ? 70 : 80);
    f.open(pa, mid, v1, 'window', r.kind === 'bath' ? 60 : 120);
    f.label(pa, mid, (vB + v1) / 2, r.name);
    u += r.w;
  });

  setRoof(house, { type: 'gable', pitch: 30, overhang: 40 });
  const area = (W * D) / 10000;
  const lotArea = (p.lotW * p.lotH) / 10000;
  if (area / lotArea > 0.6) warnings.push('La casa ocupa más del 60 % del terreno: revisá el FOS que permite tu municipio.');
  return { house, warnings, program: p, size: { w: W, d: D }, coveredM2: Math.round(area * 2 * 10) / 10 };
}
