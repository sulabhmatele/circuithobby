// The lines of a shopping list: each different part of a circuit once, with how many, then what every
// build needs.

import type { Catalog } from '../../../core/src/catalog.ts';
import type { Circuit } from '../../../core/src/circuit.ts';
import { listItem } from '../../../core/src/steps.ts';
import type { KitItem } from '../../../core/src/steps.ts';
import { kindOf, PARTS } from '../projects/projects.ts';

export interface Line {
  id: string;
  // The kind of part, as the list of what someone has names it (PARTS).
  kind?: string;
  item: KitItem;
  name: string;
  count: number;
}

// A name that says what it is where its value alone doesn't: "330 Ω resistor".
const NAMED: Record<string, string> = { resistor: 'resistor', capacitor: 'ceramic capacitor', 'capacitor-polarized': 'electrolytic capacitor', inductor: 'inductor' };

export function linesOf(circuit: Circuit, catalog: Catalog): Line[] {
  const lines = new Map<string, Line>();
  for (const part of circuit.parts) {
    const kind = kindOf(part);
    const item = listItem(part, catalog);
    const own = part.kind === 'ic' ? (PARTS[kind] ?? item.label) : part.kind === 'photoresistor' ? PARTS.photoresistor : NAMED[part.kind] ? `${item.label} ${NAMED[part.kind]}` : item.label;
    // A knob's value matters, and its usual name doesn't say it.
    const name = part.kind === 'ic' && part.value ? item.label : own;
    const id = `${kind} ${name}`;
    const line = lines.get(id);
    if (line) line.count++;
    else lines.set(id, { id, kind, item, name: name[0].toUpperCase() + name.slice(1), count: 1 });
  }
  const list = [...lines.values()];
  // Boards first: they are what the rest is chosen for.
  const board = (l: Line) => (l.item.kind === 'controller' ? 0 : 1);
  list.sort((a, b) => board(a) - board(b));
  const powered = circuit.parts.some((p) => p.kind === 'battery' || (p.part && catalog.entry(p.part)?.family === 'controller'));
  const volts = powered ? [] : circuit.supplies.filter((s) => s.volts !== 0).map((s) => s.volts);
  for (const v of new Set(volts)) list.push({ id: `supply ${v}`, item: { kind: 'supply', label: `${v} V`, count: 1 }, name: `${v} V battery or power supply`, count: 1 });
  list.push({ id: 'breadboard', item: { kind: 'board', label: 'Breadboard', count: 1 }, name: 'Breadboard', count: 1 });
  const rings = circuit.parts.some((p) => p.part && catalog.entry(p.part)?.package.type === 'MICROBIT');
  if (rings) list.push({ id: 'clips', item: { kind: 'wire', label: 'Crocodile clip to male jumper wire', count: 1, colour: 'other' }, name: 'Wires with a crocodile clip at one end and a jumper pin at the other', count: 1 });
  list.push({ id: 'wires', item: { kind: 'wire', label: 'Jumper wire', count: 1, colour: 'other' }, name: 'Jumper wires', count: 1 });
  return list;
}
