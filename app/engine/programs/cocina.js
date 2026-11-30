import { WALL_NAME, segLen, rectGap, openingRect } from '../geometry.js';
import { hasExtra } from '../solver.js';

const LEG = [120, 270]; // distancia deseable entre centros de pileta, cocina y heladera (cm)
const TRIANGLE = [400, 800]; // perímetro deseable del triángulo de trabajo (cm)

const centerDist = (a, b) => Math.hypot(a.cx - b.cx, a.cy - b.cy);
const legScore = (d, weight) => (d >= LEG[0] && d <= LEG[1] ? weight : -Math.abs(d < LEG[0] ? LEG[0] - d : d - LEG[1]) / 6);

export function programCocina(cfg, S) {
  const { room } = S;
  const door = S.doors[0] && (() => { const r = openingRect(room, S.doors[0], 1); return { cx: r.x + r.w / 2, cy: r.y + r.h / 2 }; })();

  const sink = S.put('pileta', S.wallCands('pileta', (c) => segLen(c.seg) / 15 - S.doorsOn(c.seg) * 20), { required: true });
  if (sink) S.title = `Mesada en la pared ${WALL_NAME[sink.wall]}`;

  // La cocina va separada de la pileta por mesada y a una distancia cómoda para trabajar.
  const stove = S.put(cfg.main, S.wallCands(cfg.main, (c) => {
    if (!sink) return 0;
    const gap = rectGap(c.body, sink.body);
    return (gap < 40 ? -40 : gap <= 180 ? 30 : 0) + legScore(centerDist(c, sink), 30);
  }), { required: true });

  let fridge = null;
  if (hasExtra(cfg, 'heladera')) {
    fridge = S.put('heladera', S.wallCands('heladera', (c) => {
      let s = [sink, stove].reduce((sum, o) => sum + (o ? legScore(centerDist(c, o), 20) : 0), 0);
      if (stove && rectGap(c.body, stove.body) < 30) s -= 30; // no pegada a la cocina
      if (door) s -= centerDist(c, door) / 20; // cerca de la entrada, para guardar las compras
      return s;
    }));
  }

  if (hasExtra(cfg, 'mesadaTrabajo')) {
    S.put('mesadaTrabajo', S.wallCands('mesadaTrabajo', (c) => (
      -[sink, stove].filter(Boolean).reduce((sum, o) => sum + rectGap(c.body, o.body), 0) / 8
    )));
  }

  if (sink && stove && fridge) {
    const tri = centerDist(sink, stove) + centerDist(stove, fridge) + centerDist(fridge, sink);
    if (tri < TRIANGLE[0]) S.warnings.push('El triángulo de trabajo (pileta, cocina, heladera) queda muy chico: se hace incómodo cocinar.');
    else if (tri > TRIANGLE[1]) S.warnings.push('El triángulo de trabajo (pileta, cocina, heladera) queda muy abierto: hay que caminar de más.');
  }
}
