import { OPP, WALL_NAME, wallLen, wallAnchor, overlap } from '../geometry.js';
import { hardOk } from '../constraints.js';
import { hasExtra, pieceOf } from '../solver.js';
import { sidesFree } from './helpers.js';

export function programDormitorio(cfg, S) {
  const { room } = S;
  const doorWalls = new Set(S.doors.map((o) => o.wall));

  const bed = S.put(cfg.main, S.wallCands(cfg.main, (c) => {
    const free = sidesFree(c, S);
    if (free === 0) return -Infinity;
    let s = 30 * free;
    if (S.winStrips.some((z) => overlap(c.body, z))) s -= 20; // cabecera bajo la ventana
    if (doorWalls.has(c.wall)) s -= 15;
    if (doorWalls.has(OPP[c.wall])) s += 12;
    return s;
  }), { required: true });
  if (bed) S.title = `Cabecera en la pared ${WALL_NAME[bed.wall]}`;

  if (bed && hasExtra(cfg, 'mesaLuz')) {
    const mesa = pieceOf('mesaLuz');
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
  if (hasExtra(cfg, 'placard')) {
    S.put('placard', S.wallCands('placard', (c) => wallLen(c.wall, room) / 20 - S.doorsOn(c.wall) * 6));
  }
  if (hasExtra(cfg, 'escritorio')) S.put('escritorio', S.wallCands('escritorio'));
  if (hasExtra(cfg, 'comoda')) S.put('comoda', S.wallCands('comoda'));
}
