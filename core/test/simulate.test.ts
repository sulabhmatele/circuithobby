import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCatalog } from '../src/catalog.ts';
import type { Circuit, Part } from '../src/circuit.ts';
import { allChecks, simulate, simulatedChecks } from '../src/simulate.ts';
import type { Choices } from '../src/simulate.ts';
import { loadCatalogEntries, loadFixture } from './helpers.ts';

const catalog = createCatalog(loadCatalogEntries(), { minReviews: 2 });

// "R1 resistor 330", "Q1 BC547", and "VCC: R1.1 Q1.C".
function circuit(parts: string[], nets: string[], supplies: Record<string, number> = {}): Circuit {
  const KINDS = /^(resistor|led|diode|zener|capacitor|capacitor-polarized|photoresistor|lamp)$/;
  return {
    format: 'circuitplan/circuit@0',
    title: 'Test',
    supplies: Object.entries(supplies).map(([net, volts]) => ({ net, volts })),
    parts: parts.map((line): Part => {
      const [ref, what, value] = line.split(' ');
      return { ref, ...(KINDS.test(what) ? { kind: what as Part['kind'] } : { kind: 'ic' as const, part: what }), ...(value ? { value } : {}) };
    }),
    nets: nets.map((line) => ({ name: line.slice(0, line.indexOf(':')), pins: line.slice(line.indexOf(':') + 2).split(' ') })),
  };
}
const run = (c: Circuit, choices?: Choices) => simulate(c, catalog, choices)!;
const volts = (c: Circuit, net: string, choices?: Choices) => run(c, choices).wires.find((w) => w.net === net)!.volts;
const part = (c: Circuit, ref: string, choices?: Choices) => run(c, choices).parts.find((p) => p.ref === ref)!;
const near = (got: number | undefined, want: number, within: number) => assert.ok(got !== undefined && Math.abs(got - want) <= within, `${got}, not ${want}`);
const codes = (c: Circuit) => simulatedChecks(c, catalog).map((f) => f.code);

const divider = circuit(['R1 resistor 10k', 'R2 resistor 20k'], ['V: R1.1', 'MID: R1.2 R2.1', 'GND: R2.2'], { V: 9, GND: 0 });

test('a divider gives what its resistors say, by Ohm’s law', () => {
  near(volts(divider, 'MID'), 6, 0.001);
  near(part(divider, 'R1').milliamps, 0.3, 0.001);
  near(part(divider, 'R1').watts, 0.0009, 1e-5);
});

test('an LED takes about 2 V, and its resistor the rest', () => {
  const c = circuit(['R1 resistor 470', 'D1 led red'], ['V: R1.1', 'L: R1.2 D1.A', 'GND: D1.K'], { V: 9, GND: 0 });
  near(part(c, 'D1').milliamps, 14.9, 0.5);
  assert.equal(part(c, 'D1').lit, 'lit');
  const back = circuit(['R1 resistor 470', 'D1 led red'], ['V: R1.1', 'L: R1.2 D1.K', 'GND: D1.A'], { V: 9, GND: 0 });
  assert.equal(part(back, 'D1').lit, 'off');
});

test('a regulator holds its voltage: 5 V, or what the resistors of an LM317 set', () => {
  const fixed = circuit(['U1 LM7805CT', 'R1 resistor 1k'], ['V: U1.INPUT', 'O: U1.OUTPUT R1.1', 'GND: U1.GND R1.2'], { V: 9, GND: 0 });
  const names = catalog.entry('LM7805CT')!.pins.map((p) => p.name);
  fixed.nets[0].pins = [`U1.${names.find((n) => /^I/.test(n))}`];
  fixed.nets[1].pins[0] = `U1.${names.find((n) => /^O/.test(n))}`;
  fixed.nets[2].pins[0] = `U1.${names.find((n) => /^(G|C)/.test(n))}`;
  near(volts(fixed, 'O'), 5, 0.05);
  const set = circuit(['U1 LM317KCS', 'R1 resistor 240', 'R2 resistor 720'], ['V: U1.INPUT', 'O: U1.OUTPUT R1.1', 'A: U1.ADJUST R1.2 R2.1', 'GND: R2.2'], { V: 12, GND: 0 });
  near(volts(set, 'O'), 5, 0.1);
});

test('a button, a board’s pin and a light sensor do what is chosen', () => {
  const button = circuit(['S1 B3F-1000', 'R1 resistor 470', 'D1 led red'], ['V: S1.1', 'A: S1.3 R1.1', 'L: R1.2 D1.A', 'GND: D1.K'], { V: 9, GND: 0 });
  assert.equal(part(button, 'D1').lit, 'off');
  assert.equal(part(button, 'D1', { S1: 'closed' }).lit, 'lit');
  const blink = loadFixture('arduino-blink');
  assert.equal(part(blink, 'D1').lit, 'lit');
  assert.equal(part(blink, 'D1', { 'U1.D13': 'low' }).lit, 'off');
  const night = circuit(['R1 resistor 47k', 'R2 photoresistor', 'R3 resistor 470', 'D1 led white', 'Q1 BC547'], ['V: R1.1 R3.1', 'B: R1.2 R2.1 Q1.B', 'L: R3.2 D1.A', 'C: D1.K Q1.C', 'GND: R2.2 Q1.E'], { V: 9, GND: 0 });
  assert.equal(part(night, 'D1').lit, 'off');
  assert.equal(part(night, 'D1', { R2: 'dark' }).lit, 'lit');
});

