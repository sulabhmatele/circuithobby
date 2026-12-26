// The circuit diagram beside the board has little room. A big board such as a Raspberry Pi is drawn there
// with only the legs that are used, and the parts are placed around it.

import type { Catalog } from '../../../core/src/catalog.ts';
import type { Circuit } from '../../../core/src/circuit.ts';
import { layOut } from '../check/arrange.ts';

const MANY = 16;

export const hasBigBoard = (circuit: Circuit, catalog: Catalog): boolean => circuit.parts.some((p) => p.part && (catalog.entry(p.part)?.pins.length ?? 0) > MANY);

export function compact(circuit: Circuit, catalog: Catalog): { circuit: Circuit; catalog: Catalog } {
  if (!hasBigBoard(circuit, catalog)) return { circuit, catalog };
  // The same part twice has the legs that either of them uses.
  const used = new Map<string, Set<string>>();
  for (const part of circuit.parts) {
    if (!part.part) continue;
    const names = used.get(part.part) ?? new Set<string>();
    for (const pin of circuit.nets.flatMap((n) => n.pins)) if (pin.startsWith(`${part.ref}.`)) names.add(pin.slice(part.ref.length + 1));
    used.set(part.part, names);
  }
  const fewer: Catalog = {
    ...catalog,
    entry: (id) => {
      const entry = catalog.entry(id);
      const names = used.get(id);
      return entry && names?.size && entry.pins.length > MANY ? { ...entry, pins: entry.pins.filter((p) => names.has(p.name)) } : entry;
    },
  };
  return { circuit: layOut(circuit, fewer), catalog: fewer };
}
