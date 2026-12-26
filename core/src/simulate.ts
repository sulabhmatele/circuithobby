// What a circuit does once it has power: the voltage of each wire, the current through each part, and
// which parts take more than they are made for. All of it is arithmetic (solve.ts), with no AI.
//
// It is the steady state, as a meter would read it once everything has settled. What a program does
// with a board's pins isn't known, so each is a choice, as is a button, a switch or a knob
// (Control). Parts are typical ones, so a real circuit reads a little differently.
//
// Nothing is guessed: a part it has no model of is named (`left`), and no voltage is given for a wire
// that such a part has a say in, nor for one that never settles, such as the capacitor of a timer.

import type { Catalog, CatalogEntry } from './catalog.ts';
import { withBoardPower } from './boards.ts';
import { BIPOLAR_TIMERS, BOARD_PIN_OHMS, electricalChecks, LAB_RESISTOR_WATTS, ledDrop, LED_LEAST_MILLIAMPS, LED_MOST_MILLIAMPS, TIMER_HIGH_DROP, zenerVolts } from './checks.ts';
import type { CheckResult } from './checks.ts';
import type { Circuit, Part } from './circuit.ts';
import { powerOf } from './mains.ts';
import { ampsInto, solve } from './solve.ts';
import type { Element, Leg } from './solve.ts';
import { parseValue, resistorValue } from './values.ts';

export interface Control {
  id: string;
  ref: string;
  // What it is, in words: "U1 pin GP17", "S1".
  label: string;
  options: { value: string; label: string }[];
  value: string;
}

export interface WireReading {
  net: string;
  // Undefined where it can't be told.
  volts?: number;
  why?: 'floating' | 'unknown';
}

export interface PartReading {
  ref: string;
  volts: number;
  milliamps: number;
  watts: number;
  lit?: 'off' | 'dim' | 'lit' | 'too much';
  // A relay's coil, a buzzer.
  on?: boolean;
}

export interface SimFinding {
  severity: CheckResult['severity'];
  code: Extract<CheckResult['code'], 'SHORT' | 'RESISTOR_HOT' | 'LED_TOO_MUCH_CURRENT' | 'PIN_OVERLOADED' | 'PIN_OVERVOLTAGE' | 'TRANSISTOR_OVERLOADED' | 'TRANSISTOR_HOT' | 'TRANSISTOR_HALF_ON' | 'GATE_VOLTAGE_LOW' | 'REGULATOR_HOT'>;
  message: string;
  refs: string[];
  // The choices it happens with, where it doesn't in the state shown first.
  when?: string;
}

export interface Simulation {
  controls: Control[];
  wires: WireReading[];
  parts: PartReading[];
  // Parts it has no model of.
  left: string[];
  findings: SimFinding[];
}

export type Choices = Record<string, string>;

// --- typical parts ---

const THERMAL = 0.02585;
// Straight on from where the exponential gets too steep to follow.
const expUpTo = (x: number, most: number) => (x > most ? Math.exp(most) * (1 + x - most) : Math.exp(x));
// The current through a junction that has `volts` at 10 mA and `slope` more for each e times the
// current.
const junction = (volts: number, slope: number) => (v: number) => 0.01 * (expUpTo((v - volts) / slope, 10) - Math.exp(-volts / slope));
// In series with a diode, which only counts at high currents.
const DIODE_OHMS = 2;

const resistor = (a: Leg, b: Leg, ohms: number): Element => ({ legs: [a, b], amps: ([x, y]) => [(x - y) / ohms, (y - x) / ohms] });
const pushes = (to: Leg, volts: number, ohms: number): Element => resistor({ volts }, to, ohms);

// Forward and reverse gain, and the current at which a small transistor has its 0.65 V or so.
const GAIN = 100;
const REVERSE_GAIN = 4;
const DARLINGTON_GAIN = 60;
function bipolar(c: Leg, b: Leg, e: Leg, pnp: boolean, gain = GAIN): Element {
  const s = pnp ? -1 : 1;
  const is = 3e-14;
  const exp = (x: number) => expUpTo(x, 36);
  return {
    legs: [c, b, e],
    amps: ([vc, vb, ve]) => {
      const f = is * (exp((s * (vb - ve)) / THERMAL) - 1);
      const r = is * (exp((s * (vb - vc)) / THERMAL) - 1);
      const ic = f - r - r / REVERSE_GAIN;
      const ib = f / gain + r / REVERSE_GAIN;
      return [s * ic, s * ib, -s * (ic + ib)];
    },
  };
}
// The square law of a FET, and the diode every power MOSFET has from source to drain.
function mosfet(d: Leg, g: Leg, s: Leg, p: boolean, threshold: number, k: number): Element {
  const w = p ? -1 : 1;
  const body = junction(0.8, 0.05);
  const square = (over: number, across: number) => (over <= 0 ? 0 : across < over ? k * (over - across / 2) * across : (k / 2) * over * over);
  return {
    legs: [d, g, s],
    amps: ([vd, vg, vs]) => {
      const over = w * (vg - vs) - threshold;
      const across = w * (vd - vs);
      // Switched on, it conducts either way: the lower end is then the source.
      const channel = across >= 0 ? square(over, across) : -square(over - across, -across);
      const i = channel - body(-across);
      return [w * i, 0, -w * i];
    },
  };
}

// Logic-level ones are known by the L in their number (IRL540N, IRLZ44N).
const LOGIC_LEVEL = /^IRL/;
const fetModel = (e: CatalogEntry) =>
  // 2N7000: 2.1 V typical, and 75 mA at 4.5 V with a few ohms (onsemi NDS7002A/D, pages 2 and 3). BS170 the
  // same (onsemi MMBF170/D, page 2). IRLZ44N: 1 to 2 V (Infineon, page 3). IRF540N: 2 to 4 V (Infineon, page 3).
  e.package.type === 'TO-92' ? { threshold: 2.1, k: 0.2 } : { threshold: LOGIC_LEVEL.test(e.id) ? 1.5 : 3, k: 20 };

// The most steady current, and the most heat with no heat sink at 25 °C, of the usual transistors,
// from the maximum ratings of the datasheets the catalog names (the ULN2003A's from TI SLRS027).
const MOST: Record<string, { milliamps: number; watts: number }> = {
  BC547: { milliamps: 100, watts: 0.5 },
  BC548: { milliamps: 100, watts: 0.5 },
  BC549: { milliamps: 100, watts: 0.5 },
  BC557: { milliamps: 100, watts: 0.625 },
  BC558: { milliamps: 100, watts: 0.625 },
  BC337: { milliamps: 800, watts: 0.625 },
  '2N3904': { milliamps: 200, watts: 0.625 },
  '2N3906': { milliamps: 200, watts: 0.625 },
  P2N2222A: { milliamps: 600, watts: 0.625 },
  '2N7000': { milliamps: 200, watts: 0.4 },
  BS170: { milliamps: 500, watts: 0.83 },
  BD135: { milliamps: 1500, watts: 1.25 },
  BD139: { milliamps: 1500, watts: 1.25 },
  TIP120: { milliamps: 5000, watts: 2 },
  TIP122: { milliamps: 5000, watts: 2 },
  TIP125: { milliamps: 5000, watts: 2 },
  TIP127: { milliamps: 5000, watts: 2 },
};
// Any other, by its case alone: past this it is too hot to touch, whichever it is.
const MOST_WATTS: Record<string, number> = { 'TO-92': 0.625, 'TO-225': 1.25, 'TO-220': 2 };

