// Single-board computers with a 40-pin header: the Raspberry Pi 2B, 3B, 4B, 5 and Zero 2 W and the Jetson Nano and Orin Nano.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { socketOf } from '../src/beside.ts';
import { cameraGuide } from '../src/cameras.ts';
import { createCatalog } from '../src/catalog.ts';
import { electricalChecks } from '../src/checks.ts';
import { CIRCUIT_FORMAT } from '../src/circuit.ts';
import type { Circuit } from '../src/circuit.ts';
import { matchPart } from '../src/naming.ts';
import { placeCircuit } from '../src/place.ts';
import { buildSteps } from '../src/steps.ts';
import { validateCircuit } from '../src/validate.ts';
import { verifyPlacement } from '../src/verify.ts';
import { loadCatalogEntries } from './helpers.ts';

const catalog = createCatalog(loadCatalogEntries(), { minReviews: 2 });
const PIS = ['RPI-2B', 'RPI-3B', 'RPI-4B', 'RPI-5', 'RPI-ZERO-2W'];
const BOARDS = [...PIS, 'JETSON-NANO', 'JETSON-ORIN-NANO'];

const circuit = (parts: string[], nets: Record<string, string>, supplies: Record<string, number> = {}): Circuit => ({
  format: CIRCUIT_FORMAT,
  title: 'Test',
  supplies: Object.entries(supplies).map(([net, volts]) => ({ net, volts })),
  parts: parts.map((line) => {
    const [ref, kind, value] = line.split(' ');
    return kind === 'ic' ? { ref, kind, part: value } : { ref, kind: kind as Circuit['parts'][number]['kind'], ...(value ? { value } : {}) };
  }),
  nets: Object.entries(nets).map(([name, pins]) => ({ name, pins: pins.split(' ') })),
});
const codes = (c: Circuit) => electricalChecks(c, catalog).map((r) => `${r.severity}:${r.code}`);
const build = (c: Circuit) => {
  const placement = placeCircuit(c, catalog);
  assert.deepEqual(verifyPlacement(c, catalog, placement), []);
  return { placement, steps: buildSteps(c, catalog, placement) };
};
const blink = (part: string, pin: string) => circuit([`U1 ic ${part}`, 'R1 resistor 330', 'D1 led red'], { P: `U1.${pin} R1.1`, L: 'R1.2 D1.A', GND: 'D1.K U1.GND' });
// A MOSFET between a pin and an LED fed from the board's 3.3 V pin.
const switched = (part: string, pin: string) =>
  circuit([`U1 ic ${part}`, 'Q1 ic IRLZ44N', 'R1 resistor 220', 'R2 resistor 100k', 'D1 led red'], {
    G: `U1.${pin} Q1.G R2.1`,
    V3: 'U1.3V3 R1.1',
    L: 'R1.2 D1.A',
    D: 'D1.K Q1.D',
    GND: 'Q1.S R2.2 U1.GND',
  });

test('the header has pin 1 at the left of the near row, and pin 2 right behind it', () => {
  const at = (n: number) => {
    const s = socketOf('HAT40', 'U1', catalog.entry('RPI-3B')!.pins.find((p) => p.number === n)!);
    return [s.col, s.y, s.mark];
  };
  assert.deepEqual([1, 2, 39, 40].map(at), [[-22.5, 6, '1'], [-22.5, 5, '2'], [-3.5, 6, '39'], [-3.5, 5, '40']]);
});

test('all these boards have power and ground on the same pins of the header', () => {
  const power = (id: string) => catalog.entry(id)!.pins.filter((p) => p.volts !== undefined || p.type === 'ground').map((p) => `${p.number}:${p.volts ?? 0}`);
  assert.equal(power('RPI-3B').length, 12);
  for (const id of BOARDS) assert.deepEqual(power(id), power('RPI-3B'), id);
});

test('schematics name them as people do, and a bare number is never taken for a GPIO', () => {
  for (const [name, id] of [['Raspberry Pi 2', 'RPI-2B'], ['Pi Zero 2 W', 'RPI-ZERO-2W'], ['Raspberry Pi 3B', 'RPI-3B'], ['Raspberry Pi 4', 'RPI-4B'], ['Raspberry Pi 5', 'RPI-5'], ['Jetson Orin Nano', 'JETSON-ORIN-NANO']]) assert.equal(matchPart(name, catalog).entry?.id, id, name);
  assert.equal(catalog.entry('RPI-3B')!.pins.find((p) => p.number === 17)!.name, '3V3_2');
});

