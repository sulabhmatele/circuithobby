// The list of parts someone has: plain words, one entry for each kind of part, with how many there
// are where that is known ("LED, red × 5").

import type { FoundPart } from '../../../server/protocol.ts';

// What most people have in a drawer. One tap each.
export const COMMON = ['Raspberry Pi 3B', 'Raspberry Pi 4B', 'Raspberry Pi 5', 'Raspberry Pi Pico', 'Arduino Uno', 'Arduino Nano', 'ESP32 board', 'ESP8266 NodeMCU', 'Raspberry Pi Zero 2 W', 'Raspberry Pi 2', 'Arduino Mega', 'BBC micro:bit', 'Jetson Orin Nano', 'Jetson Nano', 'LEDs', 'Resistors', 'Push buttons', 'Light sensor (LDR)', 'Knob (potentiometer)', 'Buzzer', '9 V battery', 'Raspberry Pi camera'];

export const LONGEST = 80;
export const MOST = 80;

const bare = (s: string) => s.replace(/\s*×\s*\d+$/, '').trim().toLowerCase();
const countOf = (s: string) => Number(/×\s*(\d+)$/.exec(s)?.[1] ?? 1);
export const has = (list: string[], name: string) => list.some((x) => bare(x) === bare(name));

export const withCount = (name: string, count: number): string => (count > 1 ? `${name} × ${count}` : name);

// Added at the end. One that is there already keeps its place, with the higher count: the same box of
// parts may be in two photos.
export function added(list: string[], more: string[]): string[] {
  const out = [...list];
  for (const raw of more) {
    const text = raw.replace(/\s+/g, ' ').trim().slice(0, LONGEST);
    if (!text) continue;
    const at = out.findIndex((x) => bare(x) === bare(text));
    if (at >= 0) out[at] = countOf(text) > countOf(out[at]) ? text : out[at];
    else if (out.length < MOST) out.push(text);
  }
  return out;
}

export const without = (list: string[], name: string): string[] => list.filter((x) => bare(x) !== bare(name));

// What was typed: several at once with commas or lines between them. "2,2k" is one value, and so is "LED, red".
export const typed = (text: string): string[] =>
  text
    .split(/\n|;|,(?!\d)/)
    .map((x) => x.trim())
    .filter(Boolean)
    .reduce<string[]>((out, x) => (out.length && /^(red|green|blue|yellow|white|orange)$/i.test(x) && /led/i.test(out.at(-1)!) ? [...out.slice(0, -1), `${out.at(-1)}, ${x}`] : [...out, x]), []);

export interface Seen extends FoundPart {
  // It goes in the list.
  take: boolean;
}
// What is certain is ticked already. The rest waits for a look.
export const asSeen = (parts: FoundPart[]): Seen[] => [...parts].sort((a, b) => Number(b.sure) - Number(a.sure)).map((p) => ({ ...p, take: p.sure }));