const DARLINGTON = /darlington/i;
// Seven or eight Darlingtons in a chip, each with a resistor at its input (TI SLRS027, page 14).
const DARLINGTON_ARRAY: Record<string, number> = { ULN2003AN: 2700, ULN2803A: 2700, ULN2004AN: 10500 };
// Op-amps whose output goes all the way to both supplies, and those whose goes down to the lower one.
const TO_BOTH_RAILS = new Set(['MCP6002-I-P', 'TLV9062IDR']);
const TO_LOWER_RAIL = new Set(['LM358P', 'LM324N', 'LM2904P', 'LM2902N', 'CA3130EZ', 'CA3140EZ', 'TLC272CP', 'TLC274CN']);
const OPAMP_GAIN = 1e4;
const OPAMP_OHMS = 75;

const CLOSED_OHMS = 0.05;
// More than any supply on a breadboard is meant to give.
const SHORT_AMPS = 5;
const RELAY_COIL_OHMS: Record<string, number> = { 'G5V-2': 50 };
const LIGHT_OHMS = { bright: 1000, dark: 100_000 };
const POT_ENDS = 0.001;

// Typical parts differ by this much, so only what is clearly past a limit is said to be.
const CLEARLY = 1.15;

const has = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

// The power rating written with a resistor's value ("100R 1W", "10 1/2W"), or that of a lab one.
export function resistorWatts(value: string | undefined): number {
  const m = /(?:(\d+)\s*\/\s*(\d+)|(\d+(?:\.\d+)?))\s*W\b/i.exec(value ?? '');
  const watts = m ? (m[1] ? Number(m[1]) / Number(m[2]) : Number(m[3])) : undefined;
  return watts || LAB_RESISTOR_WATTS;
}

// --- one state of the circuit ---

type EntryOf = (ref: string) => CatalogEntry | undefined;

interface Base {
  c: Circuit;
  entry: EntryOf;
  netOf: (pin: string) => string | undefined;
  held: Map<string, number>;
  controls: Control[];
}

const isSignal = (type: string) => type === 'input' || type === 'output' || type === 'input-output';
const refOf = (pin: string) => pin.slice(0, pin.indexOf('.'));
const legOf = (pin: string) => pin.slice(pin.indexOf('.') + 1);
const pinWithVolts = (e: CatalogEntry) => Math.max(...e.pins.flatMap((p) => (p.volts !== undefined && p.volts <= (e.limits?.pinMaxVolts ?? 5) + 0.01 ? [p.volts] : [])), 0);
const timerPin = (e: CatalogEntry | undefined, name: string) => (e && !e.family && e.pins.some((p) => p.name === 'DISCH') && e.pins.some((p) => p.name === 'THRES') ? e.pins.find((p) => p.name === name)?.name : undefined);

function baseOf(drawn: Circuit, catalog: Catalog, chosen: Choices): Base | undefined {
  if (drawn.supplies.some((s) => !Number.isFinite(s.volts)) || powerOf(drawn)) return undefined;
  const c = withBoardPower(drawn, catalog);
  if (!c.supplies.some((s) => s.volts === 0) || c.supplies.length < 2) {
    // A board whose supply pins aren't wired still drives its signal pins from the inside.
    if (!c.supplies.some((s) => s.volts === 0) || !c.parts.some((p) => p.part && catalog.entry(p.part)?.family === 'controller')) return undefined;
  }
  const entries = new Map(c.parts.map((p) => [p.ref, p.part ? catalog.entry(p.part) : undefined]));
  const nets = new Map<string, string>();
  for (const n of c.nets) for (const p of n.pins) if (!nets.has(p)) nets.set(p, n.name);
  // Two pins joined inside a part are one wire, whichever of them is drawn.
  const netOf = (pin: string) => {
    const direct = nets.get(pin);
    if (direct !== undefined) return direct;
    const joined = entries.get(refOf(pin))?.pins.find((p) => p.name === legOf(pin))?.joined;
    return joined ? nets.get(`${refOf(pin)}.${joined}`) : undefined;
  };
  const base: Base = { c, entry: (ref) => entries.get(ref), netOf, held: new Map(c.supplies.map((s) => [s.net, s.volts])), controls: [] };
  base.controls = controlsOf(base).map((x) => (x.options.some((o) => o.value === chosen[x.id]) ? { ...x, value: chosen[x.id] } : x));
  return base;
}

const PIN_OPTIONS = [
  { value: 'high', label: 'High' },
  { value: 'low', label: 'Low' },
  { value: 'input', label: 'Input' },
  { value: 'pullup', label: 'Input, pulled up' },
];
// The resistor a board can switch in between a pin and its supply: 20 to 80 kΩ, depending on the board.
const PULL_UP_OHMS = 50_000;

function controlsOf(b: Base): Control[] {
  const out: Control[] = [];
  for (const p of b.c.parts) {
    const e = b.entry(p.ref);
    const wired = (name: string) => b.netOf(`${p.ref}.${name}`) !== undefined;
    if (p.kind === 'photoresistor') {
      out.push({ id: p.ref, ref: p.ref, label: p.ref, options: [{ value: 'bright', label: 'In light' }, { value: 'dark', label: 'In the dark' }], value: 'bright' });
    } else if (e?.family === 'controller') {
      for (const pin of e.pins) {
        const net = b.netOf(`${p.ref}.${pin.name}`);
        if (!isSignal(pin.type) || pin.reserved || pin.joined || net === undefined || b.held.has(net)) continue;
        out.push({ id: `${p.ref}.${pin.name}`, ref: p.ref, label: `${p.ref} pin ${pin.name}`, options: pin.type === 'input' ? PIN_OPTIONS.slice(2, 3) : weakOf(e) ? PIN_OPTIONS.slice(0, 3) : PIN_OPTIONS, value: pin.type === 'input' ? 'input' : !weakOf(e) && pressesToGround(b, p.ref, net) ? 'pullup' : usualFor(b, p.ref, net) });
      }
    } else if (e?.family === 'button') {
      out.push({ id: p.ref, ref: p.ref, label: p.ref, options: [{ value: 'open', label: 'Not pressed' }, { value: 'closed', label: 'Pressed' }], value: 'open' });
    } else if (e?.family === 'switch') {
      const ends = e.pins.map((x) => x.name).filter((n) => n !== 'COM' && wired(n));
      if (ends.length) out.push({ id: p.ref, ref: p.ref, label: p.ref, options: e.pins.filter((x) => x.name !== 'COM').map((x) => ({ value: x.name, label: `To pin ${x.name}` })), value: ends[0] });
    } else if (e?.family === 'dipswitch') {
      const half = e.pins.length / 2;
      for (let i = 1; i <= half; i++) {
        if (wired(String(i)) && wired(String(e.pins.length + 1 - i))) out.push({ id: `${p.ref}.${i}`, ref: p.ref, label: `${p.ref} switch ${i}`, options: [{ value: 'open', label: 'Off' }, { value: 'closed', label: 'On' }], value: 'open' });
      }
    } else if (e?.family === 'potentiometer') {
      out.push({ id: p.ref, ref: p.ref, label: p.ref, options: ['0', '25', '50', '75', '100'].map((v) => ({ value: v, label: `${v}%` })), value: '50' });
    } else if (timerPin(e, 'OUT') && wired('OUT')) {
      out.push({ id: `${p.ref}.OUT`, ref: p.ref, label: `${p.ref} output`, options: PIN_OPTIONS.slice(0, 2), value: 'high' });
    }
  }
  return out;
}

