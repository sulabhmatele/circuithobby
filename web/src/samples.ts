// The circuits behind the debug screen's example and the first ready project. Apart from the catalog
// (data.ts), so that the start page can show them before it has loaded.

import type { Circuit } from '../../core/src/circuit.ts';
import { EXAMPLES } from './examples.ts';
import blinker from '../../fixtures/circuits/ne555-blinker.json';
import firstLight from '../../fixtures/circuits/first-light.json';

// JSON imports widen tuples to arrays; the fixture itself is checked by the core tests.
export const sampleCircuit = blinker as unknown as Circuit;

// The ready circuits that aren't in projects/.
export interface Example {
  id: string;
  name: string;
  circuit: Circuit;
}
const exampleCircuits: Record<string, unknown> = { 'first-light': firstLight };
export const examples: Example[] = EXAMPLES.map((e) => ({ id: e.file, name: e.name, circuit: exampleCircuits[e.file] as Circuit }));
