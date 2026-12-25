// What the student is working on, kept for as long as the tab is open. A refresh loses nothing,
// and neither does a phone that drops the page while the student is in their AI chat. It stays
// in this browser and is gone when the tab is closed: lab computers are shared.

import { LETTERINGS, RAIL_ORDERS, railOrderId } from '../../core/src/board.ts';
import type { Lettering, RailColours, RailOrder } from '../../core/src/board.ts';
import { CIRCUIT_FORMAT } from '../../core/src/circuit.ts';
import type { Circuit } from '../../core/src/circuit.ts';
import type { FileKind } from '../../core/src/import.ts';
import type { WireStyle } from '../../core/src/place.ts';
import type { Job } from './list/job.ts';
import type { PreparedImage } from './read/image.ts';

// The questions of the Check screen the student was not sure about: wires by their name, chips by
// their number, and which wire is ground.
export interface Unsure {
  wires?: string[];
  refs?: string[];
  ground?: true;
}

export interface Work {
  circuit: Circuit;
  // It went through the Check screen, so it may be built.
  passed: boolean;
  // What the reading step had to say, and whether the circuit came from the demo reader, from
  // someone else's link, from an LTspice, KiCad or netlist file, was planned by the helper, or is drawn
  // by the student.
  // Nothing for one of our own. Left: what a file had that couldn't be brought in, until the
  // student has added it or chosen to build without it. Unsure: what is not asked again.
  reading: { notes: string[]; demo: boolean; shared?: boolean; drawn?: boolean; planned?: boolean; program?: Job['program']; file?: FileKind; left?: string[]; unsure?: Unsure } | null;
  // The parts found the same as on the student's schematic, and what they were joined to then.
  same?: Record<string, string>;
}

const WORK = 'circuithobby:work';
const DRAWING = 'circuithobby:drawing';
const PHOTO = 'circuithobby:photo';
const ANSWER = 'circuithobby:answer';
const RAILS = 'circuithobby:rails';
const LETTERING = 'circuithobby:lettering';
// What was kept before the lettering was asked: see fromNumbering.
const NUMBERING = 'circuithobby:numbering';
const WIRES = 'circuithobby:wires';
const SIZE = 'circuithobby:board-size';
const DIAGRAM = 'circuithobby:diagram';
const JOB = 'circuithobby:job';
const GOT = 'circuithobby:got';
const MAKING = 'circuithobby:making';

// Storage can be blocked or full. Then the work just isn't kept.
function keep(key: string, value: unknown): void {
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    try {
      sessionStorage.removeItem(key);
    } catch {
      // Blocked altogether.
    }
  }
}

function kept(key: string): unknown {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

// What the student's own board looks like is remembered longer, on this device: the next build starts
// with the board of the last one.
function keepLong(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    keep(key, value);
  }
}

function keptLong(key: string): unknown {
  try {
    const value = localStorage.getItem(key);
    if (value !== null) return JSON.parse(value);
  } catch {
    // Blocked: what the tab keeps is all there is.
  }
  return kept(key);
}

export const keepWork = (work: Work | null): void => keep(WORK, work);

// The work the tab keeps, if any, as it was kept. It is checked against the catalog before it opens
// again (reopen.ts).
export function storedWork(): Work | null {
  const work = kept(WORK) as Work | null;
  return work?.circuit?.format === CIRCUIT_FORMAT ? work : null;
}

// The drawing stays when another circuit is opened.
export const keepDrawing = (circuit: Circuit): void => keep(DRAWING, circuit);

// As it was kept, like storedWork.
export function storedDrawing(): Circuit | null {
  const circuit = kept(DRAWING) as Circuit | null;
  return circuit?.format === CIRCUIT_FORMAT ? circuit : null;
}

interface KeptPhoto {
  data: string;
  width: number;
  height: number;
}

export function keepPhoto(photo: PreparedImage): void {
  const reader = new FileReader();
  reader.onload = () => keep(PHOTO, { data: String(reader.result), width: photo.width, height: photo.height } satisfies KeptPhoto);
  reader.readAsDataURL(photo.blob);
}

