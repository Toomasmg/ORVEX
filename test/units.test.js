import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fmtM, metersText, metersComma, roundCm } from '../app/units.js';

test('las medidas se redondean al centímetro como en un plano (la mitad sube)', () => {
  assert.equal(fmtM(277.5), '2,78 m'); // toFixed daba 2,77
  assert.equal(fmtM(370), '3,70 m');
  assert.equal(fmtM(0.5), '0,01 m');
  assert.equal(fmtM(1234.4), '12,34 m');
  assert.equal(metersText(115), '1.15');
  assert.equal(metersComma(2.5), '0,03');
  assert.equal(roundCm(392.5), 393);
});

test('las medidas de ambientes de la grilla de 2,5 cm se muestran sin perder el medio centímetro', () => {
  for (let cm = 100; cm <= 1200; cm += 2.5) {
    const shown = Number(metersText(cm)) * 100;
    assert.ok(Math.abs(shown - cm) <= 0.5 + 1e-6, `${cm} → ${shown}`);
  }
});