for (const id of PIS) {
  test(`${id}: an LED on a pin builds, each wire by the pin's number, on the board's own supply`, () => {
    const c = blink(id, 'GP17');
    assert.deepEqual(codes(c), []);
    assert.deepEqual(validateCircuit(c, catalog), []);
    const { steps } = build(c);
    const text = JSON.stringify(steps);
    assert.ok(steps.find((s) => s.title === 'Wire U1 pin GP17')!.notes[0].startsWith("The female end goes onto pin 11 (GP17) of U1's 40-pin header, in the odd row"));
    assert.doesNotMatch(text, /USB cable|over USB|USB socket/);
    assert.ok(steps[0].kit!.some((k) => k.label === catalog.entry(id)!.ownSupply));
    assert.ok(steps.some((s) => s.checklist?.includes('U1 is shut down and unplugged.')));
    const power = steps.find((s) => s.power)!;
    assert.deepEqual([power.at, power.power!.usb], [['U1 to its own power supply'], []]);
    assert.ok(power.notes.includes('Shut U1 down and unplug it before you move a wire.'));
  });
}

test('5 V on a 3.3 V pin is a danger on each of them', () => {
  for (const id of BOARDS) {
    const pin = id.startsWith('JETSON') ? 'GPIO09' : 'GP17';
    const c = circuit([`U1 ic ${id}`, 'R1 resistor 10k'], { V5: `U1.5V U1.${pin} R1.1`, GND: 'U1.GND R1.2' });
    const found = electricalChecks(c, catalog).filter((r) => r.code === 'BOARD_PIN_VOLTAGE');
    assert.deepEqual(found.map((r) => `${r.severity}: ${r.message}`), [`danger: U1 pin ${pin} takes at most 3.3 V and is on +5 V. Use 3.3 V.`], id);
  }
});

test("9 V on an Arduino's input is a danger, and its own 5 V is not", () => {
  for (const id of ['ARDUINO-UNO', 'ARDUINO-NANO']) {
    const on = (volts: number) => circuit([`U1 ic ${id}`, 'R1 resistor 10k'], { V: 'U1.A0 R1.1', GND: 'U1.GND R1.2' }, { V: volts, GND: 0 });
    assert.deepEqual(electricalChecks(on(9), catalog).map((r) => `${r.severity}: ${r.message}`), ['danger: U1 pin A0 takes at most 5.5 V and is on +9 V. Use 5 V.'], id);
    assert.deepEqual(codes(on(5)), [], id);
    assert.deepEqual(codes(on(3.3)), [], id);
  }
});

test("a Jetson's pin can't light an LED or drive a bipolar transistor, and a MOSFET puts it right", () => {
  const lamp = electricalChecks(blink('JETSON-ORIN-NANO', 'GPIO09'), catalog);
  assert.deepEqual(lamp.map((r) => `${r.severity}: ${r.message}`), ['warning: U1 pin GPIO09 gives almost no current, too little for D1. Put a MOSFET in between.']);
  const base = circuit(['U1 ic JETSON-ORIN-NANO', 'Q1 ic BC547', 'R1 resistor 1k', 'R2 resistor 220', 'D1 led red'], {
    P: 'U1.GPIO09 R1.1',
    B: 'R1.2 Q1.B',
    V3: 'U1.3V3 R2.1',
    L: 'R2.2 D1.A',
    C: 'D1.K Q1.C',
    GND: 'Q1.E U1.GND',
  });
  assert.deepEqual(codes(base), ['warning:BOARD_PIN_WEAK']);
  for (const [id, pin] of [['JETSON-ORIN-NANO', 'GPIO09'], ['RPI-3B', 'GP17']]) {
    assert.deepEqual(codes(switched(id, pin)), [], id);
    build(switched(id, pin));
  }
});

test("a Raspberry Pi's ID pins are kept free, and a button needs nothing but ground", () => {
  assert.deepEqual(codes(blink('RPI-4B', 'GP0')), ['danger:BOARD_RESERVED_PIN']);
  const button = circuit(['U1 ic RPI-5', 'S1 ic B3F-1000'], { P: 'U1.GP17 S1.1', GND: 'U1.GND S1.3' });
  assert.deepEqual(codes(button), []);
  build(button);
});

test('every one of them has a camera guide, and a Jetson says which cameras need a driver', () => {
  for (const id of BOARDS) assert.ok(cameraGuide(id)!.cameras.length > 0, id);
  assert.deepEqual(cameraGuide('JETSON-ORIN-NANO')!.cameras.filter((c) => c.works === 'driver').map((c) => c.camera), ['Camera Module 3']);
  assert.match(cameraGuide('RPI-3B')!.cable, /15-pin camera cable/);
  assert.match(cameraGuide('RPI-5')!.cable, /15-pin to 22-pin/);
  assert.equal(cameraGuide('ARDUINO-UNO'), undefined);
});
