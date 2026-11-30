import { WALL_NAME, segLen, rectGap } from '../geometry.js';
import { hasExtra } from '../solver.js';

// Las bachas y los electrodomésticos comparten la bajada de agua: se agrupan cerca de la pileta.
const near = (c, ref) => {
  if (!ref) return 0;
  const gap = rectGap(c.body, ref.body);
  return (c.seg.id === ref.seg.id ? 25 : 0) + (gap <= 30 ? 20 : -gap / 10);
};

export function programLavadero(cfg, S) {
  const sink = S.put(cfg.main, S.wallCands(cfg.main, (c) => segLen(c.seg) / 20 - S.doorsOn(c.seg) * 20), { required: true });
  if (sink) S.title = `Pileta en la pared ${WALL_NAME[sink.wall]}`;

  const washer = hasExtra(cfg, 'lavarropas')
    ? S.put('lavarropas', S.wallCands('lavarropas', (c) => near(c, sink)))
    : null;
  if (hasExtra(cfg, 'secarropas')) S.put('secarropas', S.wallCands('secarropas', (c) => near(c, washer || sink)));
  if (hasExtra(cfg, 'estante')) S.put('estante', S.wallCands('estante', (c) => -S.doorsOn(c.seg) * 10));
}
