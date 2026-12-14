import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newHouse, houseToFileText, houseFromFileText, assetsFromFileText } from '../app/house/model.js';
import { setUnderlay, patchUnderlay, calibrate, removeUnderlay, underlayRect, underlaySvg } from '../app/underlay/model.js';
import { sanitizeAsset, putAsset, getAsset, bundleAssets, restoreAssets, isAssetId } from '../app/underlay/assets.js';
import { parseDxf } from '../app/underlay/import.js';
import { renderHouse } from '../app/house/render.js';
import { analyzeLevel } from '../app/house/rooms.js';

const dxf = (entities, units = 4) => `0\nSECTION\n2\nHEADER\n9\n$INSUNITS\n70\n${units}\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n${entities}0\nENDSEC\n0\nEOF\n`;
const line = (x1, y1, x2, y2) => `0\nLINE\n8\n0\n10\n${x1}\n20\n${y1}\n11\n${x2}\n21\n${y2}\n`;

test('el DXF se lee: líneas, polilíneas cerradas, círculos y unidades; el eje y se da vuelta', () => {
  const lw = '0\nLWPOLYLINE\n8\n0\n90\n4\n70\n1\n10\n0\n20\n0\n10\n4000\n20\n0\n10\n4000\n20\n3000\n10\n0\n20\n3000\n';
  const r = parseDxf(dxf(lw + line(0, 0, 4000, 3000) + '0\nCIRCLE\n8\n0\n10\n2000\n20\n1500\n40\n300\n'));
  assert.equal(r.unitCm, 0.1, 'milímetros');
  assert.equal(r.segs.filter((s) => s).length, 4 + 1 + 24); // 4 lados + diagonal + circulo en tramos de 15°
  assert.equal(r.w, 4000); assert.equal(r.h, 3000);
  assert.ok(r.segs.every((s) => s.every((n) => n >= 0)), 'queda en (0,0)');
  const diag = r.segs.find((s) => s[0] === 0 && s[2] === 4000 && s[1] !== s[3]);
  assert.ok(diag, 'la diagonal sube en el DXF y baja en pantalla');
});

test('un DXF sin entidades, vacío o que no es un DXF devuelve null', () => {
  assert.equal(parseDxf(''), null);
  assert.equal(parseDxf('hola esto no es un dxf\nni de cerca'), null);
  assert.equal(parseDxf(dxf('')), null);
  assert.equal(parseDxf(dxf('0\nLINE\n10\nabc\n20\n0\n11\n1\n21\n1\n')), null, 'coordenadas inválidas');
});

test('un DXF con millones de líneas se corta en el límite', () => {
  const many = Array.from({ length: 41000 }, (_, i) => line(i, 0, i, 1)).join('');
  assert.equal(parseDxf(dxf(many)).segs.length, 40000);
});

test('el contenido pesado se valida: solo JPEG/PNG en base64 o líneas numéricas', () => {
  assert.equal(sanitizeAsset({ kind: 'image', src: 'data:text/html;base64,AAAA', w: 1, h: 1 }), null);
  assert.equal(sanitizeAsset({ kind: 'image', src: 'javascript:alert(1)', w: 1, h: 1 }), null);
  assert.equal(sanitizeAsset({ kind: 'image', src: 'data:image/jpeg;base64,/9j/4AAQ"onload="x', w: 1, h: 1 }), null, 'sin comillas que rompan el SVG');
  assert.ok(sanitizeAsset({ kind: 'image', src: 'data:image/jpeg;base64,/9j/4AAQ', w: 10, h: 10 }));
  assert.equal(sanitizeAsset({ kind: 'dxf', segs: [[1, 2, 'x', 4]], w: 1, h: 1 }), null);
  assert.ok(sanitizeAsset({ kind: 'dxf', segs: [[1, 2, 3, 4]], w: 3, h: 3 }));
  assert.equal(sanitizeAsset({ kind: 'dxf', segs: [[0, 0, 1, 1]], w: 0, h: 1 }), null);
  assert.ok(isAssetId('abc123xy') && !isAssetId('../etc') && !isAssetId('a b'));
});

