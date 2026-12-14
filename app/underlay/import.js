// Lectura de lo que se quiere calcar: una imagen (se reduce y se guarda como JPEG) o un archivo DXF de texto (sus líneas).
// El DXF se lee en sus unidades: la escala se calibra después. Sin DOM salvo `imageToAsset` (usa un canvas).

const MAX_SIDE = 1800;
const MAX_SEGS = 40_000;
const ARC_STEP = 15; // grados por tramo al convertir arcos y círculos en líneas

/** Unidades del DXF → cm por unidad ($INSUNITS). Si no dice nada se supone cm. */
const UNIT_CM = { 1: 2.54, 2: 30.48, 4: 0.1, 5: 1, 6: 100, 7: 100000, 8: 2.54e-6 };

const round1 = (n) => Math.round(n * 10) / 10;

/** @returns {{ segs: number[][], w: number, h: number, unitCm: number, minX: number, minY: number } | null} */
export function parseDxf(text) {
  const rows = String(text).split(/\r?\n/);
  const pairs = [];
  for (let i = 0; i + 1 < rows.length; i += 2) pairs.push([Number(rows[i].trim()), rows[i + 1].trim()]);
  if (!pairs.length || pairs.some(([c]) => Number.isNaN(c)) && pairs.filter(([c]) => Number.isNaN(c)).length > 5) return null;

  let unitCm = 1;
  for (let i = 0; i < pairs.length - 1; i++) {
    if (pairs[i][0] === 9 && pairs[i][1] === '$INSUNITS' && pairs[i + 1][0] === 70) unitCm = UNIT_CM[Number(pairs[i + 1][1])] ?? 1;
  }
  const start = pairs.findIndex(([c, v]) => c === 2 && v === 'ENTITIES');
  if (start < 0) return null;

  const segs = [];
  const push = (x1, y1, x2, y2) => { if (segs.length < MAX_SEGS && [x1, y1, x2, y2].every(Number.isFinite)) segs.push([x1, -y1, x2, -y2]); }; // el DXF crece hacia arriba
  const arc = (cx, cy, r, a0, a1) => {
    let sweep = a1 - a0;
    if (sweep <= 0) sweep += 360;
    const n = Math.max(2, Math.ceil(sweep / ARC_STEP));
    let prev = null;
    for (let k = 0; k <= n; k++) {
      const a = ((a0 + (sweep * k) / n) * Math.PI) / 180;
      const p = [cx + r * Math.cos(a), cy + r * Math.sin(a)];
      if (prev) push(prev[0], prev[1], p[0], p[1]);
      prev = p;
    }
  };

  // Cada entidad es el grupo de pares entre un código 0 y el siguiente.
  let i = start + 1;
  while (i < pairs.length && !(pairs[i][0] === 0 && pairs[i][1] === 'ENDSEC')) {
    if (pairs[i][0] !== 0) { i++; continue; }
    const type = pairs[i][1];
    let j = i + 1;
    while (j < pairs.length && pairs[j][0] !== 0) j++;
    const g = pairs.slice(i + 1, j);
    const val = (code) => Number(g.find(([c]) => c === code)?.[1]);
    if (type === 'LINE') push(val(10), val(20), val(11), val(21));
    else if (type === 'CIRCLE') arc(val(10), val(20), val(40), 0, 360);
    else if (type === 'ARC') arc(val(10), val(20), val(40), val(50), val(51));
    else if (type === 'LWPOLYLINE') {
      const pts = [];
      for (const [c, v] of g) { if (c === 10) pts.push([Number(v), NaN]); else if (c === 20 && pts.length) pts[pts.length - 1][1] = Number(v); }
      const closed = (val(70) & 1) === 1;
      for (let k = 1; k < pts.length; k++) push(pts[k - 1][0], pts[k - 1][1], pts[k][0], pts[k][1]);
      if (closed && pts.length > 2) push(pts[pts.length - 1][0], pts[pts.length - 1][1], pts[0][0], pts[0][1]);
    } else if (type === 'POLYLINE') {
      const closed = (val(70) & 1) === 1;
      const pts = [];
      let k = j;
      while (k < pairs.length && pairs[k][0] === 0 && pairs[k][1] === 'VERTEX') {
        let e = k + 1;
        while (e < pairs.length && pairs[e][0] !== 0) e++;
        const vg = pairs.slice(k + 1, e);
        pts.push([Number(vg.find(([c]) => c === 10)?.[1]), Number(vg.find(([c]) => c === 20)?.[1])]);
        k = e;
      }
      for (let m = 1; m < pts.length; m++) push(pts[m - 1][0], pts[m - 1][1], pts[m][0], pts[m][1]);
      if (closed && pts.length > 2) push(pts[pts.length - 1][0], pts[pts.length - 1][1], pts[0][0], pts[0][1]);
      j = k;
    }
    i = j;
  }
  if (!segs.length) return null;

  const xs = segs.flatMap((s) => [s[0], s[2]]), ys = segs.flatMap((s) => [s[1], s[3]]);
  const minX = Math.min(...xs), minY = Math.min(...ys);
  const out = segs.map(([a, b, c, d]) => [round1(a - minX), round1(b - minY), round1(c - minX), round1(d - minY)]); // el dibujo arranca en (0, 0)
  return { segs: out, w: round1(Math.max(...xs) - minX) || 1, h: round1(Math.max(...ys) - minY) || 1, unitCm, minX, minY };
}

/** Reduce una imagen elegida a un JPEG de hasta 1800 px de lado. Devuelve el contenido listo para assets.js. */
export async function imageToAsset(file) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; // un PNG con fondo transparente se vería negro en JPEG
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  return { kind: 'image', src: canvas.toDataURL('image/jpeg', 0.72), w, h };
}
