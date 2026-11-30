import { WALL_NAME, wallLen } from '../geometry.js';
import { hasExtra } from '../solver.js';

export function programOficina(cfg, S) {
  const { room } = S;
  const desk = S.put(cfg.main, S.wallCands(cfg.main, (c) => {
    const len = wallLen(c.wall, room);
    return -Math.abs(c.t - len / 2) / 12 - S.doorsOn(c.wall) * 8;
  }), { required: true });
  if (desk) S.title = `Escritorio en la pared ${WALL_NAME[desk.wall]}`;
  if (hasExtra(cfg, 'biblioteca')) S.put('biblioteca', S.wallCands('biblioteca'));
  if (hasExtra(cfg, 'archivero')) S.put('archivero', S.wallCands('archivero'));
  if (hasExtra(cfg, 'sillon')) S.put('sillon', S.wallCands('sillon'));
}
