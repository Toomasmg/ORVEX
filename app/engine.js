// Motor de distribución. Todo en cm. Origen arriba a la izquierda; x → derecha, y → abajo.
// Paredes: N arriba, E derecha, S abajo, W izquierda (vista en planta).
// Un mueble "apoyado en la pared W" tiene el respaldo contra W y mira hacia E.
import { PIECES, USES } from './catalog.js';

const OPP = { N: 'S', S: 'N', E: 'W', W: 'E' };
const WALLS = ['N', 'E', 'S', 'W'];
const STEP = 10;
const SIDE = 55; // espacio lateral deseable junto a la cama
const CHAIR = 45;
const PULL = 65; // espacio para correr las sillas

export const WALL_NAME = { N: 'de arriba', E: 'de la derecha', S: 'de abajo', W: 'de la izquierda' };

function mulberry32(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const overlap = (a, b) =>
  a.x < b.x + b.w - 0.5 && a.x + a.w > b.x + 0.5 && a.y < b.y + b.h - 0.5 && a.y + a.h > b.y + 0.5;
export const inside = (r, room) =>
  r.x >= -0.5 && r.y >= -0.5 && r.x + r.w <= room.w + 0.5 && r.y + r.h <= room.l + 0.5;

const P = (id) => ({ id, ...PIECES[id] });
const wallLen = (wall, room) => (wall === 'N' || wall === 'S' ? room.w : room.l);
const along = (c) => (c.wall === 'N' || c.wall === 'S' ? c.cx : c.cy);

export function openingRect(room, o, depth) {
  const { wall, pos, width } = o;
  switch (wall) {
    case 'N': return { x: pos, y: 0, w: width, h: depth };
    case 'S': return { x: pos, y: room.l - depth, w: width, h: depth };
    case 'W': return { x: 0, y: pos, w: depth, h: width };
    default: return { x: room.w - depth, y: pos, w: depth, h: width };
  }
}

function place(piece, cx, cy, facing) {
  const vertical = facing === 'E' || facing === 'W';
  const bw = vertical ? piece.d : piece.w;
  const bh = vertical ? piece.w : piece.d;
  const body = { x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh };
  const fl = piece.front || 0;
  const front =
    facing === 'S' ? { x: body.x, y: body.y + bh, w: bw, h: fl }
    : facing === 'N' ? { x: body.x, y: body.y - fl, w: bw, h: fl }
    : facing === 'E' ? { x: body.x + bw, y: body.y, w: fl, h: bh }
    : { x: body.x - fl, y: body.y, w: fl, h: bh };
  return { piece, body, front, facing, cx, cy };
}

function wallAnchor(piece, wall, t, room) {
  const d = piece.d;
  switch (wall) {
    case 'N': return place(piece, t, d / 2, 'S');
    case 'S': return place(piece, t, room.l - d / 2, 'N');
    case 'W': return place(piece, d / 2, t, 'E');
    default: return place(piece, room.w - d / 2, t, 'W');
  }
}

function chairsFor(body, n, horizontal) {
  const per = n / 2;
  const out = [];
  for (let side = 0; side < 2; side++) {
    for (let i = 0; i < per; i++) {
      if (horizontal) {
        out.push({
          x: body.x + ((i + 0.5) * body.w) / per - CHAIR / 2,
          y: side === 0 ? body.y - CHAIR + 8 : body.y + body.h - 8,
          w: CHAIR, h: CHAIR,
        });
      } else {
        out.push({
          x: side === 0 ? body.x - CHAIR + 8 : body.x + body.w - 8,
          y: body.y + ((i + 0.5) * body.h) / per - CHAIR / 2,
          w: CHAIR, h: CHAIR,
        });
      }
    }
  }
  return out;
}

function hardOk(c, S) {
  const { room, doorZones, winStrips } = S;
  const piece = c.piece;
  if (!inside(c.body, room)) return false;
  if (doorZones.some((z) => overlap(c.body, z))) return false;
  if (piece.tall && winStrips.some((z) => overlap(c.body, z))) return false;
  if (piece.front > 0 && !inside(c.front, room)) return false;
  if (c.chairs) {
    for (const ch of c.chairs) {
      if (!inside(ch, room) || doorZones.some((z) => overlap(ch, z))) return false;
    }
  }
  for (const p of S.placed) {
    if (overlap(c.body, p.body)) return false;
    if (p.chairs && p.chairs.some((ch) => overlap(c.body, ch))) return false;
    if (c.chairs && c.chairs.some((ch) => overlap(ch, p.body))) return false;
    if (p.zone && overlap(c.body, p.zone)) return false;
    if (c.zone && overlap(c.zone, p.body)) return false;
    if (p.piece.front > 0 && overlap(c.body, p.front) && !(p.piece.allow || []).includes(piece.id)) return false;
    if (piece.front > 0 && overlap(c.front, p.body) && !(piece.allow || []).includes(p.piece.id)) return false;
  }
  return true;
}

function baseWallScore(c, S) {
  const piece = c.piece;
  const len = wallLen(c.wall, S.room);
  const pref = piece.pref || {};
  let s = 0;
  const gap = Math.min(c.t - piece.w / 2, len - c.t - piece.w / 2);
  if (gap <= 5) s += pref.corner || 0;
  else if (gap < 30) s -= 14; // rinconcito inútil
  const onWin = S.winStrips.some((z) => overlap(c.body, z));
  if (onWin) s += (pref.win || 0) * 25;
  if (pref.center) s -= Math.abs(c.t - len / 2) / 6;
  return s;
}

function makeSolver(cfg, seedIdx) {
  const rand = mulberry32(seedIdx * 7919 + 17);
  const room = cfg.room;
  const doors = cfg.openings.filter((o) => o.type === 'door');
  const wins = cfg.openings.filter((o) => o.type === 'window');
  const S = {
    cfg, room, rand, placed: [], warnings: [], score: 0, missing: 0, title: 'Propuesta', extra: {},
    doors, wins,
    doorZones: doors.map((o) => openingRect(room, o, o.width)),
    winStrips: wins.map((o) => openingRect(room, o, 25)),
    winsOn: (w) => wins.filter((o) => o.wall === w).length,
    doorsOn: (w) => doors.filter((o) => o.wall === w).length,
  };

  S.wallCands = (id, scoreFn) => {
    const piece = P(id);
    const out = [];
    for (const wall of WALLS) {
      const len = wallLen(wall, room);
      const half = piece.w / 2;
      if (len < piece.w) continue;
      const ts = [];
      for (let t = half; t <= len - half + 0.01; t += STEP) ts.push(t);
      ts.push(len - half);
      for (const t of ts) {
        const c = { ...wallAnchor(piece, wall, t, room), wall, t, key: wall };
        if (!hardOk(c, S)) continue;
        const extra = scoreFn ? scoreFn(c) : 0;
        if (!Number.isFinite(extra)) continue;
        c.score = baseWallScore(c, S) + extra;
        out.push(c);
      }
    }
    return out;
  };

  S.pick = (cands) => {
    if (!cands.length) return null;
    const best = new Map();
    for (const c of cands) {
      const prev = best.get(c.key);
      if (!prev || prev.score < c.score) best.set(c.key, c);
    }
    const list = [...best.values()];
    if (seedIdx === 0) return list.sort((a, b) => b.score - a.score)[0];
    return list
      .map((c) => ({ c, s: c.score + rand() * 40 }))
      .sort((a, b) => b.s - a.s)[0].c;
  };

  S.put = (id, cands, { required = false, quiet = false } = {}) => {
    const c = S.pick(cands);
    const name = PIECES[id].name;
    if (!c) {
      if (required) {
        S.missing++;
        S.warnings.push(`No entra: ${name}. El ambiente es muy chico o las aberturas lo impiden.`);
      } else if (!quiet) {
        S.warnings.push(`No hay lugar libre para: ${name.toLowerCase()}. Lo dejamos afuera.`);
      }
      return null;
    }
    S.placed.push(c);
    S.score += c.score;
    return c;
  };

  return S;
}

function frontOf(S, anchor, id, gaps) {
  const piece = P(id);
  const f = anchor.facing;
  const edge = f === 'S' ? anchor.body.y + anchor.body.h
    : f === 'N' ? anchor.body.y
    : f === 'E' ? anchor.body.x + anchor.body.w
    : anchor.body.x;
  const out = [];
  for (const g of gaps) {
    const dc = g + piece.d / 2;
    const cx = f === 'E' ? edge + dc : f === 'W' ? edge - dc : anchor.cx;
    const cy = f === 'S' ? edge + dc : f === 'N' ? edge - dc : anchor.cy;
    const c = { ...place(piece, cx, cy, f), key: String(g) };
    if (!hardOk(c, S)) continue;
    c.score = -Math.abs(g - 40);
    out.push(c);
  }
  return out;
}

function sidesFree(c, S) {
  const b = c.body;
  const sides = c.wall === 'N' || c.wall === 'S'
    ? [{ x: b.x - SIDE, y: b.y, w: SIDE, h: b.h }, { x: b.x + b.w, y: b.y, w: SIDE, h: b.h }]
    : [{ x: b.x, y: b.y - SIDE, w: b.w, h: SIDE }, { x: b.x, y: b.y + b.h, w: b.w, h: SIDE }];
  return sides.filter((r) => inside(r, S.room) && !S.placed.some((p) => overlap(r, p.body))).length;
}

const has = (cfg, id) => cfg.extras.includes(id);

function programLiving(cfg, S) {
  const { room } = S;
  const rack = S.put('rackTv', S.wallCands('rackTv', (c) => {
    const len = wallLen(c.wall, room);
    return len / 12 - S.winsOn(c.wall) * 30 - S.doorsOn(c.wall) * 25 - Math.abs(c.t - len / 2) / 5;
  }), { required: true });
  if (rack) S.title = `TV en la pared ${WALL_NAME[rack.wall]}`;

  const sofa = S.put(cfg.main, S.wallCands(cfg.main, (c) => {
    if (!rack) return 0;
    if (c.wall === rack.wall) return -Infinity;
    if (c.wall !== OPP[rack.wall]) return -10;
    const dist = (c.wall === 'N' || c.wall === 'S' ? room.l : room.w) - rack.piece.d - c.piece.d;
    let s = 80 - Math.abs(along(c) - along(rack)) / 6;
    s += dist >= 200 && dist <= 380 ? 25 : dist < 200 ? -(200 - dist) / 2 : -(dist - 380) / 6;
    return s;
  }), { required: true });

  if (rack && sofa && sofa.wall === OPP[rack.wall]) {
    const dist = (sofa.wall === 'N' || sofa.wall === 'S' ? room.l : room.w) - rack.piece.d - sofa.piece.d;
    S.extra.tvDist = dist;
    if (dist < 180) S.warnings.push(`El sofá queda a ${(dist / 100).toFixed(2).replace('.', ',')} m del TV: es poco (ideal 2 a 3,5 m).`);
    else if (dist > 400) S.warnings.push(`El sofá queda a ${(dist / 100).toFixed(2).replace('.', ',')} m del TV: es mucho (ideal 2 a 3,5 m).`);
  } else if (rack && sofa) {
    S.warnings.push('El sofá no queda enfrentado al TV (el ambiente no lo permite). Verificá el ángulo de visión.');
  }

  let ratona = null;
  if (sofa) {
    ratona = S.put('mesaRatona', frontOf(S, sofa, 'mesaRatona', [40, 35, 45, 30, 25, 50]), { quiet: true });
    if (!ratona) S.warnings.push('No entra la mesa ratona sin tapar el paso; probá con una mesa auxiliar chica.');
  }
  if (has(cfg, 'sillon')) {
    S.put('sillon', S.wallCands('sillon', (c) => {
      const ref = ratona || sofa;
      if (!ref) return 0;
      return -Math.hypot(c.cx - ref.cx, c.cy - ref.cy) / 8;
    }));
  }
  if (has(cfg, 'biblioteca')) S.put('biblioteca', S.wallCands('biblioteca'));
}

function programDormitorio(cfg, S) {
  const { room } = S;
  const doorWalls = new Set(S.doors.map((o) => o.wall));
  const bed = S.put(cfg.main, S.wallCands(cfg.main, (c) => {
    const free = sidesFree(c, S);
    if (free === 0) return -Infinity;
    let s = 30 * free;
    if (S.winStrips.some((z) => overlap(c.body, z))) s -= 20;
    if (doorWalls.has(c.wall)) s -= 15;
    if (doorWalls.has(OPP[c.wall])) s += 12;
    return s;
  }), { required: true });
  if (bed) S.title = `Cabecera en la pared ${WALL_NAME[bed.wall]}`;

  if (bed && has(cfg, 'mesaLuz')) {
    const mesa = P('mesaLuz');
    const order = S.rand() < 0.5 ? [-1, 1] : [1, -1];
    let n = 0;
    for (const dir of order) {
      const t = bed.t + dir * (bed.piece.w / 2 + 3 + mesa.w / 2);
      const c = { ...wallAnchor(mesa, bed.wall, t, room), wall: bed.wall, t, key: String(dir), score: 5 };
      if (hardOk(c, S)) { S.placed.push(c); S.score += 5; n++; }
    }
    if (n === 0) S.warnings.push('No entran mesas de luz junto a la cama.');
    else if (n === 1) S.warnings.push('Solo entra una mesa de luz junto a la cama.');
  }
  if (has(cfg, 'placard')) {
    S.put('placard', S.wallCands('placard', (c) => wallLen(c.wall, room) / 20 - S.doorsOn(c.wall) * 6));
  }
  if (has(cfg, 'escritorio')) S.put('escritorio', S.wallCands('escritorio'));
  if (has(cfg, 'comoda')) S.put('comoda', S.wallCands('comoda'));
}

function programOficina(cfg, S) {
  const { room } = S;
  const desk = S.put(cfg.main, S.wallCands(cfg.main, (c) => {
    const len = wallLen(c.wall, room);
    return -Math.abs(c.t - len / 2) / 12 - S.doorsOn(c.wall) * 8;
  }), { required: true });
  if (desk) S.title = `Escritorio en la pared ${WALL_NAME[desk.wall]}`;
  if (has(cfg, 'biblioteca')) S.put('biblioteca', S.wallCands('biblioteca'));
  if (has(cfg, 'archivero')) S.put('archivero', S.wallCands('archivero'));
  if (has(cfg, 'sillon')) S.put('sillon', S.wallCands('sillon'));
}

function programComedor(cfg, S) {
  const { room } = S;
  const piece = P(cfg.main);
  const cands = [];
  for (const horizontal of [true, false]) {
    const facing = horizontal ? 'S' : 'E';
    for (let cx = 0; cx <= room.w; cx += STEP) {
      for (let cy = 0; cy <= room.l; cy += STEP) {
        const c = place(piece, cx, cy, facing);
        c.chairs = chairsFor(c.body, piece.chairs, horizontal);
        c.zone = {
          x: c.body.x - PULL, y: c.body.y - PULL, w: c.body.w + PULL * 2, h: c.body.h + PULL * 2,
        };
        c.key = `${horizontal ? 'h' : 'v'}${cx < room.w / 2 ? 'l' : 'r'}${cy < room.l / 2 ? 't' : 'b'}`;
        if (!hardOk(c, S)) continue;
        const bx0 = Math.min(c.body.x, ...c.chairs.map((q) => q.x));
        const by0 = Math.min(c.body.y, ...c.chairs.map((q) => q.y));
        const bx1 = Math.max(c.body.x + c.body.w, ...c.chairs.map((q) => q.x + q.w));
        const by1 = Math.max(c.body.y + c.body.h, ...c.chairs.map((q) => q.y + q.h));
        const m = Math.min(bx0, by0, room.w - bx1, room.l - by1);
        const margin = Math.max(m, 0);
        c.margin = margin;
        c.score = (margin >= 60 ? 40 : (margin / 60) * 40) - Math.hypot(cx - room.w / 2, cy - room.l / 2) / 8;
        cands.push(c);
      }
    }
  }
  const table = S.put(cfg.main, cands, { required: true });
  if (table) {
    S.title = table.facing === 'S' ? 'Mesa a lo ancho' : 'Mesa a lo largo';
    if (table.margin < 60) {
      S.warnings.push('Espacio justo alrededor de la mesa: para correr las sillas conviene dejar 60 cm o más.');
    }
  }
  if (has(cfg, 'aparador')) S.put('aparador', S.wallCands('aparador'));
  if (has(cfg, 'biblioteca')) S.put('biblioteca', S.wallCands('biblioteca'));
}

const PROGRAMS = { living: programLiving, dormitorio: programDormitorio, oficina: programOficina, comedor: programComedor };

function analyze(S) {
  const { room } = S;
  const nx = Math.ceil(room.w / 10);
  const ny = Math.ceil(room.l / 10);
  const blocked = new Uint8Array(nx * ny);
  let free = 0;
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const px = i * 10 + 5, py = j * 10 + 5;
      const hit = S.placed.some((p) => px > p.body.x && px < p.body.x + p.body.w && py > p.body.y && py < p.body.y + p.body.h);
      if (hit) blocked[j * nx + i] = 1; else free++;
    }
  }
  const seen = new Uint8Array(nx * ny);
  const queue = [];
  for (const o of S.doors) {
    const m = openingRect(room, o, 12);
    const i = Math.min(nx - 1, Math.floor((m.x + m.w / 2) / 10));
    const j = Math.min(ny - 1, Math.floor((m.y + m.h / 2) / 10));
    const k = j * nx + i;
    if (!blocked[k] && !seen[k]) { seen[k] = 1; queue.push(k); }
  }
  let reach = 0;
  for (let h = 0; h < queue.length; h++) {
    const k = queue[h];
    reach++;
    const i = k % nx, j = (k - i) / nx;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= nx || b >= ny) continue;
      const kk = b * nx + a;
      if (blocked[kk] || seen[kk]) continue;
      seen[kk] = 1;
      queue.push(kk);
    }
  }
  const reachPct = free ? (reach / free) * 100 : 100;
  const unreachable = [];
  for (const p of S.placed) {
    if (!(p.piece.front > 0)) continue;
    let ok = false;
    for (let j = 0; j < ny && !ok; j++) {
      for (let i = 0; i < nx && !ok; i++) {
        const px = i * 10 + 5, py = j * 10 + 5;
        if (seen[j * nx + i] && px > p.front.x && px < p.front.x + p.front.w && py > p.front.y && py < p.front.y + p.front.h) ok = true;
      }
    }
    if (!ok) unreachable.push(p.piece.name);
  }
  const area = room.w * room.l;
  const occupied = S.placed.reduce((s, p) => s + p.body.w * p.body.h, 0);
  return {
    areaM2: area / 10000,
    occupiedPct: (occupied / area) * 100,
    freePct: 100 - (occupied / area) * 100,
    reachablePct: reachPct,
    unreachable,
  };
}