// A pin that gives next to nothing, as a Jetson's. Its library doesn't switch a pull-up in either.
const weakOf = (e: CatalogEntry): boolean => (e.limits?.outputMilliamps ?? 20) < 1;

// A pin with nothing on it but buttons and switches to ground: the program has to pull it up.
function pressesToGround(b: Base, board: string, net: string): boolean {
  const others = (b.c.nets.find((n) => n.name === net)?.pins ?? []).filter((pin) => refOf(pin) !== board);
  return others.length > 0 && others.every((pin) => {
    const e = b.entry(refOf(pin));
    return (e?.family === 'button' || e?.family === 'switch') && e.pins.some((x) => b.held.get(b.netOf(`${refOf(pin)}.${x.name}`) ?? '') === 0);
  });
}

// What a board's pin is most likely set to: low to light an LED or switch a PNP from below, high to
// drive anything else, and an input where it only listens.
function usualFor(b: Base, board: string, start: string): string {
  const seen = new Set<string>();
  const found = new Set<string>();
  const walk = (net: string) => {
    if (seen.has(net) || b.held.has(net)) return;
    seen.add(net);
    for (const pin of b.c.nets.find((n) => n.name === net)?.pins ?? []) {
      const p = b.c.parts.find((x) => x.ref === refOf(pin));
      const e = b.entry(refOf(pin));
      const leg = legOf(pin);
      if (!p || p.ref === board) continue;
      if (p.kind === 'resistor') walk(b.netOf(`${p.ref}.${leg === '1' ? '2' : '1'}`) ?? '');
      else if (p.kind === 'led') found.add(leg === 'A' ? 'high' : 'low');
      else if ((e?.family === 'transistor' && leg === 'B') || (e?.family === 'mosfet' && leg === 'G')) found.add(e.polarity === 'pnp' || e.polarity === 'p' ? 'low' : 'high');
      else if (e?.family === 'buzzer' || e?.family === 'relay' || e?.family === 'display') found.add('high');
      else if (e && !e.family && e.pins.find((x) => x.name === leg)?.type === 'input') found.add('high');
      else found.add('input');
    }
  };
  walk(start);
  return found.has('input') || !found.size ? 'input' : found.has('high') ? 'high' : 'low';
}

interface Model {
  // The legs that pass a steady current between them: what one of them does, the others feel.
  passes: string[][];
  // Legs that only listen, and the legs that answer them.
  heeds?: { from: string[]; to: string[] }[];
  // Legs it holds at a voltage itself.
  drives?: string[];
  // Legs whose voltage never settles.
  moving?: string[];
  build: (leg: (name: string) => Leg, extra: () => Leg) => Element[];
  // Which two legs it is measured between, and by which element.
  meter?: { from: string; to: string; element: number; leg: number };
}

interface Outside {
  held: (name: string) => number | undefined;
  choice: (id: string) => string | undefined;
  // What a gate's output or a relay's contacts were found to be last time.
  state: Map<string, string>;
}

const two = (a: string, b: string, make: (a: Leg, b: Leg) => Element): Model => ({ passes: [[a, b]], build: (leg) => [make(leg(a), leg(b))], meter: { from: a, to: b, element: 0, leg: 0 } });

const diode = (volts: number, slope: number, ohms = DIODE_OHMS): Model => ({
  passes: [['A', 'K']],
  build: (leg, extra) => {
    const inside = extra();
    const f = junction(volts, slope);
    return [resistor(leg('A'), inside, ohms), { legs: [inside, leg('K')], amps: ([a, k]) => [f(a - k), -f(a - k)] }];
  },
  meter: { from: 'A', to: 'K', element: 0, leg: 0 },
});

// How a part behaves, or undefined where there is no model of it.
function modelOf(p: Part, e: CatalogEntry | undefined, out: Outside): Model | undefined {
  const value = p.value ?? '';
  switch (p.kind) {
    case 'resistor': {
      const ohms = parseValue(resistorValue(value));
      return has(ohms) ? two('1', '2', (a, b) => resistor(a, b, Math.max(ohms, CLOSED_OHMS))) : undefined;
    }
    case 'photoresistor':
      return two('1', '2', (a, b) => resistor(a, b, out.choice(p.ref) === 'dark' ? LIGHT_OHMS.dark : LIGHT_OHMS.bright));
    case 'thermistor': {
      const ohms = parseValue(value);
      return has(ohms) && ohms > 0 ? two('1', '2', (a, b) => resistor(a, b, ohms)) : undefined;
    }
    case 'capacitor':
      return { passes: [], build: () => [] };
    case 'capacitor-polarized':
      return { passes: [], build: () => [] };
    case 'inductor':
      return two('1', '2', (a, b) => resistor(a, b, 1));
    case 'led': {
      const drop = ledDrop(value);
      return diode(drop.typ, (drop.typ - drop.low) / Math.log(100), 5);
    }
    case 'diode':
      return diode(/^(1N58(17|18|19)|BAT|SB\d)/i.test(value.trim()) ? 0.3 : 0.7, 0.045);
    case 'zener': {
      const volts = zenerVolts(value);
      if (volts === undefined) return undefined;
      const f = junction(0.7, 0.045);
      const back = junction(volts, 0.03);
      const i = (v: number) => f(v) - back(-v);
      return { ...two('A', 'K', (a, k) => ({ legs: [a, k], amps: ([x, y]) => [i(x - y), -i(x - y)] })), meter: { from: 'A', to: 'K', element: 0, leg: 0 } };
    }
    case 'ic':
      return e ? partModel(p, e, out) : undefined;
    default:
      return undefined;
  }
}

