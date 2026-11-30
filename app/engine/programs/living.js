import { OPP, WALL_NAME, along, wallLen } from '../geometry.js';
import { hasExtra } from '../solver.js';
import { frontOf } from './helpers.js';

const IDEAL_TV = [200, 380]; // distancia sofá–TV deseable, en cm
const fmt = (cm) => (cm / 100).toFixed(2).replace('.', ',');

export function programLiving(cfg, S) {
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
    const [lo, hi] = IDEAL_TV;
    let s = 80 - Math.abs(along(c) - along(rack)) / 6;
    s += dist >= lo && dist <= hi ? 25 : dist < lo ? -(lo - dist) / 2 : -(dist - hi) / 6;
    return s;
  }), { required: true });

  if (rack && sofa) {
    if (sofa.wall === OPP[rack.wall]) {
      const dist = (sofa.wall === 'N' || sofa.wall === 'S' ? room.l : room.w) - rack.piece.d - sofa.piece.d;
      S.extra.tvDist = dist;
      if (dist < 180) S.warnings.push(`El sofá queda a ${fmt(dist)} m del TV: es poco (ideal 2 a 3,5 m).`);
      else if (dist > 400) S.warnings.push(`El sofá queda a ${fmt(dist)} m del TV: es mucho (ideal 2 a 3,5 m).`);
    } else {
      S.warnings.push('El sofá no queda enfrentado al TV (el ambiente no lo permite). Verificá el ángulo de visión.');
    }
  }

  let ratona = null;
  if (sofa) {
    ratona = S.put('mesaRatona', frontOf(S, sofa, 'mesaRatona', [40, 35, 45, 30, 25, 50]), { quiet: true });
    if (!ratona) S.warnings.push('No entra la mesa ratona sin tapar el paso; probá con una mesa auxiliar chica.');
  }
  if (hasExtra(cfg, 'sillon')) {
    S.put('sillon', S.wallCands('sillon', (c) => {
      const ref = ratona || sofa;
      return ref ? -Math.hypot(c.cx - ref.cx, c.cy - ref.cy) / 8 : 0;
    }));
  }
  if (hasExtra(cfg, 'biblioteca')) S.put('biblioteca', S.wallCands('biblioteca'));
}
