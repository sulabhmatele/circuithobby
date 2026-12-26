// Every ready project: the example and those in projects/. Apart from the parts catalog,
// so that the start page can show them before it has loaded.

import { examples } from '../samples.ts';
import type { Project } from './projects.ts';

const files = import.meta.glob('../../../projects/*.json', { eager: true, import: 'default' }) as Record<string, Omit<Project, 'id'>>;

// What the examples do, as they have no words of their own.
const ABOUT: Record<string, string> = {
  'first-light': 'One LED that lights. The place to start.',
};

// Easiest first, those that need no board before the rest. One not named here comes last.
const ORDER = [
  'first-light', 'night-light', 'cookie-jar-alarm', 'goodnight-light', 'light-chaser', 'pocket-organ',
  'tea-light', 'code-lock', 'morse-messenger', 'auto-off-switch',
  'dice', 'memory-game', 'study-timer',
  'pi-traffic-light', 'internet-light', 'umbrella-light', 'pi-reaction-game', 'photo-booth',
  'jetson-blink', 'jetson-heat-light', 'jetson-visitor-light',
];
const placeOf = (id: string) => (ORDER.indexOf(id) + 1 || ORDER.length + 1);

export const projects: Project[] = [
  ...examples.map((e) => ({ id: e.id, name: e.name, about: ABOUT[e.id] ?? '', circuit: e.circuit })),
  ...Object.entries(files).map(([path, p]) => ({ id: path.replace(/^.*\/|\.json$/g, ''), ...p })),
].sort((a, b) => placeOf(a.id) - placeOf(b.id));
