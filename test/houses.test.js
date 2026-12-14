import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { newHouse } from '../app/house/model.js';
import { listHouses, saveHouseAs, loadSavedHouse, houseText, deleteSavedHouse, MAX_HOUSES } from '../app/projects/houses.js';
import { generateHouse, TEMPLATES } from '../app/house/generate.js';

beforeEach(() => {
  const mem = new Map();
  /** @type {any} */ (globalThis).localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => { mem.set(k, v); }, removeItem: (k) => mem.delete(k) };
});

test('se guarda, se lista con el más reciente primero y se abre igual a como se guardó', () => {
  const g = generateHouse(TEMPLATES[1]).house;
  const a = saveHouseAs(g, 'Casa Pérez', null, { now: new Date('2026-01-01') });
  const b = saveHouseAs(newHouse(), '  Otra  ', null, { now: new Date('2026-02-01') });
  assert.ok(a.ok && b.ok);
  assert.deepEqual(listHouses().map((h) => h.name), ['Otra', 'Casa Pérez']);
  assert.equal(loadSavedHouse(a.id).levels[0].walls.length, g.levels[0].walls.length);
});

test('guardar con el mismo id reemplaza en vez de duplicar', () => {
  const a = saveHouseAs(newHouse(), 'Uno');
  saveHouseAs(generateHouse(null).house, 'Uno v2', null, { id: a.id });
  assert.equal(listHouses().length, 1);
  assert.equal(listHouses()[0].name, 'Uno v2');
});

test('hay un máximo y las más viejas se descartan', () => {
  for (let i = 0; i < MAX_HOUSES + 5; i++) saveHouseAs(newHouse(), `c${i}`, null, { now: new Date(2026, 0, 1, 0, i) });
  assert.equal(listHouses().length, MAX_HOUSES);
  assert.equal(listHouses()[0].name, `c${MAX_HOUSES + 4}`);
});

test('borrar quita solo esa casa; datos dañados no rompen la lista', () => {
  const a = saveHouseAs(newHouse(), 'A'), b = saveHouseAs(newHouse(), 'B');
  deleteSavedHouse(a.id);
  assert.deepEqual(listHouses().map((h) => h.name), ['B']);
  globalThis.localStorage.setItem('orvex.houses.v1', '{{{');
  assert.deepEqual(listHouses(), []);
  globalThis.localStorage.setItem('orvex.houses.v1', JSON.stringify([{ id: 'x', text: 'no es una casa', name: 'N', updated: '2026-01-01' }, 5, null]));
  assert.equal(loadSavedHouse('x'), null);
  assert.equal(houseText('nada'), null);
  void b;
});

test('si el almacenamiento está lleno avisa en vez de fallar', () => {
  globalThis.localStorage.setItem = () => { throw new Error('quota'); };
  const r = saveHouseAs(newHouse(), 'X');
  assert.equal(r.ok, false);
  assert.match(r.reason, /lugar/);
});