function solve(cfg, seedIdx) {
  const S = makeSolver(cfg, seedIdx);
  PROGRAMS[cfg.use](cfg, S);
  const metrics = analyze(S);
  if (metrics.reachablePct < 90) S.warnings.push('Hay zonas del ambiente que quedan aisladas desde la puerta.');
  for (const n of metrics.unreachable) S.warnings.push(`El acceso a ${n.toLowerCase()} queda bloqueado.`);
  const [lo, hi] = USES[cfg.use].occupancy;
  const occ = metrics.occupiedPct;
  const penalty = Math.max(0, lo - occ, occ - hi) * 2;
  if (occ > hi) S.warnings.push(`Ambiente muy cargado (${Math.round(occ)}% ocupado). Probá con menos muebles.`);
  const score = S.score - 200 * S.missing - 15 * S.warnings.length - penalty + 10 * S.placed.length;
  const sig = S.placed
    .map((p) => `${p.piece.id}:${Math.round(p.cx / 30)},${Math.round(p.cy / 30)}${p.facing}`)
    .sort()
    .join('|');
  return {
    title: S.title,
    placed: S.placed.map((p) => ({
      id: p.piece.id, name: p.piece.name, cat: p.piece.cat, w: p.piece.w, d: p.piece.d,
      body: p.body, front: p.front, facing: p.facing, chairs: p.chairs || null,
      chair: !!p.piece.chair, bed: !!p.piece.bed, front0: p.piece.front || 0,
    })),
    warnings: S.warnings,
    metrics: { ...metrics, tvDist: S.extra.tvDist ?? null },
    score,
    missing: S.missing,
    sig,
  };
}

