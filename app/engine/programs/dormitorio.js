import { OPP, WALL_NAME, segLen, wallAnchor, sideZone, overlap, rectGap } from '../geometry.js';
import { hardOk } from '../constraints.js';
import { hasExtra, pieceOf } from '../solver.js';
import { sidesFree } from './helpers.js';

export function programDormitorio(cfg, S) {
  const doorWalls = new Set(S.doors.map((o) => o.wall));

  const bed = S.put(cfg.main, S.wallCands(cfg.main, (c) => {
    const free = sidesFree(c, S);
    if (free === 0) return -Infinity;
    let s = 30 * free;
    if (S.winStrips.some((z) => overlap(c.body, z))) s -= 20; // cabecera bajo la ventana
    if (S.doorsOn(c.seg) > 0) s -= 15;
    if (c.seg.side === 'bbox' && doorWalls.has(OPP[c.wall])) s += 12; // cabecera enfrentada a la puerta
    return s;
  }), { required: true });
  if (bed) S.title = `Cabecera en la pared ${WALL_NAME[bed.wall]}`;

  if (bed && hasExtra(cfg, 'mesaLuz')) {
    const mesa = pieceOf('mesaLuz');
    const order = S.rand() < 0.5 ? [-1, 1] : [1, -1];
    let n = 0;
    for (const dir of order) {
      const t = bed.t + dir * (bed.piece.w / 2 + 3 + mesa.w / 2);
      /** @type {any} */
      const c = { ...wallAnchor(mesa, bed.seg, t), wall: bed.wall, seg: bed.seg, t, key: String(dir), score: 5 };
      if (mesa.side) c.zone = sideZone(c.body, bed.wall, mesa.side);
      if (hardOk(c, S)) { S.placed.push(c); S.score += 5; n++; }
    }
    if (n === 0) S.warnings.push('No entran mesas de luz junto a la cama.');
    else if (n === 1) S.warnings.push('Solo entra una mesa de luz junto a la cama.');
  }
  if (hasExtra(cfg, 'placard')) {
    S.put('placard', S.wallCands('placard', (c) => segLen(c.seg) / 20 - S.doorsOn(c.seg) * 6));
  }
  if (hasExtra(cfg, 'placardCorredizo')) {
    S.put('placardCorredizo', S.wallCands('placardCorredizo', (c) => segLen(c.seg) / 20 - S.doorsOn(c.seg) * 6));
  }
  if (hasExtra(cfg, 'cuna')) {
    // La cuna va cerca de la cama (alcance de los padres), no bajo la ventana ni frente a la puerta.
    S.put('cuna', S.wallCands('cuna', (c) => {
      let s = bed ? -rectGap(c.body, bed.body) / 10 : 0;
      if (S.winStrips.some((z) => overlap(c.body, z))) s -= 25;
      if (c.seg.side === 'bbox' && doorWalls.has(OPP[c.wall])) s -= 10;
      return s;
    }));
  }
  if (hasExtra(cfg, 'escritorio')) S.put('escritorio', S.wallCands('escritorio'));
  if (hasExtra(cfg, 'comoda')) S.put('comoda', S.wallCands('comoda'));
}
