// Every ready project: the examples, easiest first, and those in projects/. Apart from the parts catalog,
// so that the start page can show them before it has loaded.

import { examples } from '../samples.ts';
import type { Project } from './projects.ts';

const files = import.meta.glob('../../../projects/*.json', { eager: true, import: 'default' }) as Record<string, Omit<Project, 'id'>>;

// What the examples do, as they have no words of their own.
const ABOUT: Record<string, string> = {
  'First light': 'One LED that lights. The place to start.',
  'LED blinker': 'A 555 timer blinks an LED, with no program.',
  'Two-LED flasher': 'A 555 timer lights two LEDs in turn.',
  'Arduino blink': 'The Arduino blinks an LED: the Blink sketch that comes with the Arduino program.',
};
const slug = (name: string) => name.toLowerCase().replace(/\W+/g, '-');

export const projects: Project[] = [
  ...examples.map((e) => ({ id: slug(e.name), name: e.name, about: ABOUT[e.name] ?? '', circuit: e.circuit })),
  ...Object.entries(files).map(([path, p]) => ({ id: path.replace(/^.*\/|\.json$/g, ''), ...p })),
];
