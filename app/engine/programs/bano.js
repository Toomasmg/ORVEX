import { WALL_NAME, segLen, rectGap, openingRect } from '../geometry.js';
import { hasExtra } from '../solver.js';

export function programBano(cfg, S) {
  const { room } = S;
  const door = S.doors[0] && (() => { const r = openingRect(room, S.doors[0], 1); return { x: r.x + r.w / 2, y: r.y + r.h / 2 }; })();

  // Zona húmeda: ducha en una esquina o bañera de pared a pared, lejos de la puerta.
  const wet = S.put(cfg.main, S.wallCands(cfg.main, (c) => {
    const snug = cfg.main === 'banera' && segLen(c.seg) - c.piece.w <= 30 ? 30 : 0;
    return snug - S.doorsOn(c.seg) * 25;
  }), { required: true });
  if (wet) S.title = `${cfg.main === 'banera' ? 'Bañera' : 'Ducha'} en la pared ${WALL_NAME[wet.wall]}`;

  // El inodoro deja 20 cm libres a cada lado (zona lateral del catálogo) y 60 al frente.
  const wc = S.put('inodoro', S.wallCands('inodoro', (c) => -S.doorsOn(c.seg) * 15), { required: true });

  if (hasExtra(cfg, 'bidet') && wc) {
    S.put('bidet', S.wallCands('bidet', (c) => {
      const gap = rectGap(c.body, wc.body);
      return (c.seg.id === wc.seg.id ? 40 : 0) + (gap >= 20 && gap <= 50 ? 20 : -gap / 10);
    }));
  }

  // El lavatorio, cerca de la puerta.
  S.put('lavatorio', S.wallCands('lavatorio', (c) => (
    (door ? -Math.hypot(c.cx - door.x, c.cy - door.y) / 8 : 0) - S.doorsOn(c.seg) * 10
  )), { required: true });

  if (hasExtra(cfg, 'lavarropas')) S.put('lavarropas', S.wallCands('lavarropas'));
}
