// The ready projects (projects/*.json), and which of them can be made with the parts someone has. All of
// it is found here in the browser, without AI.

import type { Circuit, Part } from '../../../core/src/circuit.ts';
import { MAKER, SOURCE_URL } from '../repo.ts';

export interface Project {
  id: string;
  name: string;
  about: string;
  // Boards it works on unchanged, the first of them the one its circuit has. Left out where there is no
  // choice.
  boards?: string[];
  notes?: string[];
  links?: { title: string; url: string }[];
  program?: { language: string; code: string[] };
  circuit: Circuit;
}

// What someone may have, by the kind of a part or the part itself. A value isn't asked for: which
// resistors a project needs is listed with it.
export const PARTS: Record<string, string> = {
  'RPI-3B': 'Raspberry Pi 3B',
  'RPI-4B': 'Raspberry Pi 4B',
  'RPI-5': 'Raspberry Pi 5',
  'JETSON-ORIN-NANO': 'Jetson Orin Nano',
  'RPI-PICO': 'Raspberry Pi Pico',
  'ARDUINO-UNO': 'Arduino Uno',
  'ARDUINO-NANO': 'Arduino Nano',
  resistor: 'Resistors',
  led: 'LEDs',
  'B3F-1000': 'Push buttons',
  photoresistor: 'Light sensor (LDR)',
  '3296W': 'Knob (potentiometer)',
  LM35DZ: 'LM35 temperature sensor',
  'G5V-2': '5 V relay',
  BC547: 'BC547 transistor',
  PN2222A: 'PN2222A transistor',
  '2N7000': '2N7000 MOSFET',
  NE555P: '555 timer',
  diode: 'Diodes',
  capacitor: 'Ceramic capacitors',
  'capacitor-polarized': 'Electrolytic capacitors',
};

// The program as it is copied, with where it comes from in its first line.
export function creditedCode(name: string, program: NonNullable<Project['program']>): string {
  const mark = program.language === 'Arduino' ? '//' : '#';
  return [`${mark} ${name}, from CircuitHobbyHub by ${MAKER.name}: ${SOURCE_URL}`, ...program.code].join('\n');
}

export const kindOf = (p: Part): string => (p.kind === 'ic' ? (p.part ?? '') : p.kind);

// The project on another of its boards.
export function onBoard(project: Project, board: string): Circuit {
  const first = project.boards?.[0];
  return { ...project.circuit, parts: project.circuit.parts.map((p) => (first && p.part === first ? { ...p, part: board } : p)) };
}

export interface Match {
  project: Project;
  // The board to build it on: one they have, or its first.
  board?: string;
  missing: string[];
}

export function matchOf(project: Project, have: ReadonlySet<string>): Match {
  const board = project.boards && (project.boards.find((b) => have.has(b)) ?? project.boards[0]);
  const circuit = board ? onBoard(project, board) : project.circuit;
  const needs = [...new Set(circuit.parts.map(kindOf))];
  return { project, ...(board ? { board } : {}), missing: needs.filter((n) => !have.has(n)) };
}

// Those that need the fewest more parts first, and otherwise in the order they are listed.
export const matches = (projects: Project[], have: ReadonlySet<string>): Match[] =>
  projects.map((p) => matchOf(p, have)).sort((a, b) => a.missing.length - b.missing.length);

// What goes in the box: "2 × resistor 330 Ω". The board is said by its name.
export function shoppingOf(circuit: Circuit): string[] {
  const count = new Map<string, number>();
  for (const p of circuit.parts) {
    const kind = kindOf(p);
    const ohm = kind === 'resistor' ? ' Ω' : '';
    const name =
      kind === 'resistor' ? `resistor ${p.value}${ohm}`
      : kind === 'led' ? `${p.value ?? ''} LED`.trim()
      : kind === 'capacitor' || kind === 'capacitor-polarized' ? `${kind === 'capacitor' ? 'ceramic' : 'electrolytic'} capacitor ${p.value}F`
      : kind === 'diode' ? 'diode, such as 1N4148 or 1N4007'
      : kind === 'photoresistor' ? 'light sensor (LDR)'
      : kind === 'B3F-1000' ? 'push button'
      : (PARTS[kind] ?? kind);
    count.set(name, (count.get(name) ?? 0) + 1);
  }
  const volts = circuit.supplies.find((s) => s.volts > 0)?.volts;
  return [...[...count].map(([name, n]) => (n > 1 ? `${n} × ${name}` : name)), ...(volts ? [`${volts} V battery or supply`] : []), 'breadboard and jumper wires'];
}

const KEPT = 'circuithobby:have';
export function keptParts(): Set<string> {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(KEPT) ?? '[]');
    return new Set(Array.isArray(kept) ? kept.filter((x): x is string => typeof x === 'string' && x in PARTS) : []);
  } catch {
    return new Set();
  }
}
export function keepParts(have: ReadonlySet<string>): void {
  try {
    localStorage.setItem(KEPT, JSON.stringify([...have]));
  } catch {
    // Storage blocked: they are asked again next time.
  }
}