function partModel(p: Part, e: CatalogEntry, out: Outside): Model | undefined {
  const names = e.pins.map((x) => x.name);
  const nameOf = (type: string) => e.pins.find((x) => x.type === type)?.name;
  switch (e.family) {
    case 'transistor': {
      if (!['C', 'B', 'E'].every((n) => names.includes(n))) return undefined;
      const pnp = e.polarity === 'pnp';
      const build: Model['build'] = DARLINGTON.test(e.description)
        ? (leg, extra) => {
            const inside = extra();
            return [bipolar(leg('C'), inside, leg('E'), pnp, DARLINGTON_GAIN), bipolar(leg('C'), leg('B'), inside, pnp, DARLINGTON_GAIN), resistor(inside, leg('E'), 10_000)];
          }
        : (leg) => [bipolar(leg('C'), leg('B'), leg('E'), pnp)];
      return { passes: [['C', 'B', 'E']], build, meter: { from: 'C', to: 'E', element: 0, leg: 0 } };
    }
    case 'mosfet': {
      if (!['D', 'G', 'S'].every((n) => names.includes(n))) return undefined;
      const { threshold, k } = fetModel(e);
      return { passes: [['D', 'S']], heeds: [{ from: ['G'], to: ['D', 'S'] }], build: (leg) => [mosfet(leg('D'), leg('G'), leg('S'), e.polarity === 'p', threshold, k)], meter: { from: 'D', to: 'S', element: 0, leg: 0 } };
    }
    case 'button': {
      const closed = out.choice(p.ref) === 'closed';
      return { passes: closed ? [names] : [['1', '2'], ['3', '4']], build: (leg) => [resistor(leg('1'), leg('2'), CLOSED_OHMS), resistor(leg('3'), leg('4'), CLOSED_OHMS), ...(closed ? [resistor(leg('1'), leg('3'), CLOSED_OHMS)] : [])] };
    }
    case 'switch': {
      const to = out.choice(p.ref);
      return to && names.includes('COM') ? { passes: [['COM', to]], build: (leg) => [resistor(leg('COM'), leg(to), CLOSED_OHMS)] } : undefined;
    }
    case 'dipswitch': {
      const pairs = names.slice(0, names.length / 2).filter((n) => out.choice(`${p.ref}.${n}`) === 'closed').map((n) => [n, String(names.length + 1 - Number(n))]);
      return { passes: pairs, build: (leg) => pairs.map(([a, b]) => resistor(leg(a), leg(b), CLOSED_OHMS)) };
    }
    case 'potentiometer': {
      const ohms = parseValue(p.value ?? '');
      if (!has(ohms) || ohms <= 0) return undefined;
      const turned = Math.min(1 - POT_ENDS, Math.max(POT_ENDS, Number(out.choice(p.ref) ?? 50) / 100));
      return { passes: [names], build: (leg) => [resistor(leg('1'), leg('W'), ohms * turned), resistor(leg('W'), leg('3'), ohms * (1 - turned))] };
    }
    case 'relay': {
      const coil = RELAY_COIL_OHMS[e.id];
      if (!coil) return undefined;
      const on = out.state.get(p.ref) === 'on';
      const contacts = ['1', '2'].map((n) => [`COM${n}`, `${on ? 'NO' : 'NC'}${n}`]);
      return { passes: [['COIL1', 'COIL2'], ...contacts], build: (leg) => [resistor(leg('COIL1'), leg('COIL2'), coil), ...contacts.map(([a, b]) => resistor(leg(a), leg(b), CLOSED_OHMS))], meter: { from: 'COIL1', to: 'COIL2', element: 0, leg: 0 } };
    }
    case 'display': {
      const segments = names.filter((n) => !n.startsWith('COM'));
      const drop = ledDrop('red');
      const f = junction(drop.typ, (drop.typ - drop.low) / Math.log(100));
      const anode = e.common === 'anode';
      return { passes: [names], build: (leg) => [resistor(leg('COM'), leg('COM2'), CLOSED_OHMS), ...segments.map((s): Element => ({ legs: anode ? [leg('COM'), leg(s)] : [leg(s), leg('COM')], amps: ([a, k]) => [f(a - k), -f(a - k)] }))] };
    }
    case 'regulator': {
      const [input, output, ground] = [nameOf('supply'), nameOf('output'), e.pins.find((x) => x.type === 'ground' || /^ADJ/.test(x.name))?.name];
      const volts = e.outputVolts ?? (/^LM317/.test(e.id) ? 1.25 : undefined);
      if (!input || !output || !ground || volts === undefined || volts <= 0) return undefined;
      const spare = e.outputVolts !== undefined && e.limits?.supplyVolts?.min !== undefined ? Math.max(0.2, e.limits.supplyVolts.min - volts) : 2;
      return {
        passes: [[input, output, ground]],
        build: (leg) => [
          {
            legs: [leg(input), leg(output), leg(ground)],
            amps: ([i, o, g]) => {
              // Gives current and takes none.
              const gives = Math.max(0, (g + Math.min(volts, Math.max(0, i - g - spare)) - o) / CLOSED_OHMS);
              return [gives, -gives, 0];
            },
          },
        ],
        meter: { from: input, to: output, element: 0, leg: 0 },
      };
    }
    case 'controller': {
      const high = pinWithVolts(e);
      // A weak pin has a few thousand ohms behind it.
      const ohms = weakOf(e) ? 4000 : BOARD_PIN_OHMS;
      const driven = names.flatMap((n) => {
        const set = out.choice(`${p.ref}.${n}`);
        return set === 'high' || set === 'low' || set === 'pullup' ? [{ n, volts: set === 'low' ? 0 : high, ohms: set === 'pullup' ? PULL_UP_OHMS : ohms }] : [];
      });
      return { passes: [], drives: driven.map((d) => d.n), build: (leg) => driven.map((d) => pushes(leg(d.n), d.volts, d.ohms)) };
    }
    case undefined:
      return chipModel(p, e, out);
    default:
      return undefined;
  }
}