export function validateConfig(cfg) {
  const errors = [];
  const { room, openings } = cfg;
  if (!(room.w >= 150 && room.w <= 1200)) errors.push('El ancho debe estar entre 1,50 y 12 m.');
  if (!(room.l >= 150 && room.l <= 1200)) errors.push('El largo debe estar entre 1,50 y 12 m.');
  if (!openings.some((o) => o.type === 'door')) errors.push('Agregá al menos una puerta.');
  for (const o of openings) {
    const len = wallLen(o.wall, room);
    if (o.pos < 0 || o.pos + o.width > len + 0.01) errors.push('Una abertura se sale de su pared.');
  }
  return errors;
}

export function generate(cfg) {
  const errors = validateConfig(cfg);
  if (errors.length) return { errors, variants: [] };
  const seen = new Set();
  const all = [];
  for (let i = 0; i < 60 && all.length < 12; i++) {
    const v = solve(cfg, i);
    if (seen.has(v.sig)) continue;
    seen.add(v.sig);
    all.push(v);
  }
  all.sort((a, b) => b.score - a.score);
  const variants = all.slice(0, 3).map((v, i) => ({ ...v, label: `Propuesta ${'ABC'[i]}` }));
  return { errors: [], variants };
}

export function summarize(variant) {
  const map = new Map();
  for (const p of variant.placed) {
    const k = p.id;
    const e = map.get(k) || { name: p.name, w: p.w, d: p.d, n: 0 };
    e.n++;
    map.set(k, e);
  }
  return [...map.values()];
}
