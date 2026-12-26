// The Arduino Mega and the micro:bit beside the breadboard, a Raspberry Pi's breakout board on it, and lights in a row.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCatalog } from '../src/catalog.ts';
import { CIRCUIT_FORMAT } from '../src/circuit.ts';
import type { Circuit } from '../src/circuit.ts';
import { PlacementError, placeCircuit } from '../src/place.ts';
import { buildSteps, lookFor, looksFixed } from '../src/steps.ts';
import { verifyPlacement } from '../src/verify.ts';
import { loadCatalogEntries } from './helpers.ts';

const catalog = createCatalog(loadCatalogEntries(), { minReviews: 2 });

// An LED with its resistor on each of these pins, in this order.
const lights = (part: string, pins: string[]): Circuit => ({
  format: CIRCUIT_FORMAT,
  title: 'Lights',
  supplies: [],
  parts: [
    { ref: 'U1', kind: 'ic', part },
    ...pins.map((_, i) => ({ ref: `R${i + 1}`, kind: 'resistor' as const, value: '220' })),
    ...pins.map((_, i) => ({ ref: `D${i + 1}`, kind: 'led' as const, value: 'red' })),
  ],
  nets: [
    ...pins.flatMap((pin, i) => [
      { name: `P${i + 1}`, pins: [`U1.${pin}`, `R${i + 1}.1`] },
      { name: `L${i + 1}`, pins: [`R${i + 1}.2`, `D${i + 1}.A`] },
    ]),
    { name: 'GND', pins: ['U1.GND', ...pins.map((_, i) => `D${i + 1}.K`)] },
  ],
});
const place = (c: Circuit) => {
  const placement = placeCircuit(c, catalog);
  assert.deepEqual(verifyPlacement(c, catalog, placement), []);
  return placement;
};

test('lights in a row stand in the order of their names, left to right', () => {
  for (const [part, pins] of [
    ['RPI-3B', ['GP5', 'GP6', 'GP13', 'GP19', 'GP12', 'GP16', 'GP20', 'GP21']],
    ['ARDUINO-UNO', ['D9', 'D3', 'D11', 'D5', 'D7']],
    ['ARDUINO-MEGA', ['D22', 'D24', 'D26', 'D28', 'D30', 'D32']],
  ] as const) {
    const at = place(lights(part, [...pins])).parts.filter((p) => p.kind === 'led').map((p) => p.legs[0].hole.col);
    assert.equal(at.length, pins.length);
    assert.deepEqual(at, [...at].sort((a, b) => a - b), part);
  }
});

test('a wire of a micro:bit has a clip for its ring', () => {
  const c = lights('MICROBIT-V2', ['P0', 'P1']);
  const wires = buildSteps(c, catalog, place(c)).filter((s) => /^Wire U1/.test(s.title));
  assert.deepEqual(wires.map((s) => s.title).sort(), ['Wire U1 pin GND', 'Wire U1 pin P0', 'Wire U1 pin P1']);
  for (const s of wires) assert.match(s.detail, /^Crocodile clip to male jumper wire/);
});

test("a breakout board's rails carry 5 V, 3.3 V and ground, and the board fits one way round", () => {
  const c = lights('RPI-BREAKOUT', ['GP17', 'GP27']);
  const p = place(c);
  assert.deepEqual(p.rails, { 'top+': null, 'top-': 'GND', 'bottom+': null, 'bottom-': 'GND' });
  assert.equal(looksFixed(p), true);
  assert.deepEqual(lookFor(p, { rails: { top: 'red-blue', bottom: 'red-blue' }, lettering: 'a-top' }), { rails: { top: 'blue-red', bottom: 'blue-red' }, lettering: 'j-top' });
  assert.equal(looksFixed(place(lights('RPI-3B', ['GP17', 'GP27']))), false);
});

test('no other supply goes on the rails beside a breakout board', () => {
  const c = lights('RPI-BREAKOUT', ['GP17']);
  const more: Circuit = { ...c, supplies: [{ net: 'V9', volts: 9 }, { net: 'GND', volts: 0 }], parts: [...c.parts, { ref: 'R9', kind: 'resistor', value: '10k' }], nets: [...c.nets.slice(0, -1), { name: 'V9', pins: ['R9.1'] }, { name: 'GND', pins: [...c.nets.at(-1)!.pins, 'R9.2'] }] };
  assert.throws(() => placeCircuit(more, catalog), (e) => e instanceof PlacementError && e.code === 'UNSUPPORTED_SUPPLIES');
});