function chipModel(p: Part, e: CatalogEntry, out: Outside): Model | undefined {
  const holds = (types: string[]) => {
    const pin = e.pins.find((x) => types.includes(x.type) && out.held(`${p.ref}.${x.name}`) !== undefined);
    return pin ? out.held(`${p.ref}.${pin.name}`) : undefined;
  };
  const top = holds(['supply']);
  const bottom = holds(['ground', 'negative-supply']);

  const base = DARLINGTON_ARRAY[e.id];
  if (base) {
    const ground = e.pins.find((x) => x.type === 'ground')!.name;
    const pairs = e.pins.filter((x) => x.type === 'input').flatMap((i) => {
      const o = e.pins.find((x) => x.type === 'output' && x.unit === i.unit);
      return o ? [[i.name, o.name]] : [];
    });
    return {
      passes: pairs.map(([i, o]) => [i, o, ground]),
      build: (leg, extra) =>
        pairs.flatMap(([i, o]) => {
          const [b, m] = [extra(), extra()];
          return [resistor(leg(i), b, base), bipolar(leg(o), b, m, false, DARLINGTON_GAIN), bipolar(leg(o), m, leg(ground), false, DARLINGTON_GAIN), resistor(m, leg(ground), 3000)];
        }),
    };
  }
  if (top === undefined || bottom === undefined || top <= bottom) return undefined;

  if (timerPin(e, 'OUT')) {
    const reset = out.held(`${p.ref}.RESET`);
    const high = out.choice(`${p.ref}.OUT`) !== 'low' && !(reset !== undefined && reset - bottom < 0.4);
    const drop = BIPOLAR_TIMERS.has(e.id) ? TIMER_HIGH_DROP : 0.2;
    return { passes: [], drives: ['OUT', 'CONT'], moving: ['TRIG', 'THRES', 'DISCH'], build: (leg) => [pushes(leg('OUT'), high ? top - drop : bottom + 0.1, 10), pushes(leg('CONT'), bottom + ((top - bottom) * 2) / 3, 3333)] };
  }

  const units = [...new Set(e.pins.filter((x) => x.type === 'output').map((x) => x.unit))];
  const inputs = (unit: number | undefined) => e.pins.filter((x) => x.type === 'input' && x.unit === unit).map((x) => x.name);
  const output = (unit: number | undefined) => e.pins.find((x) => x.type === 'output' && x.unit === unit)!.name;
  const heeds = units.map((u) => ({ from: inputs(u), to: [output(u)] }));

  if (e.gate === 'opamp') {
    const both = TO_BOTH_RAILS.has(e.id);
    const most = top - (both ? 0.05 : 1.5);
    const least = bottom + (both || TO_LOWER_RAIL.has(e.id) ? 0.05 : 1.5);
    if (most <= least) return undefined;
    const sound = heeds.filter((h) => h.from.length === 2 && h.from.some((n) => n.endsWith('+')) && h.from.some((n) => n.endsWith('-')));
    if (sound.length < heeds.length) return undefined;
    return {
      passes: [],
      heeds,
      drives: heeds.flatMap((h) => h.to),
      build: (leg) =>
        heeds.map(({ from, to }): Element => {
          const [plus, minus] = [from.find((n) => n.endsWith('+'))!, from.find((n) => n.endsWith('-'))!];
          const [middle, half] = [(most + least) / 2, (most - least) / 2];
          return { legs: [leg(plus), leg(minus), leg(to[0])], amps: ([x, y, o]) => [0, 0, (o - middle - half * Math.tanh((OPAMP_GAIN * (x - y)) / half)) / OPAMP_OHMS] };
        }),
    };
  }
  if (e.gate && e.gate !== 'comparator' && e.gate !== 'amplifier') {
    const ls = /^(SN|DM)74LS/.test(e.id);
    const [high, ohms] = ls ? [top - 1.5, 100] : /^CD4/.test(e.id) ? [top, 2500 / (top - bottom)] : [top, 50];
    const driven = units.flatMap((u) => {
      const state = out.state.get(`${p.ref}.${output(u)}`) ?? 'low';
      return state === 'high' && e.openOutput ? [] : [{ n: output(u), volts: state === 'high' ? high : bottom }];
    });
    return { passes: [], heeds, drives: driven.map((d) => d.n), build: (leg) => driven.map((d) => pushes(leg(d.n), d.volts, ohms)) };
  }
  return undefined;
}

const GATE: Record<string, (x: boolean[]) => boolean> = {
  and: (x) => x.every(Boolean),
  or: (x) => x.some(Boolean),
  not: (x) => !x[0],
  nand: (x) => !x.every(Boolean),
  nor: (x) => !x.some(Boolean),
  xor: (x) => x.filter(Boolean).length % 2 === 1,
  xnor: (x) => x.filter(Boolean).length % 2 === 0,
  buffer: (x) => x[0],
};

// The parts that swing by themselves: transistors, op-amps or gates that feed each other round in a
// ring through a capacitor. They have no steady state, though the arithmetic finds one.
function swinging(b: Base): Set<string> {
  const ins = new Map<string, string[]>();
  const outs = new Map<string, string[]>();
  for (const p of b.c.parts) {
    const e = b.entry(p.ref);
    if (e?.family === 'transistor' || e?.family === 'mosfet' || e?.family === 'jfet') {
      ins.set(p.ref, e.pins.filter((x) => x.name === 'B' || x.name === 'G').map((x) => `${p.ref}.${x.name}`));
      outs.set(p.ref, e.pins.filter((x) => x.name !== 'B' && x.name !== 'G').map((x) => `${p.ref}.${x.name}`));
    } else if (e?.gate) {
      for (const u of new Set(e.pins.filter((x) => x.type === 'output').map((x) => x.unit))) {
        ins.set(`${p.ref}/${u}`, e.pins.filter((x) => x.unit === u && x.type === 'input').map((x) => `${p.ref}.${x.name}`));
        outs.set(`${p.ref}/${u}`, e.pins.filter((x) => x.unit === u && x.type === 'output').map((x) => `${p.ref}.${x.name}`));
      }
    }
  }
  // What each device reaches through resistors and capacitors, and whether a capacitor hangs on the way.
  const next = new Map<string, Map<string, boolean>>();
  for (const [from, pins] of outs) {
    const found = new Map<string, boolean>();
    const seen = new Set<string>();
    let cap = false;
    const walk = (net: string | undefined) => {
      if (net === undefined || seen.has(net) || b.held.has(net)) return;
      seen.add(net);
      for (const pin of b.c.nets.find((n) => n.name === net)?.pins ?? []) {
        const p = b.c.parts.find((x) => x.ref === refOf(pin));
        if (p?.kind === 'capacitor' || p?.kind === 'capacitor-polarized') cap = true;
        if (p && ['resistor', 'capacitor', 'capacitor-polarized', 'inductor'].includes(p.kind)) {
          for (const n of b.c.nets) if (n.name !== net && n.pins.some((x) => refOf(x) === p.ref)) walk(n.name);
        }
        for (const [to, own] of ins) if (own.includes(pin)) found.set(to, true);
      }
    };
    pins.forEach((pin) => walk(b.netOf(pin)));
    next.set(from, new Map([...found.keys()].map((to) => [to, cap])));
  }
  const out = new Set<string>();
  for (const start of next.keys()) {
    const reach = (at: string, cap: boolean, seen: Set<string>): boolean =>
      [...(next.get(at) ?? [])].some(([to, withCap]) => (to === start ? cap || withCap : !seen.has(to) && reach(to, cap || withCap, seen.add(to))));
    if (!reach(start, false, new Set())) continue;
    // An op-amp that only feeds its minus input back is an ordinary amplifier, capacitor or not.
    const [ref, unit] = start.split('/');
    const plus = b.entry(ref)?.gate === 'opamp' ? b.entry(ref)!.pins.find((x) => String(x.unit) === unit && x.type === 'input' && x.name.endsWith('+')) : undefined;
    if (plus && next.get(start)?.size === 1 && next.get(start)!.has(start) && !feeds(b, outs.get(start)![0], `${ref}.${plus.name}`)) continue;
    out.add(ref);
  }
  return out;
}

