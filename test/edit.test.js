import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newHouse, addWall, placeOpening, addStair, THICK } from '../app/house/model.js';
import { moveItems, cloneItems, deleteItems, itemsInRect, allItems, unionBounds, includes } from '../app/house/edit.js';
import { INSTALLATIONS } from '../app/installations/registry.js';

function house() {
  const h = newHouse();
  const l = h.levels[0];
  for (const w of [[0, 0, 800, 0], [0, 600, 800, 600], [0, 0, 0, 600], [800, 0, 800, 600]]) addWall(h, l, { x1: w[0], y1: w[1], x2: w[2], y2: w[3], thick: THICK.exterior });
  addWall(h, l, { x1: 500, y1: 0, x2: 500, y2: 600, thick: THICK.interior });
  return { h, l };
}
const wallItem = (l, f) => ({ type: 'wall', id: l.walls.find(f).id });

test('mover un muro estira los que nacen en sus extremos y lleva sus aberturas', () => {
  const { h, l } = house();
  const door = placeOpening(h, l, l.walls.find((w) => w.x1 === 500).id, 300, 'door');
  const tab = wallItem(l, (w) => w.x1 === 500);
  moveItems(l, [tab], 100, 0);
  const t = l.walls.find((w) => w.id === tab.id);
  assert.deepEqual([t.x1, t.x2], [600, 600]);
  const north = l.walls.find((w) => w.y1 === 0 && w.x2 > 700);
  assert.equal(north.x2, 800); // el muro norte no se toca porque el tabique no nace en sus extremos
  assert.equal(l.openings.find((o) => o.id === door.id).wall, tab.id);
  const east = wallItem(l, (w) => w.x1 === 800 && w.y1 === 0);
  moveItems(l, [east], 100, 50); // el desplazamiento en el eje del propio muro no estira a los vecinos
  const top = l.walls.find((w) => w.y1 === 0 && w.x1 === 0);
  const eastWall = l.walls.find((w) => w.id === east.id);
  assert.deepEqual([top.x2, eastWall.x1, eastWall.y1], [900, 900, 50]);
});

test('una abertura elegida sola se desliza por su muro sin salirse ni pisar a otra', () => {
  const { h, l } = house();
  const wid = l.walls.find((w) => w.y1 === 0 && w.x2 === 800).id;
  const a = placeOpening(h, l, wid, 200, 'door');
  const b = placeOpening(h, l, wid, 600, 'window');
  moveItems(l, [{ type: 'opening', id: a.id }], 100, 999);
  assert.equal(a.pos, 260);
  moveItems(l, [{ type: 'opening', id: b.id }], -200, 0);
  assert.equal(b.pos, 540); // pisaría la puerta: se queda
  moveItems(l, [{ type: 'opening', id: b.id }], 3000, 0);
  assert.equal(b.pos, 800 - b.width - 10); // y no se sale del muro
});

test('duplicar un muro lleva sus aberturas; duplicar etiquetas y escaleras las corre', () => {
  const { h, l } = house();
  const tab = l.walls.find((w) => w.x1 === 500);
  placeOpening(h, l, tab.id, 300, 'door');
  const st = addStair(h, l, { x: 100, y: 100 });
  l.labels.push({ id: 't1', x: 50, y: 50, text: 'Sala' });
  const made = cloneItems(h, l, l, [{ type: 'wall', id: tab.id }, { type: 'stair', id: st.id }, { type: 'label', id: 't1' }], 20, 20);
  assert.equal(made.length, 4); // muro, su puerta, etiqueta y escalera
  assert.equal(l.walls.length, 6);
  assert.equal(l.openings.length, 2);
  assert.equal(l.openings[1].wall, made.find((m) => m.type === 'wall').id);
  assert.deepEqual([l.stairs[1].x, l.stairs[1].y], [120, 120]);
  assert.equal(new Set(l.walls.map((w) => w.id)).size, 6);
});

test('copiar entre niveles y borrar elementos', () => {
  const { h, l } = house();
  const upper = { ...structuredClone(l), id: 'nX', walls: [], openings: [], labels: [], stairs: [] };
  h.levels.push(upper);
  const made = cloneItems(h, upper, l, allItems(l, null).filter((i) => i.type === 'wall'), 0, 0);
  assert.equal(upper.walls.length, 5);
  assert.equal(made.length, 5);
  deleteItems(upper, made.slice(0, 2));
  assert.equal(upper.walls.length, 3);
});

test('el recuadro elige por ventana (adentro) o por cruce (toca)', () => {
  const { l } = house();
  const rect = { x: -50, y: -50, w: 600, h: 700 }; // contiene el muro oeste y el tabique, corta norte y sur
  const win = itemsInRect(l, null, rect, false);
  const cross = itemsInRect(l, null, rect, true);
  assert.equal(win.filter((i) => i.type === 'wall').length, 2);
  assert.equal(cross.filter((i) => i.type === 'wall').length, 4);
  assert.ok(includes(cross, { type: 'wall', id: l.walls[0].id }));
  assert.deepEqual(unionBounds(l, allItems(l, null), null), { x: -15, y: -15, w: 830, h: 630 });
});

test('los puntos de instalación se mueven, copian y borran por el adaptador de la capa', () => {
  const { h, l } = house();
  const api = INSTALLATIONS.electric;
  const p = api.add(h, l, { type: 'luz', x: 200, y: 200 });
  moveItems(l, [{ type: 'point', id: p.id }], 100, 50, api);
  assert.deepEqual([p.x, p.y], [300, 250]);
  const made = cloneItems(h, l, l, [{ type: 'point', id: p.id }], 50, 0, api);
  assert.equal(api.points(l).length, 2);
  assert.deepEqual([api.points(l)[1].x, api.points(l)[1].y], [350, 250]);
  deleteItems(l, made, api);
  assert.equal(api.points(l).length, 1);
  assert.equal(itemsInRect(l, api, { x: 250, y: 200, w: 100, h: 100 }, false).length, 1);
});
