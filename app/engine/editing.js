// Edición manual: reposicionar muebles, detectar problemas y buscar lugar para agregar uno.
import { PIECES, USES } from '../catalog.js';
import { STEP, overlap, inside, openingRect, place, chairsFor } from './geometry.js';
import { analyze } from './analysis.js';

const NEXT_FACING = { S: 'W', W: 'N', N: 'E', E: 'S' };
export const rotateFacing = (f) => NEXT_FACING[f] || 'S';

export function newPiece(id) {
  const def = PIECES[id];
  return {
    id, name: def.name, cat: def.cat, w: def.w, d: def.d,
    body: { x: 0, y: 0, w: def.w, h: def.d }, front: { x: 0, y: 0, w: 0, h: 0 },
    facing: 'S', chairs: null, chair: !!def.chair, bed: !!def.bed, front0: def.front || 0,
  };
}

export const centerOf = (p) => ({ cx: p.body.x + p.body.w / 2, cy: p.body.y + p.body.h / 2 });

// Mueve/gira un mueble por su centro y recalcula cuerpo, zona de uso y sillas.
export function repose(p, cx, cy, facing) {
  const def = { id: p.id, ...PIECES[p.id] };
  const r = place(def, cx, cy, facing);
  const chairs = def.chairs ? chairsFor(r.body, def.chairs, facing === 'N' || facing === 'S') : null;
  return { ...p, body: r.body, front: r.front, facing, chairs };
}

const zonesOf = (cfg) => ({
  doors: cfg.openings.filter((o) => o.type === 'door').map((o) => openingRect(cfg.room, o, o.width)),
  windows: cfg.openings.filter((o) => o.type === 'window').map((o) => openingRect(cfg.room, o, 25)),
});

// Por cada mueble, la lista de problemas { kind, text, with }.
export function conflictsFor(cfg, placed) {
  const { room } = cfg;
  const { doors, windows } = zonesOf(cfg);
  return placed.map((p, i) => {
    const out = [];
    const def = PIECES[p.id];
    if (!inside(p.body, room)) out.push({ kind: 'fuera', text: 'se sale del ambiente', with: null });
    if (doors.some((z) => overlap(p.body, z))) out.push({ kind: 'puerta', text: 'bloquea el giro de la puerta', with: null });
    if (def.tall && windows.some((z) => overlap(p.body, z))) out.push({ kind: 'ventana', text: 'tapa una ventana', with: null });
    if (p.front0 > 0 && !inside(p.front, room)) out.push({ kind: 'zona', text: 'tiene su zona de uso fuera del ambiente', with: null });
    if (p.chairs?.some((c) => !inside(c, room) || doors.some((z) => overlap(c, z)))) {
      out.push({ kind: 'sillas', text: 'tiene sillas que no entran bien', with: null });
    }
    placed.forEach((q, j) => {
      if (i === j) return;
      const name = q.name.toLowerCase();
      if (overlap(p.body, q.body)) out.push({ kind: 'choca', text: `choca con ${name}`, with: j });
      else if (p.chairs?.some((c) => overlap(c, q.body))) out.push({ kind: 'choca', text: `tiene sillas que chocan con ${name}`, with: j });
      if (q.front0 > 0 && overlap(p.body, q.front) && !(PIECES[q.id].allow || []).includes(p.id)) {
        out.push({ kind: 'invade', text: `invade la zona de uso de ${name}`, with: j });
      }
    });
    return out;
  });
}

export function evaluateLayout(cfg, placed) {
  const conflicts = conflictsFor(cfg, placed);
  const warnings = [];
  conflicts.forEach((list, i) => list.forEach((c) => {
    if (c.kind === 'choca' && c.with < i) return; // cada choque se informa una sola vez
    warnings.push(`${placed[i].name} ${c.text}.`);
  }));
  const metrics = analyze({
    room: cfg.room,
    doors: cfg.openings.filter((o) => o.type === 'door'),
    placed: placed.map((p) => ({ body: p.body, front: p.front, piece: { front: p.front0, name: p.name } })),
  });
  if (placed.length && metrics.reachablePct < 90) warnings.push('Hay zonas del ambiente que quedan aisladas desde la puerta.');
  for (const n of metrics.unreachable) warnings.push(`El acceso a ${n.toLowerCase()} queda bloqueado.`);
  const [, hi] = USES[cfg.use].occupancy;
  if (metrics.occupiedPct > hi) warnings.push(`Ambiente muy cargado (${Math.round(metrics.occupiedPct)}% ocupado).`);
  return { conflicts, warnings, metrics: { ...metrics, tvDist: null } };
}

// Primer lugar donde entra el mueble sin generar ningún problema nuevo (paredes primero).
export function findSpot(cfg, placed, id) {
  const { room } = cfg;
  const base = newPiece(id);
  const before = conflictsFor(cfg, placed).flat().length;
  const tryAt = (cx, cy, f) => {
    const cand = repose(base, cx, cy, f);
    return conflictsFor(cfg, [...placed, cand]).flat().length === before ? cand : null;
  };
  const span = (len) => {
    const a = [];
    for (let t = base.w / 2; t <= len - base.w / 2 + 0.01; t += STEP) a.push(t);
    return a;
  };
  const d = base.d;
  for (const t of span(room.w)) {
    const hit = tryAt(t, d / 2, 'S') || tryAt(t, room.l - d / 2, 'N');
    if (hit) return hit;
  }
  for (const t of span(room.l)) {
    const hit = tryAt(d / 2, t, 'E') || tryAt(room.w - d / 2, t, 'W');
    if (hit) return hit;
  }
  for (let cy = 0; cy <= room.l; cy += 20) {
    for (let cx = 0; cx <= room.w; cx += 20) {
      const hit = tryAt(cx, cy, 'S') || tryAt(cx, cy, 'E');
      if (hit) return hit;
    }
  }
  return null;
}
