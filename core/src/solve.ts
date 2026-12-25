// Works out the steady voltages of a circuit: every node takes in as much current as it gives.
// Parts are described only by the current into each of their legs at given voltages, so that a
// resistor, an LED and a transistor are all the same to it. What each part is comes from
// simulate.ts.

// A leg on a node to be found (0, 1, ...), or on a wire held at a voltage.
export type Leg = number | { volts: number };

export interface Element {
  legs: Leg[];
  // The current into each leg, in amps, at these voltages.
  amps: (volts: number[]) => number[];
}

const at = (leg: Leg, v: ArrayLike<number>): number => (typeof leg === 'number' ? v[leg] : leg.volts);

export const ampsInto = (e: Element, v: ArrayLike<number>): number[] => e.amps(e.legs.map((l) => at(l, v)));

// Every node leaks a little to ground, so that one joined to nothing has a voltage too.
const LEAK = 1e-10;
const STEP = 1e-6;
const MOST_STEPS = 600;

// The voltage of each node, or undefined when it doesn't settle. The circuit is let settle as a real
// one does when power comes on: each node is held back at first, less and less as it stops moving.
export function solve(nodes: number, elements: Element[]): Float64Array | undefined {
  const v = new Float64Array(nodes);
  if (!nodes) return v;
  let hold = 1;
  let last = Infinity;
  for (let step = 0; step < MOST_STEPS; step++) {
    const g = Array.from({ length: nodes }, () => new Float64Array(nodes + 1));
    for (let n = 0; n < nodes; n++) {
      g[n][n] = LEAK + hold;
      g[n][nodes] = -v[n] * LEAK;
    }
    for (const e of elements) {
      const volts = e.legs.map((l) => at(l, v));
      const amps = e.amps(volts);
      e.legs.forEach((row, r) => {
        if (typeof row === 'number') g[row][nodes] -= amps[r];
      });
      e.legs.forEach((col, c) => {
        if (typeof col !== 'number') return;
        const up = [...volts];
        const down = [...volts];
        up[c] += STEP;
        down[c] -= STEP;
        const [a, b] = [e.amps(up), e.amps(down)];
        e.legs.forEach((row, r) => {
          if (typeof row === 'number') g[row][col] += (a[r] - b[r]) / (2 * STEP);
        });
      });
    }
    const off = Math.max(...g.map((row) => Math.abs(row[nodes])));
    const dv = eliminate(g, nodes);
    if (!dv) return undefined;
    const most = Math.max(...dv.map(Math.abs));
    const scale = most > 1 ? 1 / most : 1;
    for (let n = 0; n < nodes; n++) v[n] += dv[n] * scale;
    if (!Number.isFinite(most)) return undefined;
    if (hold < 1e-9 && most < 1e-5) return v;
    hold = Math.min(1, Math.max(1e-13, hold * (off <= last * 1.01 ? 0.4 : 2)));
    last = off;
  }
  return undefined;
}

// Gauss elimination, the largest pivot first. The last column is the right-hand side.
function eliminate(g: Float64Array[], n: number): number[] | undefined {
  for (let c = 0; c < n; c++) {
    let best = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(g[r][c]) > Math.abs(g[best][c])) best = r;
    if (!(Math.abs(g[best][c]) > 1e-300)) return undefined;
    [g[c], g[best]] = [g[best], g[c]];
    for (let r = c + 1; r < n; r++) {
      const k = g[r][c] / g[c][c];
      if (k) for (let x = c; x <= n; x++) g[r][x] -= k * g[c][x];
    }
  }
  const out = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let sum = g[r][n];
    for (let x = r + 1; x < n; x++) sum -= g[r][x] * out[x];
    out[r] = sum / g[r][r];
  }
  return out;
}
