// DXF R12 en ASCII (lo abren AutoCAD, LibreCAD, DraftSight, etc.). Unidades: centímetros; el eje y apunta hacia arriba.
import { LAYERS } from './drawing.js';

const n = (v) => (Math.round(v * 1000) / 1000).toFixed(3);
const pair = (code, value) => `${code}\r\n${value}\r\n`;

function polyline(e) {
  let s = pair(0, 'POLYLINE') + pair(8, e.layer) + pair(66, 1) + pair(70, e.closed ? 1 : 0) + pair(10, 0) + pair(20, 0) + pair(30, 0);
  for (const [x, y] of e.pts) s += pair(0, 'VERTEX') + pair(8, e.layer) + pair(10, n(x)) + pair(20, n(-y)) + pair(30, 0);
  return s + pair(0, 'SEQEND') + pair(8, e.layer);
}

function textEntity(e) {
  const size = e.fit ? Math.max(3, Math.min(e.size, e.fit / (e.text.length * 0.6))) : e.size;
  return pair(0, 'TEXT') + pair(8, e.layer) + pair(10, n(e.x)) + pair(20, n(-e.y)) + pair(30, 0) + pair(40, n(size))
    + pair(1, e.text) + pair(50, e.angle != null ? n(-e.angle) : e.vertical ? 90 : 0) + pair(72, 1) + pair(11, n(e.x)) + pair(21, n(-e.y)) + pair(31, 0) + pair(73, 2);
}

export function toDxf({ entities, bounds, lines }) {
  const names = Object.keys(LAYERS);
  let out = pair(999, 'ORVEX - unidades: centimetros') + pair(0, 'SECTION') + pair(2, 'HEADER')
    + pair(9, '$ACADVER') + pair(1, 'AC1009') + pair(0, 'ENDSEC');
  out += pair(0, 'SECTION') + pair(2, 'TABLES')
    + pair(0, 'TABLE') + pair(2, 'LTYPE') + pair(70, 1)
    + pair(0, 'LTYPE') + pair(2, 'CONTINUOUS') + pair(70, 0) + pair(3, 'Solid line') + pair(72, 65) + pair(73, 0) + pair(40, '0.0')
    + pair(0, 'ENDTAB')
    + pair(0, 'TABLE') + pair(2, 'LAYER') + pair(70, names.length);
  for (const name of names) out += pair(0, 'LAYER') + pair(2, name) + pair(70, 0) + pair(62, LAYERS[name].dxf) + pair(6, 'CONTINUOUS');
  out += pair(0, 'ENDTAB') + pair(0, 'ENDSEC');

  out += pair(0, 'SECTION') + pair(2, 'ENTITIES');
  for (const e of entities) {
    if (e.fillOnly) continue; // los rellenos son solo para la vista y el PDF
    out += e.kind === 'poly' ? polyline(e) : textEntity(e);
  }
  lines.forEach((l, i) => {
    out += textEntity({ layer: 'TEXTOS', x: bounds.minX + 80, y: bounds.maxY + 30 + i * 12, text: l, size: 7 });
  });
  return out + pair(0, 'ENDSEC') + pair(0, 'EOF');
}
