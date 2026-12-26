// The ready circuit that comes first, by its file in fixtures/circuits. It has a page of its own, as every
// project in projects/ has (web/build-pages.ts).
export const EXAMPLES: { name: string; file: string }[] = [
  { name: 'Hello LED', file: 'first-light' },
];

// Circuits with one mistake each, by their file in fixtures/mistakes: linked from the schematic
// checker page (web/build-pages.ts), each opening straight to what was found.
export const MISTAKES: { name: string; file: string }[] = [
  { name: 'LED, no resistor', file: 'led-no-resistor' },
  { name: '555, no ground', file: 'ne555-no-ground' },
];
