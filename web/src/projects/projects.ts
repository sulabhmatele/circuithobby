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
  'RPI-2B': 'Raspberry Pi 2',
  'RPI-3B': 'Raspberry Pi 3B',
  'RPI-4B': 'Raspberry Pi 4B',
  'RPI-5': 'Raspberry Pi 5',
  'RPI-ZERO-2W': 'Raspberry Pi Zero 2 W',
  'RPI-BREAKOUT': 'Raspberry Pi with a breakout board',
  'JETSON-ORIN-NANO': 'Jetson Orin Nano',
  'JETSON-NANO': 'Jetson Nano',
  'RPI-PICO': 'Raspberry Pi Pico',
  'ARDUINO-UNO': 'Arduino Uno',
  'ARDUINO-NANO': 'Arduino Nano',
  'ARDUINO-MEGA': 'Arduino Mega',
  'MICROBIT-V2': 'BBC micro:bit V2',
  'ESP32-DEVKIT-V1': 'ESP32 DevKit V1',
  'ESP32-DEVKITC': 'ESP32-DevKitC',
  'NODEMCU-ESP8266': 'ESP8266 NodeMCU',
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
  CD4017BE: 'CD4017 counter chip',
  'AI-1223-TWT-5V-2-R': '5 V buzzer',
  'AST-01508MR-R': 'Small 8 ohm speaker',
  diode: 'Diodes',
  capacitor: 'Ceramic capacitors',
  'capacitor-polarized': 'Electrolytic capacitors',
  'HC-SR04': 'Distance sensor (HC-SR04)',
  'HC-SR501': 'Motion sensor (PIR)',
  DHT11: 'DHT11 temperature sensor',
  'LCD1602-I2C': 'LCD, 2 lines, I2C',
  'OLED-SSD1306': 'Small OLED screen',
  RC522: 'RFID card reader (RC522)',
  'RGB-LED': 'RGB LED module',
  SG90: 'Small servo (SG90)',
  'TT-MOTOR': 'Yellow gear motors',
  L9110S: 'L9110S motor driver',
  battery: 'Battery holder',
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

const BREAKOUT = 'RPI-BREAKOUT';
export function matchOf(project: Project, have: ReadonlySet<string>): Match {
  // With the breakout board there, the build is on the breadboard: that comes before the Raspberry Pi's own header.
  const board = project.boards && ([BREAKOUT, ...project.boards].find((b) => have.has(b) && project.boards!.includes(b)) ?? project.boards[0]);
  const circuit = board ? onBoard(project, board) : project.circuit;
  const needs = [...new Set(circuit.parts.map(kindOf))];
  return { project, ...(board ? { board } : {}), missing: needs.filter((n) => !have.has(n)) };
}

// Those that need the fewest more parts first, and otherwise in the order they are listed.
export const matches = (projects: Project[], have: ReadonlySet<string>): Match[] =>
  projects.map((p) => matchOf(p, have)).sort((a, b) => a.missing.length - b.missing.length);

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
