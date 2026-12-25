// What to measure in a finished circuit that doesn't work: the voltage each place should have, worked
// out by the simulation (simulate.ts), what another voltage means, and how to test each part by
// itself. Nothing here is guessed: a place whose voltage can't be told is left out.

import { withBoardPower } from './boards.ts';
import type { Catalog, CatalogEntry } from './catalog.ts';
import type { Circuit, Part } from './circuit.ts';
import { netInWords } from './describe.ts';
import { powerOf } from './mains.ts';
import { said, simulate } from './simulate.ts';
import type { Choices, Control, Simulation } from './simulate.ts';
import { parseValue } from './values.ts';

export interface State {
  // When it reads this, if that depends on something: "S1 pressed".
  when?: string;
  volts: number;
}

export interface MeasurePoint {
  net: string;
  // Where the red probe can go, any one of these. The black one stays on ground.
  at: string[];
  supply: boolean;
  states: State[];
}

export const MOST_POINTS = 8;
// Less of a difference than this is no other reading.
const DIFFERENT = 0.4;

// A state as someone at the bench brings it about.
const BOARD_STATE: Record<string, string> = { high: 'on', low: 'off' };
function inWords(c: Control, value: string): string {
  const label = c.options.find((o) => o.value === value)?.label ?? value;
  return BOARD_STATE[value] ? `${c.label.replace(' pin ', ' ')} ${BOARD_STATE[value]}` : `${c.label} ${label.toLowerCase()}`;
}

// A pin that reads something isn't switched on and off by the program.
const reads = (c: Control) => c.value === 'input' || c.value === 'pullup';

export function measurePoints(drawn: Circuit, catalog: Catalog): MeasurePoint[] {
  // Nobody should put probes on these.
  if (powerOf(drawn)) return [];
  const work = (chosen: Choices): Simulation | undefined => {
    try {
      return simulate(drawn, catalog, chosen);
    } catch {
      return undefined;
    }
  };
  const first = work({});
  if (!first) return [];
  const powered = withBoardPower(drawn, catalog);
  const supplies = new Map(powered.supplies.map((s) => [s.net, s.volts]));
  const others = first.controls.filter((c) => !reads(c)).map((c) => ({ c, runs: c.options.filter((o) => o.value !== c.value && o.value !== 'input' && o.value !== 'pullup').map((o) => ({ value: o.value, sim: work({ [c.id]: o.value }) })) }));

  const volts = (sim: Simulation | undefined, net: string) => sim?.wires.find((w) => w.net === net)?.volts;
  const points = drawn.nets.flatMap((n): (MeasurePoint & { rank: number })[] => {
    const now = volts(first, n.name);
    const supply = supplies.get(n.name);
    if (now === undefined || supply === 0 || (n.pins.length < 2 && supply === undefined)) return [];
    const at = netInWords(drawn, catalog, n.name);
    if (supply !== undefined) return [{ net: n.name, at, supply: true, states: [{ volts: supply }], rank: 0 }];
    // The choice that changes it most, and what it reads each way.
    let states: State[] = [{ volts: now }];
    let most = DIFFERENT;
    for (const { c, runs } of others) {
      for (const { value, sim } of runs) {
        const then = volts(sim, n.name);
        if (then === undefined || Math.abs(then - now) <= most) continue;
        most = Math.abs(then - now);
        states = [{ when: inWords(c, c.value), volts: now }, { when: inWords(c, value), volts: then }];
      }
    }
    // A leg that does something comes before a wire that only passes current on.
    const acts = n.pins.some((p) => /\.(A|B|G|OUT|VOUT|COIL1)$/.test(p));
    return [{ net: n.name, at, supply: false, states, rank: states.length > 1 && acts ? 1 : acts ? 2 : 3 }];
  });
  return points
    .sort((a, b) => a.rank - b.rank)
    .slice(0, MOST_POINTS)
    .map(({ rank: _, ...p }) => p);
}

export type Verdict = 'right' | 'none' | 'low' | 'high';

// A typical part reads a little differently from the sum, and so does a cheap meter.
const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(0.3, Math.abs(b) * 0.15);

