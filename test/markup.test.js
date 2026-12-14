// El editor de casas busca sus piezas por id: que todas existan dentro de la vista de casa y no en otra parte de la página.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const html = readFileSync('app/index.html', 'utf8');
const start = html.indexOf('<main class="studio" id="house"');
const house = html.slice(start, html.indexOf('</main>', start));
const CREATED_BY_JS = new Set(['h-lot-checks', 'h-roof-res']); // se crean al dibujar el panel

test('cada id que usa la interfaz de casas está en la vista de casa', () => {
  const missing = [];
  for (const f of readdirSync('app/house/ui').filter((n) => n.endsWith('.js'))) {
    const src = readFileSync(`app/house/ui/${f}`, 'utf8');
    for (const [, id] of src.matchAll(/\$\('#([\w-]+)'\)/g)) {
      if (!CREATED_BY_JS.has(id) && !house.includes(`id="${id}"`)) missing.push(`${f}: #${id}`);
    }
  }
  assert.deepEqual(missing, []);
});

test('los paneles del lateral están todos dentro del lateral', () => {
  const aside = house.slice(house.indexOf('<aside class="st-side"'), house.indexOf('</aside>'));
  const all = [...house.matchAll(/data-panel="(\w+)"/g)].length;
  const inside = [...aside.matchAll(/data-panel="(\w+)"/g)].length;
  assert.equal(inside, all);
  const tabs = [...house.matchAll(/data-tab="(\w+)"/g)].map((m) => m[1]);
  for (const t of tabs) assert.ok(aside.includes(`data-panel="${t}"`), `falta el panel de ${t}`);
  assert.equal(html.match(/data-panel="site"/g).length, 1, 'el panel de terreno no debe repetirse en otra parte');
});
