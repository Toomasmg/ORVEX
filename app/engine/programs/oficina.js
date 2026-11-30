import { WALL_NAME, segMid } from '../geometry.js';
import { hasExtra } from '../solver.js';

export function programOficina(cfg, S) {
  const desk = S.put(cfg.main, S.wallCands(cfg.main, (c) => (
    -Math.abs(c.t - segMid(c.seg)) / 12 - S.doorsOn(c.seg) * 8
  )), { required: true });
  if (desk) S.title = `Escritorio en la pared ${WALL_NAME[desk.wall]}`;
  if (hasExtra(cfg, 'biblioteca')) S.put('biblioteca', S.wallCands('biblioteca'));
  if (hasExtra(cfg, 'archivero')) S.put('archivero', S.wallCands('archivero'));
  if (hasExtra(cfg, 'sillon')) S.put('sillon', S.wallCands('sillon'));
}
