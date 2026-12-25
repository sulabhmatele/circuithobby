// What a build step connects, in the terms of the circuit diagram: the part, the wires it touches, and
// one line in words.

import type { Circuit } from '../../../core/src/circuit.ts';
import type { Placement } from '../../../core/src/place.ts';
import type { BuildStep } from '../../../core/src/steps.ts';

export interface Joins {
  ref?: string;
  nets: Set<string>;
  says?: string;
}

const listed = (names: string[]): string => (names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
const refOf = (pin: string) => pin.slice(0, pin.indexOf('.'));
const nameOf = (pin: string) => pin.slice(pin.indexOf('.') + 1);

// A supply by its voltage.
function supplyOf(circuit: Circuit, net: string): string | undefined {
  const volts = circuit.supplies.find((s) => s.net === net)?.volts;
  return volts === undefined ? undefined : volts === 0 ? 'ground' : `${volts > 0 ? '+' : ''}${volts} V`;
}

export function joinsOf(circuit: Circuit, placement: Placement, step: BuildStep | undefined): Joins {
  if (!step) return { nets: new Set() };
  if (step.power) {
    const nets = new Set(circuit.supplies.map((s) => s.net));
    return { nets, says: 'Power reaches the circuit here.' };
  }
  const { item } = step;
  if (!item) return { nets: new Set() };
  const chip = (ref: string) => circuit.parts.find((p) => p.ref === ref)?.kind === 'ic';
  if (item.type === 'jumper') {
    const jumper = placement.jumpers.find((j) => j.id === item.id);
    const net = jumper && circuit.nets.find((n) => n.name === jumper.net);
    if (!net) return { nets: new Set() };
    const supply = supplyOf(circuit, net.name);
    // A chip or a board has many pins, so it says which; a part of two legs is said by its name.
    const ends = [...new Set(net.pins.map((p) => (chip(refOf(p)) ? `${refOf(p)} ${nameOf(p)}` : refOf(p))))];
    const some = ends.length > 5 ? [...ends.slice(0, 4), `${ends.length - 4} more`] : ends;
    const says = supply ? `This wire carries ${supply} to ${listed(some)}.` : `This wire is part of the line that joins ${listed(some)}.`;
    return { nets: new Set([net.name]), says };
  }
  const own = circuit.nets.filter((n) => n.pins.some((p) => refOf(p) === item.id));
  const met = [...new Set(own.flatMap((n) => [supplyOf(circuit, n.name) ?? [], n.pins.map(refOf)].flat()))].filter((x) => x !== item.id);
  // What shares only a supply with it is not what it is joined to.
  const near = met.filter((x) => own.some((n) => supplyOf(circuit, n.name) === x || (!supplyOf(circuit, n.name) && n.pins.some((p) => refOf(p) === x))));
  return { ref: item.id, nets: new Set(own.map((n) => n.name)), says: near.length ? `${item.id} connects to ${listed(near.length > 6 ? [...near.slice(0, 5), `${near.length - 5} more`] : near)}.` : undefined };
}