export function keptPhoto(): PreparedImage | null {
  const photo = kept(PHOTO) as KeptPhoto | null;
  if (!photo) return null;
  try {
    const bytes = Uint8Array.from(atob(photo.data.slice(photo.data.indexOf(',') + 1)), (c) => c.charCodeAt(0));
    const blob = new Blob([bytes], { type: 'image/jpeg' });
    return { blob, url: URL.createObjectURL(blob), width: photo.width, height: photo.height };
  } catch {
    return null;
  }
}

// The first pasted answer, while the student is away getting a second one.
export const keepAnswer = (raw: unknown): void => keep(ANSWER, raw);
export const keptAnswer = (): unknown => kept(ANSWER);

// What was typed on the start page.
export interface Making {
  want: string;
  have: string;
}
export const keepMaking = (making: Making | null): void => keep(MAKING, making);
export const keptMaking = (): Making | null => kept(MAKING) as Making | null;

// The project being built, whose shopping list and program stay with it until another one is opened; and
// what is ticked on that list.
export const keepJob = (job: Job | null): void => keep(JOB, job);
export const keptJob = (): Job | null => kept(JOB) as Job | null;
export const keepGot = (got: { title: string; ids: string[] }): void => keep(GOT, got);
export function keptGot(title: string): string[] | undefined {
  const got = kept(GOT) as { title: string; ids: string[] } | null;
  return got?.title === title ? got.ids : undefined;
}

// Which colours are where on the student's board: the most common ones until they say otherwise, and
// kept for the next circuit.
export const keepRails = (order: RailOrder): void => keepLong(RAILS, railOrderId(order));
export function keptRails(): RailOrder | undefined {
  fromNumbering();
  return RAIL_ORDERS.find((o) => railOrderId(o) === keptLong(RAILS));
}

// And which letters it prints by its rows, asked with the colours and kept the same way. Colours
// kept before this was asked come without it, so it is asked then on its own.
export const keepLettering = (lettering: Lettering): void => keepLong(LETTERING, lettering);
export function keptLettering(): Lettering | undefined {
  fromNumbering();
  return LETTERINGS.find((l) => l === keptLong(LETTERING));
}

// Kept before: which end column 1 was at, the board held with row a at the top. At the left end
// that is a board with a at the top. At the right end it is one with j at the top, now held the
// other way round: the edge they called the bottom one is at the top, and each pair of lines
// reads the other way.
const turned = (o: RailOrder): RailOrder => {
  const flip = (c: RailColours): RailColours => (c === 'red-blue' ? 'blue-red' : 'red-blue');
  return { top: flip(o.bottom), bottom: flip(o.top) };
};
function fromNumbering(): void {
  const was = kept(NUMBERING);
  if (was === null) return;
  keep(NUMBERING, null);
  if ((was !== 'left' && was !== 'right') || keptLong(LETTERING) !== null) return;
  keepLong(LETTERING, was === 'left' ? 'a-top' : 'j-top');
  const rails = RAIL_ORDERS.find((o) => railOrderId(o) === keptLong(RAILS));
  if (was === 'right' && rails) keepRails(turned(rails));
}

// The wires the student builds with: jumper wires unless they said flat ones. Kept like the rails.
export const keepWires = (wires: WireStyle): void => keepLong(WIRES, wires);
export const keptWires = (): WireStyle => (keptLong(WIRES) === 'flat' ? 'flat' : 'jumper');

// The breadboard they build on: the long one with 830 holes unless they picked the short one with 400.
export type BoardSize = 'full' | 'half';
export const keepSize = (size: BoardSize): void => keepLong(SIZE, size);
export const keptSize = (): BoardSize => (keptLong(SIZE) === 'half' ? 'half' : 'full');

// Whether the circuit diagram is shown beside the board. Nothing until they have opened or closed it.
export const keepDiagram = (open: boolean): void => keepLong(DIAGRAM, open);
export const keptDiagram = (): boolean | undefined => {
  const open = keptLong(DIAGRAM);
  return typeof open === 'boolean' ? open : undefined;
};

export function forgetWork(): void {
  for (const key of [WORK, DRAWING, PHOTO, ANSWER, MAKING, JOB, GOT]) keep(key, null);
}