// What a reading says, and where to look next.
export function verdictOn(point: MeasurePoint, state: State, read: number): { verdict: Verdict; say: string } {
  if (near(read, state.volts)) return { verdict: 'right', say: 'As it should be. The fault is somewhere else.' };
  const none = Math.abs(read) < 0.2;
  if (Math.abs(read + state.volts) <= Math.max(0.3, Math.abs(state.volts) * 0.15)) return { verdict: 'low', say: 'The right number with the wrong sign: the two probes are swapped, or plus and minus are.' };
  if (point.supply) {
    if (none) return { verdict: 'none', say: 'No power gets here. Check the supply or USB cable, then the wire to this rail, and that a rail with a gap in the middle is joined.' };
    if (Math.abs(read) < Math.abs(state.volts)) return { verdict: 'low', say: 'The supply is pulled down. Switch it off at once: look for two wires that touch, a part the wrong way round, or an empty battery.' };
    return { verdict: 'high', say: 'Too much voltage. Switch it off before a part is damaged, and check what the supply is set to.' };
  }
  if (none) return { verdict: 'none', say: 'No voltage gets here. A leg or wire before this point is in the wrong hole or not pushed in, or this point touches ground.' };
  if (read < state.volts) return { verdict: 'low', say: 'Something takes too much here: a wrong resistor, two rows that touch, or a damaged part after this point.' };
  return { verdict: 'high', say: 'The current stops after this point: the next part is the wrong way round or broken, or its wire to ground is loose.' };
}

export const expectedText = (s: State): string => `${said(s.volts)} V`;

// --- each part by itself ---

export interface PartTest {
  refs: string[];
  what: string;
  how: string;
  // What a good one does.
  good: string;
}

const OUT = 'Take one leg out of the breadboard first.';

