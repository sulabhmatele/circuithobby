import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { Circuit } from '../src/circuit.ts';
import { expectedText, measurePoints, partTests, verdictOn } from '../src/measure.ts';
import { testPrograms, usedPins } from '../src/test-programs.ts';
import { readCatalogFiles } from '../../server/catalog-files.ts';
import { libraryFrom } from '../../server/tools.ts';

const { catalog } = libraryFrom(readCatalogFiles());
const folder = new URL('../../projects/', import.meta.url);
const project = (name: string) => (JSON.parse(readFileSync(new URL(`${name}.json`, folder), 'utf8')) as { circuit: Circuit }).circuit;
const all = readdirSync(folder).map((f) => project(f.replace('.json', '')));

test('it says where to measure and what to read, the supply first', () => {
  const points = measurePoints(project('night-light'), catalog);
  assert.ok(points[0].supply);
  assert.deepEqual(points[0].states.map(expectedText), ['9 V']);
  const base = points.find((p) => p.at.includes('Q1 base'))!;
  assert.deepEqual(base.states.map((s) => s.when), ['R2 in light', 'R2 in the dark']);
  assert.ok(base.states[1].volts > 0.6 && base.states[1].volts < 0.8);
});

test('ground is no place to measure, and a circuit on mains has none', () => {
  for (const c of all) {
    const points = measurePoints(c, catalog);
    // The mood light has no supply on the breadboard, only pins whose voltage the program changes all the time.
    assert.ok(points.length > 0 || c.title === 'Mood light for your phone', c.title);
    const ground = c.supplies.find((s) => s.volts === 0)?.net ?? 'GND';
    assert.ok(points.every((p) => p.net !== ground && p.states.every((s) => Number.isFinite(s.volts))), c.title);
  }
  assert.deepEqual(measurePoints({ ...project('night-light'), runsOn: { is: 'mains', words: '230V AC' } }, catalog), []);
});

test('a reading is told apart: right, nothing, too low, too high, probes swapped', () => {
  const [supply] = measurePoints(project('night-light'), catalog);
  const said = (v: number) => verdictOn(supply, supply.states[0], v).verdict;
  assert.deepEqual([said(9.2), said(0), said(4), said(14)], ['right', 'none', 'low', 'high']);
  assert.match(verdictOn(supply, supply.states[0], -9).say, /swapped/);
});

test('parts tested the same way share one line, and a resistor says what it should read', () => {
  const tests = partTests(project('pi-traffic-light'), catalog);
  assert.deepEqual(tests.find((t) => t.what === 'LED')!.refs, ['D1', 'D2', 'D3']);
  assert.match(tests.find((t) => t.what === 'Resistor 330')!.good, /297 and 363/);
});

test('a pin is an output only where it drives something', () => {
  const use = (name: string) => Object.fromEntries(usedPins(project(name), catalog, 'U1').map((p) => [p.name, p.use]));
  assert.deepEqual(use('pi-reaction-game'), { GP17: 'output', GP27: 'input', GP22: 'input' });
  assert.deepEqual(use('jetson-visitor-light'), { GPIO09: 'output' });
  assert.deepEqual(use('tea-light'), { A0: 'analog', D8: 'output', D9: 'output', D10: 'output' });
  // Joined to a chip, whose own output may be on it.
  const chip: Circuit = {
    ...project('pi-reaction-game'),
    parts: [{ ref: 'U1', kind: 'ic', part: 'RPI-3B' }, { ref: 'U2', kind: 'ic', part: 'SN74HC00N' }],
    nets: [{ name: 'A', pins: ['U1.GP17', 'U2.1A'] }, { name: 'GND', pins: ['U1.GND', 'U2.GND'] }],
  };
  assert.deepEqual(usedPins(chip, catalog, 'U1').map((p) => p.use), [undefined]);
  assert.ok(!testPrograms(chip, catalog).some((t) => t.id === 'outputs' || t.id === 'inputs'));
});

test('each board gets its own programs, with the pins of the circuit', () => {
  const programs = (name: string) => testPrograms(project(name), catalog);
  assert.deepEqual(programs('photo-booth').map((t) => t.id), ['board', 'outputs', 'inputs', 'i2c', 'camera', 'camera-program']);
  assert.match(programs('photo-booth')[1].code, /17: "LED D1"/);
  assert.match(programs('photo-booth')[2].code, /23: \("button S1", True\)/);
  // The Jetson counts the pins of its header.
  assert.match(programs('jetson-blink')[1].code, /7: "MOSFET Q1"/);
  assert.ok(programs('jetson-blink').find((t) => t.id === 'camera')!.wrong.some((w) => /IMX708/.test(w)));
  assert.match(programs('auto-off-switch')[1].code, /PINS\[\] = \{7\}/);
  assert.deepEqual(testPrograms(project('night-light'), catalog), []);
});