function feeds(b: Base, from: string, to: string): boolean {
  const seen = new Set<string>();
  const goal = b.netOf(to);
  const walk = (net: string | undefined): boolean => {
    if (net === undefined || seen.has(net) || b.held.has(net)) return false;
    if (net === goal) return true;
    seen.add(net);
    return b.c.parts.some((p) => ['resistor', 'capacitor', 'capacitor-polarized'].includes(p.kind) && b.c.nets.some((n) => n.name === net && n.pins.some((x) => refOf(x) === p.ref)) && b.c.nets.some((n) => n.name !== net && n.pins.some((x) => refOf(x) === p.ref) && walk(n.name)));
  };
  return walk(b.netOf(from));
}

// Transistors whose bases are only joined to each other, through resistors: what drives them is not in
// the circuit, as at the input of a motor bridge. The current from one base to the next is no answer.
function undriven(b: Base): Set<string> {
  const out = new Set<string>();
  for (const p of b.c.parts) {
    if (b.entry(p.ref)?.family !== 'transistor') continue;
    const seen = new Set<string>();
    const bases = new Set<string>();
    const driven = (net: string | undefined): boolean => {
      if (net === undefined || seen.has(net)) return false;
      if (b.held.has(net)) return true;
      seen.add(net);
      return (b.c.nets.find((n) => n.name === net)?.pins ?? []).some((pin) => {
        const part = b.c.parts.find((x) => x.ref === refOf(pin));
        if (part?.kind === 'capacitor' || part?.kind === 'capacitor-polarized') return false;
        if (part?.kind === 'resistor') return driven(b.netOf(`${part.ref}.${legOf(pin) === '1' ? '2' : '1'}`));
        if (b.entry(refOf(pin))?.family !== 'transistor' || legOf(pin) !== 'B') return !!part;
        bases.add(part!.ref);
        return false;
      });
    };
    if (!driven(b.netOf(`${p.ref}.B`)) && bases.size > 1) out.add(p.ref);
  }
  return out;
}

interface State {
  volts: Map<string, number>;
  unknown: Set<string>;
  floating: Set<string>;
  parts: PartReading[];
  left: string[];
  findings: SimFinding[];
}

const ROUNDS = 24;

