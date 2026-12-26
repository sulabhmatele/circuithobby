// The colours of a module, for its 3D model (module.ts) and its small picture (build/PartIcon.tsx),
// which is shown before the 3D view has loaded.

import type { ModuleBoard, ModuleThing, Tone } from '../../../core/src/module-board.ts';

// Its board's top, and its edge.
export const BOARD_FACE: Record<NonNullable<ModuleBoard['colour']>, { top: string; edge: string }> = {
  blue: { top: '#3149b8', edge: '#22358c' },
  green: { top: '#1f8a5b', edge: '#166a45' },
  red: { top: '#c8343c', edge: '#98242b' },
  black: { top: '#2b2a45', edge: '#201f36' },
};
export const TONE: Record<Tone, string> = {
  dark: '#1f2230',
  metal: '#dfe3ea',
  steel: '#8f959c',
  white: '#f1f1ec',
  milky: '#e5e8e9',
  clear: '#e4ecef',
  // As the blue of the trimmer that goes in the breadboard (device.ts), and the paler blue of a DHT11.
  blue: '#2a66c6',
  sky: '#4a9be0',
  orange: '#ee8420',
  yellow: '#efc41f',
  tan: '#b59a6c',
  grey: '#5a6068',
  green: '#23935f',
  amber: '#f2c14e',
  brass: '#cfa347',
  red: '#e0423b',
};
const USUAL: Partial<Record<ModuleThing['shape'], Tone>> = { terminals: 'blue', socket: 'white', columns: 'yellow', servo: 'blue', gearmotor: 'yellow', stepper: 'metal', can: 'metal', mic: 'metal', basket: 'metal', dome: 'milky', fork: 'dark', radio: 'green', crystal: 'metal', shaft: 'metal' };
// The colour of a wire of a part's own, by its name. One known by no colour is grey: a motor's two wires can
// have any.
const LEAD: Record<string, string> = { brown: '#7a4a24', red: '#d0342c', orange: '#ee8420', black: '#222428', white: '#e9e9e4', yellow: '#efc41f', blue: '#2f6fd6', pink: '#e58fae', green: '#2f9a55', grey: '#8d939a', purple: '#7f5fc4' };
// Those of a strip of LEDs, as most photos show them. A step never says them: they differ between strips.
Object.assign(LEAD, { '+5V': LEAD.red, DIN: LEAD.green, GND: LEAD.white });
export const leadColour = (name: string): string => LEAD[name] ?? LEAD.grey;
export const toneOf = (t: ModuleThing): Tone => t.tone ?? USUAL[t.shape] ?? 'dark';
