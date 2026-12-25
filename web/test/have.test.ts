import assert from 'node:assert/strict';
import { test } from 'node:test';
import { added, asSeen, typed, withCount, without } from '../src/have/parts.ts';

test('what is typed becomes one part each', () => {
  assert.deepEqual(typed('LED, red, resistor 2,2k\nBC547;  '), ['LED, red', 'resistor 2,2k', 'BC547']);
});

test('a part that is there already is not added twice, and keeps the higher count', () => {
  assert.deepEqual(added(['LED, red × 3', 'BC547'], ['led, red × 5', 'bc547', ' ', 'Buzzer']), ['led, red × 5', 'BC547', 'Buzzer']);
  assert.deepEqual(added(['BC547 × 2'], ['BC547']), ['BC547 × 2']);
  assert.deepEqual(without(['LED, red × 3', 'BC547'], 'LED, red'), ['BC547']);
  assert.equal(withCount('BC547', 1), 'BC547');
});

test('only what is certain is ticked, and it comes first', () => {
  const part = (name: string, sure: boolean) => ({ name, sure, count: 1, or: [] });
  assert.deepEqual(asSeen([part('A', false), part('B', true)]).map((s) => [s.name, s.take]), [['B', true], ['A', false]]);
});