function stateOf(b: Base, swings: Set<string>): State | undefined {
  const { c, held, netOf } = b;
  const choices = new Map(b.controls.map((x) => [x.id, x.value]));
  const state = new Map<string, string>();
  const models = new Map<string, Model>();
  const left: string[] = [];
  const unsettled = new Set<string>();
  let index = new Map<string, number>();
  let v: Float64Array | undefined;
  let built = new Map<string, Element[]>();

  const model = () => {
    models.clear();
    left.length = 0;
    for (const p of c.parts) {
      const m = swings.has(p.ref)
        ? undefined
        : modelOf(p, b.entry(p.ref), {
            held: (pin) => {
              const net = netOf(pin);
              return net === undefined ? undefined : held.get(net);
            },
            choice: (id) => choices.get(id),
            state,
          });
      if (m) models.set(p.ref, m);
      else left.push(p.ref);
    }
  };
  const voltsAt = (net: string | undefined): number | undefined => (net === undefined ? undefined : (held.get(net) ?? (index.has(net) ? v![index.get(net)!] : undefined)));

  for (let round = 0; ; round++) {
    model();
    index = new Map();
    let nodes = 0;
    const nodeOf = (net: string): Leg => {
      const volts = held.get(net);
      if (volts !== undefined) return { volts };
      if (!index.has(net)) index.set(net, nodes++);
      return index.get(net)!;
    };
    for (const n of c.nets) nodeOf(n.name);
    built = new Map();
    for (const [ref, m] of models) {
      built.set(ref, m.build((name) => {
        const net = netOf(`${ref}.${name}`);
        return net === undefined ? nodes++ : nodeOf(net);
      }, () => nodes++));
    }
    v = solve(nodes, [...built.values()].flat());
    if (!v) return undefined;
    // Gates and relays answer to the voltages found, until nothing changes any more.
    const changed: string[] = [];
    for (const p of c.parts) {
      const e = b.entry(p.ref);
      if (!models.has(p.ref) || !e) continue;
      const set = (id: string, now: string) => {
        if (state.get(id) === now) return;
        state.set(id, now);
        changed.push(id);
      };
      if (e.family === 'relay') {
        const [x, y] = ['COIL1', 'COIL2'].map((n) => voltsAt(netOf(`${p.ref}.${n}`)));
        set(p.ref, x !== undefined && y !== undefined && Math.abs(x - y) >= (e.limits?.supplyVolts?.min ?? 0) ? 'on' : 'off');
      } else if (!e.family && e.gate && e.gate in GATE) {
        const volts = (types: string[]) => voltsAt(e.pins.filter((x) => types.includes(x.type)).map((x) => netOf(`${p.ref}.${x.name}`)).find((n) => n !== undefined));
        const [top, bottom] = [volts(['supply']) ?? 0, volts(['ground']) ?? 0];
        const middle = bottom + (/^(SN|DM)74LS/.test(e.id) ? 1.4 : (top - bottom) / 2);
        for (const o of e.pins.filter((x) => x.type === 'output')) {
          const inputs = e.pins.filter((x) => x.type === 'input' && x.unit === o.unit).map((x) => (voltsAt(netOf(`${p.ref}.${x.name}`)) ?? 0) > middle);
          set(`${p.ref}.${o.name}`, GATE[e.gate](inputs) ? 'high' : 'low');
        }
      }
    }
    if (!changed.length) break;
    if (round >= ROUNDS) {
      changed.forEach((id) => unsettled.add(id.split('.')[0]));
      break;
    }
  }
  for (const ref of unsettled) if (!left.includes(ref)) left.push(ref);

  // What a part without a model has a say in: every wire that a steady current reaches from its legs,
  // short of a supply.
  const unknown = new Set<string>();
  const joined = new Map<string, Set<string>>();
  for (const [ref, m] of models) {
    for (const group of m.passes) {
      const nets = group.flatMap((n) => netOf(`${ref}.${n}`) ?? []);
      for (const n of nets) joined.set(n, new Set([...(joined.get(n) ?? []), ...nets]));
    }
  }
  const spread = (net: string | undefined, into: Set<string>) => {
    if (net === undefined || into.has(net) || held.has(net)) return;
    into.add(net);
    joined.get(net)?.forEach((n) => spread(n, into));
  };
  for (const ref of left) {
    const e = b.entry(ref);
    for (const n of c.nets) {
      for (const pin of n.pins) {
        if (refOf(pin) !== ref || ['supply', 'ground', 'negative-supply', 'nc'].includes(e?.pins.find((x) => x.name === legOf(pin))?.type ?? '')) continue;
        spread(n.name, unknown);
      }
    }
  }
  for (const [ref, m] of models) m.moving?.forEach((n) => spread(netOf(`${ref}.${n}`), unknown));

  // Wires that nothing holds: no path to a supply or to an output.
  const reached = new Set<string>();
  const hold = (net: string | undefined) => {
    if (net === undefined || reached.has(net)) return;
    reached.add(net);
    if (!held.has(net)) joined.get(net)?.forEach(hold);
  };
  for (const net of held.keys()) joined.get(net)?.forEach(hold);
  for (const [ref, m] of models) m.drives?.forEach((n) => hold(netOf(`${ref}.${n}`)));
  const floating = new Set(c.nets.map((n) => n.name).filter((n) => !held.has(n) && !reached.has(n) && !unknown.has(n)));

  // Gates and MOSFETs that listen to such a wire, one after the other.
  for (let more = true; more; ) {
    more = false;
    for (const [ref, m] of models) {
      for (const { from, to } of m.heeds ?? []) {
        if (!from.some((n) => {
          const net = netOf(`${ref}.${n}`);
          return net === undefined ? to.some((t) => netOf(`${ref}.${t}`) !== undefined) : unknown.has(net) || floating.has(net);
        })) continue;
        for (const n of to) {
          const net = netOf(`${ref}.${n}`);
          if (net === undefined || held.has(net) || unknown.has(net)) continue;
          spread(net, unknown);
          floating.delete(net);
          more = true;
        }
      }
    }
  }
  for (const n of unknown) floating.delete(n);

  const volts = new Map<string, number>();
  for (const n of c.nets) {
    const x = voltsAt(n.name);
    if (x !== undefined && !unknown.has(n.name) && !floating.has(n.name)) volts.set(n.name, x);
  }
  const known = (ref: string, names: string[]) => names.every((n) => {
    const net = netOf(`${ref}.${n}`);
    return net !== undefined && volts.has(net);
  });

  const parts: PartReading[] = [];
  const findings: SimFinding[] = [];
  const find = (severity: SimFinding['severity'], code: SimFinding['code'], message: string, refs: string[]) => findings.push({ severity, code, message, refs });
  for (const p of c.parts) {
    const m = models.get(p.ref);
    const e = b.entry(p.ref);
    const elements = built.get(p.ref);
    if (!m || !elements || left.includes(p.ref)) continue;

    if (e?.family === 'button' || e?.family === 'switch' || e?.family === 'dipswitch') {
      if (elements.some((x) => Math.max(...ampsInto(x, v!).map(Math.abs)) > SHORT_AMPS)) find('danger', 'SHORT', `${p.ref} joins two supplies directly. That is a short circuit.`, [p.ref]);
      continue;
    }
    if (e?.family === 'controller') {
      const most = e.limits?.outputMilliamps;
      m.drives?.forEach((n, i) => {
        const milliamps = Math.abs(ampsInto(elements[i], v!)[0]) * 1000;
        if (most && most >= 1 && known(p.ref, [n]) && milliamps > most * CLEARLY) find('danger', 'PIN_OVERLOADED', `${p.ref} pin ${n} gives ${said(milliamps)} mA; it is made for ${most} mA. Use a transistor.`, [p.ref]);
      });
      const takes = e.limits?.pinMaxVolts;
      for (const x of b.controls.filter((x) => x.ref === p.ref && (x.value === 'input' || x.value === 'pullup'))) {
        const now = volts.get(netOf(x.id) ?? '');
        if (takes !== undefined && now !== undefined && now > takes + 0.15) find('danger', 'PIN_OVERVOLTAGE', `${x.label} gets ${said(now)} V; ${takes} V is its limit. Lower it with a divider.`, [p.ref]);
      }
      continue;
    }
    if (!m.meter || !known(p.ref, [m.meter.from, m.meter.to])) continue;
    if (!m.passes.some((g) => g.includes(m.meter!.from) && known(p.ref, g.filter((n) => netOf(`${p.ref}.${n}`) !== undefined)))) continue;
    const across = volts.get(netOf(`${p.ref}.${m.meter.from}`)!)! - volts.get(netOf(`${p.ref}.${m.meter.to}`)!)!;
    const amps = ampsInto(elements[m.meter.element], v)[m.meter.leg];
    const reading: PartReading = { ref: p.ref, volts: across, milliamps: amps * 1000, watts: Math.abs(across * amps) };
    parts.push(reading);
    const milliamps = Math.abs(reading.milliamps);

    if (p.kind === 'resistor' && reading.watts > resistorWatts(p.value) * CLEARLY) {
      find(reading.watts > 4 * resistorWatts(p.value) ? 'danger' : 'warning', 'RESISTOR_HOT', `${p.ref} turns ${said(reading.watts)} W into heat; it is made for ${said(resistorWatts(p.value))} W. Use a bigger one.`, [p.ref]);
    } else if (p.kind === 'led') {
      reading.lit = reading.milliamps > LED_MOST_MILLIAMPS * CLEARLY ? 'too much' : reading.milliamps >= 1 ? 'lit' : reading.milliamps >= LED_LEAST_MILLIAMPS ? 'dim' : 'off';
      if (reading.lit === 'too much') find('danger', 'LED_TOO_MUCH_CURRENT', `${p.ref} gets ${said(milliamps)} mA; ${LED_MOST_MILLIAMPS} mA is its limit. Use a bigger resistor.`, [p.ref]);
    } else if (e?.family === 'relay') reading.on = state.get(p.ref) === 'on';
    else if (e?.family === 'regulator') {
      const most = MOST_WATTS[e.package.type];
      if (most && reading.watts > most * CLEARLY) find('warning', 'REGULATOR_HOT', `${p.ref} turns ${said(reading.watts)} W into heat. Lower its input or add a heat sink.`, [p.ref]);
    } else if (e?.family === 'transistor' || e?.family === 'mosfet') {
      const most = MOST[e.id];
      const watts = most?.watts ?? MOST_WATTS[e.package.type];
      if (most && milliamps > most.milliamps * CLEARLY) find('danger', 'TRANSISTOR_OVERLOADED', `${p.ref} passes ${said(milliamps)} mA; ${most.milliamps} mA is its limit. Use a bigger one.`, [p.ref]);
      else if (watts && reading.watts > watts * CLEARLY) find('danger', 'TRANSISTOR_HOT', `${p.ref} turns ${said(reading.watts)} W into heat; ${watts} W is its limit without a heat sink.`, [p.ref]);
      else if (e.family === 'mosfet' && needsMoreGate(e, volts.get(netOf(`${p.ref}.G`) ?? ''), volts.get(netOf(`${p.ref}.S`) ?? ''))) find('warning', 'GATE_VOLTAGE_LOW', `${p.ref} may not turn on: it is made for 10 V at its gate. Use a logic-level MOSFET.`, [p.ref]);
      else if (e.family === 'transistor' && halfOn(b, p, e, reading)) find('warning', 'TRANSISTOR_HALF_ON', `${p.ref} is only half on. Use a smaller resistor at its base.`, [p.ref]);
    }
  }
  return { volts, unknown, floating, parts, left: left.filter((r) => b.entry(r)?.family !== 'controller'), findings };
}