test('calibrar deja quieto el primer punto y escala todo lo demás', () => {
  const h = newHouse(); const l = h.levels[0];
  setUnderlay(l, { assetId: 'aaaa1111', kind: 'image', name: 'plano.jpg', srcW: 1000, srcH: 500, scale: 1, x: 100, y: 50 });
  // dos puntos del plano a 200 cm que en la realidad son 400 cm → todo se duplica
  assert.ok(calibrate(l, { x: 100, y: 50 }, { x: 300, y: 50 }, 400));
  assert.equal(l.underlay.scale, 2);
  assert.deepEqual([l.underlay.x, l.underlay.y], [100, 50]);
  // otro punto de anclaje: ese no se mueve
  assert.ok(calibrate(l, { x: 500, y: 250 }, { x: 600, y: 250 }, 50));
  assert.equal(l.underlay.scale, 1);
  assert.deepEqual([l.underlay.x, l.underlay.y], [300, 150]);
  assert.equal(calibrate(l, { x: 1, y: 1 }, { x: 1, y: 1 }, 100), false, 'puntos iguales');
  assert.equal(calibrate(l, { x: 0, y: 0 }, { x: 100, y: 0 }, 0), false, 'distancia cero');
  assert.deepEqual(underlayRect(l.underlay), { x: 300, y: 150, w: 1000, h: 500 });
});

test('el fondo empieza midiendo 10 m de ancho y se puede regular, bloquear y quitar', () => {
  const h = newHouse(); const l = h.levels[0];
  const u = setUnderlay(l, { assetId: 'aaaa1111', kind: 'image', name: 'x', srcW: 2000, srcH: 1000 });
  assert.equal(underlayRect(u).w, 1000);
  patchUnderlay(l, { opacity: 5 }); assert.equal(u.opacity, 1);
  patchUnderlay(l, { opacity: 0 }); assert.equal(u.opacity, 0.1);
  assert.equal(patchUnderlay(l, { scale: -1 }), false);
  removeUnderlay(l); assert.equal(l.underlay, null);
  assert.equal(patchUnderlay(l, { x: 1 }), false);
});

test('el fondo y su contenido viajan dentro del archivo y se reconstruyen al abrirlo', () => {
  const h = newHouse(); const l = h.levels[0];
  const asset = { kind: 'dxf', segs: [[0, 0, 100, 0], [100, 0, 100, 100]], w: 100, h: 100 };
  putAsset('fileasset1', asset);
  setUnderlay(l, { assetId: 'fileasset1', kind: 'dxf', name: 'plano.dxf', srcW: 100, srcH: 100, scale: 5 });
  const text = houseToFileText(h, bundleAssets(h));
  assert.equal(Object.keys(assetsFromFileText(text)).length, 1);
  const back = houseFromFileText(text);
  assert.equal(back.levels[0].underlay.scale, 5);
  assert.equal(restoreAssets(assetsFromFileText(text)), 1);
  assert.deepEqual(getAsset('fileasset1').segs, asset.segs);
  assert.deepEqual(assetsFromFileText(houseToFileText(newHouse())), {}, 'sin fondo no hay contenido');
  assert.deepEqual(assetsFromFileText('no es json'), {});
});

test('un fondo con datos dañados o peligrosos se descarta al abrir', () => {
  const h = newHouse();
  const raw = JSON.parse(houseToFileText(h));
  for (const bad of [{ assetId: '../../x', scale: 1, srcW: 1, srcH: 1, x: 0, y: 0 }, { assetId: 'okok1234', scale: 0, srcW: 1, srcH: 1, x: 0, y: 0 }, { assetId: 'okok1234', scale: 1, srcW: 1, srcH: 1, x: 'a', y: 0 }, 'texto']) {
    raw.house.levels[0].underlay = bad;
    assert.equal(houseFromFileText(JSON.stringify(raw)).levels[0].underlay, null);
  }
  restoreAssets({ evil1234: { kind: 'image', src: 'data:image/svg+xml;base64,AAAA', w: 1, h: 1 } });
  assert.equal(getAsset('evil1234'), null);
});

test('el fondo se dibuja bajo la grilla y el plano; sin contenido se marca el recuadro', () => {
  const h = newHouse(); const l = h.levels[0];
  const u = setUnderlay(l, { assetId: 'img12345', kind: 'image', name: 'x', srcW: 100, srcH: 50, scale: 4, x: 10, y: 20 });
  const img = underlaySvg(u, { kind: 'image', src: 'data:image/jpeg;base64,AAAA', w: 100, h: 50 }, 1);
  assert.match(img, /<image href="data:image\/jpeg;base64,AAAA" x="10" y="20" width="400" height="200" opacity="0.5"/);
  assert.match(underlaySvg(u, null, 1), /stroke-dasharray/);
  assert.equal(underlaySvg(null, null, 1), '');
  const dxfSvg = underlaySvg({ ...u, kind: 'dxf' }, { kind: 'dxf', segs: [[0, 0, 10, 0]], w: 10, h: 1 }, 1);
  assert.match(dxfSvg, /M10 20L50 20/);
  const svg = renderHouse({ level: l, below: null, analysis: analyzeLevel(l), view: { x: 0, y: 0, w: 500, h: 400 }, px: 1, underlay: img });
  assert.ok(svg.indexOf('<image') < svg.indexOf('<path'), 'el fondo queda debajo de la grilla');
});