test('what the rules alone miss is found: a wrong divider, a weak base, too small a transistor', () => {
  const swapped = circuit(['U1 RPI-3B', 'R1 resistor 1k', 'R2 resistor 2k'], ['5V: U1.5V R2.1', 'IN: R2.2 R1.1 U1.GP17', 'GND: U1.GND R1.2']);
  assert.deepEqual(codes(swapped), []);
  const wrong = circuit(['U1 RPI-3B', 'R1 resistor 1k', 'R2 resistor 10k'], ['5V: U1.5V R1.1', 'IN: R2.1 R1.2 U1.GP17', 'GND: U1.GND R2.2']);
  assert.deepEqual(codes(wrong), ['PIN_OVERVOLTAGE']);

  const load = (chip: string, base: string, ohms: string) =>
    circuit([`Q1 ${chip}`, `R1 resistor ${base}`, `R2 resistor ${ohms}`], ['V: R1.1 R2.1', 'B: R1.2 Q1.B', 'C: R2.2 Q1.C', 'GND: Q1.E'], { V: 9, GND: 0 });
  assert.ok(codes(load('BC547', '1M', '1k')).includes('TRANSISTOR_HALF_ON'));
  assert.ok(codes(load('BC547', '1k', '22')).includes('TRANSISTOR_OVERLOADED'));
  assert.ok(!codes(load('PN2222A', '1k', '22')).includes('TRANSISTOR_OVERLOADED'));
});

test('a button that shorts the supply is found though it is not pressed, and says when', () => {
  const c = circuit(['S1 B3F-1000', 'R1 resistor 1k'], ['V: S1.1 R1.1', 'GND: S1.3 R1.2'], { V: 5, GND: 0 });
  const [found] = simulatedChecks(c, catalog);
  assert.equal(found.code, 'SHORT');
  assert.equal(found.when, 'S1: pressed');
  assert.match(allChecks(c, catalog).map((x) => x.message).join(), /short/i);
});

test('nothing is guessed: parts with no model are named, and what they decide is not known', () => {
  const c = circuit(['U1 SN74HC595N', 'R1 resistor 330', 'D1 led red'], ['V: U1.VCC', 'Q: U1.QA R1.1', 'L: R1.2 D1.A', 'GND: U1.GND D1.K'], { V: 5, GND: 0 });
  const now = run(c);
  assert.deepEqual(now.left, ['U1']);
  assert.equal(now.wires.find((w) => w.net === 'Q')!.why, 'unknown');
  assert.equal(now.parts.length, 0);
  // The capacitor of a timer never settles.
  const timer = run(loadFixture('ne555-blinker')).wires;
  assert.ok(timer.some((w) => w.why === 'unknown'));
  // And with no supply, or one with no voltage, there is nothing to work out.
  assert.equal(simulate({ ...divider, supplies: [] }, catalog), undefined);
});

test('the rules stand when a circuit cannot be worked out, and nothing is said twice', () => {
  const bare = circuit(['D1 led red'], ['V: D1.A', 'GND: D1.K'], { V: 9, GND: 0 });
  const found = allChecks(bare, catalog);
  assert.equal(found.filter((x) => x.refs.includes('D1')).length, 1);
  const broken = circuit(['R1 resistor 1k'], ['V: R1.1 R9.7', 'GND: R1.2'], { V: 9, GND: 0 });
  assert.doesNotThrow(() => allChecks(broken, catalog));
});

test('the ready circuits have nothing for the simulation to find', () => {
  for (const name of ['first-light', 'ne555-blinker', 'two-led-flasher', 'arduino-blink']) assert.deepEqual(simulatedChecks(loadFixture(name), catalog), [], name);
});

test('a button to ground is read with the pull-up its program switches in', () => {
  const c = circuit(['U1 RPI-3B', 'S1 B3F-1000'], ['IN: U1.GP27 S1.1', 'GND: U1.GND S1.3']);
  assert.equal(run(c).controls.find((x) => x.id === 'U1.GP27')!.value, 'pullup');
  near(volts(c, 'IN'), 3.3, 0.01);
  near(volts(c, 'IN', { S1: 'closed' }), 0, 0.01);
  assert.equal(run(c, { 'U1.GP27': 'input' }).wires.find((w) => w.net === 'IN')!.why, 'floating');
  assert.deepEqual(codes(c), []);
});
