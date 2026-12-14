import { test } from 'node:test';
import assert from 'node:assert/strict';
import { on, emit } from '../app/state.js';

test('un manejador que falla no impide que corran los demás', () => {
  const seen = [];
  const original = console.error;
  console.error = () => {};
  on('prueba:evento', () => { throw new Error('falla a propósito'); });
  on('prueba:evento', () => seen.push('segundo'));
  emit('prueba:evento');
  console.error = original;
  assert.deepEqual(seen, ['segundo']);
});