function testOf(p: Part, e: CatalogEntry | undefined): Omit<PartTest, 'refs'> | undefined {
  const { value } = p;
  switch (p.kind) {
    case 'led':
      return { what: 'LED', how: 'Set the meter to diode mode. Red probe on the long leg, black on the short one.', good: 'It glows faintly. The other way round nothing happens.' };
    case 'resistor': {
      const ohms = parseValue(value ?? '');
      return { what: `Resistor ${value ?? ''}`.trim(), how: `${OUT} Measure its resistance.`, good: ohms ? `Between ${said3(ohms * 0.9)} and ${said3(ohms * 1.1)} Ω.` : 'The value its colour bands say.' };
    }
    case 'diode':
      return { what: 'Diode', how: `${OUT} Diode mode, black probe on the side with the stripe.`, good: 'About 0.6 V one way, and no reading the other way.' };
    case 'zener':
      return { what: 'Zener diode', how: `${OUT} Diode mode, black probe on the side with the stripe.`, good: 'About 0.7 V. With no reading either way, or 0 V both ways, it is broken.' };
    case 'capacitor-polarized':
      return { what: 'Electrolytic capacitor', how: 'With the power off, look at its top and check the stripe is on the minus side.', good: 'A flat top and no smell. A bulging one, or one that was in backwards, goes in the bin.' };
    case 'photoresistor':
      return { what: 'Light sensor', how: `${OUT} Measure its resistance, then cover it with your hand.`, good: 'The resistance goes up a lot in the dark.' };
    case 'thermistor':
      return { what: 'Thermistor', how: `${OUT} Measure its resistance, then warm it between your fingers.`, good: 'The resistance changes slowly as it warms up.' };
    case 'lamp':
      return { what: 'Lamp', how: 'Take it out and measure its resistance.', good: 'A few ohms to a few hundred. No reading means the wire inside is broken.' };
    case 'battery':
      return { what: `Battery ${value ?? ''}`.trim(), how: 'Measure its voltage while the circuit is connected.', good: 'Close to what is printed on it. Much less with the circuit on means it is empty.' };
    case 'ic':
      break;
    default:
      return undefined;
  }
  switch (e?.family) {
    case 'button':
      return { what: 'Button', how: 'Power off, meter on continuity (the beep). Probes on the two legs your wires go to.', good: 'It beeps only while you press. If it always beeps, turn the button a quarter.' };
    case 'switch':
    case 'dipswitch':
      return { what: 'Switch', how: 'Power off, meter on continuity (the beep). Probes on the two legs your wires go to.', good: 'It beeps in one position and not in the other.' };
    case 'transistor': {
      const npn = e.polarity !== 'pnp';
      return { what: `Transistor ${e.partNumber}`, how: `Take it out. Diode mode, ${npn ? 'red' : 'black'} probe on the base, the other on the emitter, then on the collector.`, good: 'About 0.6 to 0.7 V both times. Near 0 V, or no reading, means it is broken.' };
    }
    case 'mosfet':
      return { what: `MOSFET ${e.partNumber}`, how: 'Take it out. Continuity between gate and source, and between gate and drain.', good: 'No beep. These parts die from static easily, so try another one if you have it.' };
    case 'potentiometer':
      return { what: `Knob ${value ?? ''}`.trim(), how: 'Power off. Measure the resistance from the middle leg to one end while you turn it.', good: 'It changes smoothly from almost 0 to its full value.' };
    case 'relay':
      return { what: 'Relay', how: 'Listen while the coil is switched on, and measure the voltage across the coil.', good: 'A click each time. The right voltage without a click means the relay is broken.' };
    case 'buzzer':
      return { what: 'Buzzer', how: `Join it for a moment to its supply by itself, the longer pin to plus.`, good: 'It sounds. Some buzzers need a changing signal, and only click.' };
    case 'regulator':
      return { what: `Regulator ${e.partNumber}`, how: 'Measure its input and its output, each against ground.', good: e.outputVolts !== undefined ? `About ${said(e.outputVolts)} V at its output while its input has more than that. If it is too hot to touch, switch off.` : 'Its output has the voltage you set. If it is too hot to touch, switch off.' };
    case 'sensor':
      return { what: `Sensor ${e.partNumber}`, how: 'Measure its supply pin first, then its output, each against ground.', good: 'The output changes when what it senses does. If the sensor is hot, it is in backwards: switch off.' };
    case 'controller':
      return undefined;
    case 'display':
      return { what: 'Display', how: 'Diode mode. One probe on the common pin, the other on each segment pin in turn.', good: 'Each segment glows faintly, with the probes one way round.' };
    case undefined:
      return e ? { what: `Chip ${e.partNumber}`, how: 'Measure between its supply and ground pins, at the legs themselves. Feel if it is hot.', good: 'The full supply voltage, and a cool chip. If both are right and it still does nothing, try another one.' } : undefined;
    default:
      return undefined;
  }
}

const said3 = (x: number) => (x >= 1e6 ? `${said(x / 1e6)}M` : x >= 1e3 ? `${said(x / 1e3)}k` : said(x));

// What breaks or goes in wrong most often comes first.
const ORDER = ['led', 'transistor', 'mosfet', 'button', 'switch', 'sensor', 'regulator', 'relay', 'buzzer', 'diode', 'capacitor-polarized', 'photoresistor', 'chip'];
const orderOf = (p: Part, e?: CatalogEntry) => {
  const i = ORDER.indexOf(p.kind === 'ic' ? (e?.family ?? 'chip') : p.kind);
  return i < 0 ? ORDER.length : i;
};

// One line for all parts that are tested the same way.
export function partTests(c: Circuit, catalog: Catalog): PartTest[] {
  const out = new Map<string, PartTest>();
  const parts = c.parts.map((p) => ({ p, e: p.part ? catalog.entry(p.part) : undefined }));
  for (const { p, e } of parts.sort((a, b) => orderOf(a.p, a.e) - orderOf(b.p, b.e))) {
    const test = testOf(p, e);
    if (!test) continue;
    const key = `${test.what} ${test.how}`;
    const same = out.get(key);
    if (same) same.refs.push(p.ref);
    else out.set(key, { refs: [p.ref], ...test });
  }
  return [...out.values()];
}