// An ordinary power MOSFET with a gate voltage that some of its kind don't even start to conduct at:
// their threshold is up to 4 V, and their resistance is given for 10 V (IRF540N, Infineon, page 3).
const needsMoreGate = (e: CatalogEntry, gate: number | undefined, source: number | undefined): boolean =>
  gate !== undefined && source !== undefined && e.package.type !== 'TO-92' && !LOGIC_LEVEL.test(e.id) && (e.polarity === 'p' ? source - gate : gate - source) > 1.5 && (e.polarity === 'p' ? source - gate : gate - source) < 4.5;

// A transistor meant as a switch that keeps a good part of the voltage for itself: its emitter is on a
// supply, a board's pin, a switch or a supply drives it, and nothing makes it an amplifier or part of a sensor.
function halfOn(b: Base, p: Part, e: CatalogEntry, r: PartReading): boolean {
  const net = b.netOf(`${p.ref}.E`);
  if (net === undefined || !b.held.has(net) || Math.abs(r.milliamps) < LED_LEAST_MILLIAMPS || Math.abs(r.volts) < (DARLINGTON.test(e.description) ? 2.5 : 1)) return false;
  const driver = b.netOf(`${p.ref}.B`);
  const near = b.c.nets.find((n) => n.name === driver)?.pins.map(refOf) ?? [];
  const kinds = near.map((ref) => b.c.parts.find((x) => x.ref === ref)?.kind);
  if (kinds.some((k) => k === 'capacitor' || k === 'capacitor-polarized' || k === 'photoresistor' || k === 'thermistor' || k === 'phototransistor')) return false;
  // One resistor, from a supply: a divider or a resistor from the collector is an amplifier's.
  if (near.length === 2 && kinds.includes('resistor') && [...b.held.keys()].some((h) => b.c.nets.find((n) => n.name === h)?.pins.some((x) => near.includes(refOf(x)) && refOf(x) !== p.ref))) return true;
  const source = near.flatMap((ref) => (b.c.parts.find((x) => x.ref === ref)?.kind === 'resistor' ? b.c.nets.filter((n) => n.name !== driver && n.pins.some((x) => refOf(x) === ref)).flatMap((n) => n.pins) : [])).concat(b.c.nets.find((n) => n.name === driver)?.pins ?? []);
  return source.some((pin) => b.controls.some((x) => x.id === pin || x.ref === refOf(pin)) && b.entry(refOf(pin))?.family !== 'potentiometer');
}

// A number as people say it: two figures or so.
export function said(x: number): string {
  const size = Math.abs(x);
  if (size < 0.0005) return '0';
  return String(Number(x.toPrecision(size >= 100 ? 3 : 2)));
}

// The states looked at besides the one shown: each choice changed by itself. Past this many it would
// take too long, and there is nothing new in them.
const MOST_STATES = 40;

export function simulate(drawn: Circuit, catalog: Catalog, chosen: Choices = {}): Simulation | undefined {
  const base = baseOf(drawn, catalog, chosen);
  if (!base) return undefined;
  const swings = new Set([...swinging(base), ...undriven(base)]);
  const now = stateOf(base, swings);
  if (!now) return undefined;
  const wires = base.c.nets.map((n): WireReading => {
    const volts = now.volts.get(n.name);
    return volts !== undefined ? { net: n.name, volts: Math.abs(volts) < 5e-4 ? 0 : volts } : { net: n.name, why: now.floating.has(n.name) ? 'floating' : 'unknown' };
  });
  return { controls: base.controls, wires, parts: now.parts, left: now.left, findings: now.findings };
}

// Everything that can go wrong in any one state: as it is shown first, and with each choice changed.
export function simulatedChecks(drawn: Circuit, catalog: Catalog, known: CheckResult[] = []): SimFinding[] {
  const base = baseOf(drawn, catalog, {});
  if (!base) return [];
  const swings = new Set([...swinging(base), ...undriven(base)]);
  const first = stateOf(base, swings);
  if (!first) return [];
  const out = new Map(first.findings.map((f) => [`${f.code} ${f.refs.join()}`, f]));
  // A pull-up is only for reading a button: on anything else no program would switch it in.
  const others = base.controls.flatMap((x) => x.options.filter((o) => o.value !== x.value && o.value !== 'pullup').map((o) => ({ x, o }))).slice(0, MOST_STATES);
  for (const { x, o } of others) {
    const state = stateOf({ ...base, controls: base.controls.map((y) => (y === x ? { ...y, value: o.value } : y)) }, swings);
    for (const f of state?.findings ?? []) {
      const key = `${f.code} ${f.refs.join()}`;
      if (!out.has(key)) out.set(key, { ...f, when: `${x.label}: ${o.label.toLowerCase()}` });
    }
  }
  // Said already by the electrical checks, about the same part.
  return [...out.values()].filter((f) => !known.some((k) => k.refs.some((r) => f.refs.includes(r)) && SAID_BY[f.code].test(k.code)));
}

// Everything the checks find: the rules (checks.ts), then what the voltages and currents show. The
// rules stand by themselves: a circuit that can't be worked out loses none of them.
export function allChecks(circuit: Circuit, catalog: Catalog): CheckResult[] {
  const rules = electricalChecks(circuit, catalog);
  let worked: SimFinding[] = [];
  try {
    worked = simulatedChecks(circuit, catalog, rules);
  } catch {
    // Such as a wire to a pin the part doesn't have, which is said as a problem of its own.
  }
  return [...rules, ...worked.map(({ severity, code, message, refs, when }) => ({ severity, code, message: when ? `${message} (${when})` : message, refs }))];
}

const SAID_BY: Record<SimFinding['code'], RegExp> = {
  SHORT: /SHORT|SWITCH/,
  RESISTOR_HOT: /RESISTOR_HOT/,
  LED_TOO_MUCH_CURRENT: /^LED_/,
  PIN_OVERLOADED: /BOARD_PIN_WEAK/,
  PIN_OVERVOLTAGE: /BOARD_PIN_VOLTAGE/,
  TRANSISTOR_OVERLOADED: /TRANSISTOR_/,
  TRANSISTOR_HOT: /TRANSISTOR_/,
  TRANSISTOR_HALF_ON: /TRANSISTOR_/,
  GATE_VOLTAGE_LOW: /TRANSISTOR_|BOARD_PIN_WEAK/,
  REGULATOR_HOT: /REGULATOR_/,
};
