// The circuit diagram beside the board. As each part or wire goes in, it lights up here too, with
// everything it is joined to, and one line says what that is. What is still to come is faint.

import { useMemo } from 'react';
import type { Circuit } from '../../../core/src/circuit.ts';
import type { Placement } from '../../../core/src/place.ts';
import type { BuildStep } from '../../../core/src/steps.ts';
import { MiniSchematic } from '../check/MiniSchematic.tsx';
import type { Lit } from '../check/MiniSchematic.tsx';
import { catalog } from '../data.ts';
import { compact } from './diagram.ts';
import { joinsOf } from './joins.ts';

interface Props {
  circuit: Circuit;
  placement: Placement;
  steps: BuildStep[];
  // The step on screen, or on the finished board the one that is looked at again.
  index: number;
  onClose: () => void;
}

export function CircuitPane({ circuit, placement, steps, index, onClose }: Props) {
  const step = steps[index];
  const drawn = useMemo(() => compact(circuit, catalog), [circuit]);
  const { ref, nets, says } = useMemo(() => joinsOf(circuit, placement, step), [circuit, placement, step]);
  const lit = useMemo((): Lit => {
    // Before the first part and on the finished board, the whole circuit is drawn as it is.
    const building = index > 0 && !steps[index].checklist && !steps[index].finish && !steps[index].power;
    const later = building ? steps.slice(index + 1).flatMap((s) => (s.item && s.item.type !== 'jumper' ? [s.item.id] : [])) : [];
    return { ref, nets, later: new Set(later) };
  }, [ref, nets, steps, index]);
  return (
    <section className="panel circuit-pane" aria-label="Circuit diagram">
      <header>
        <h2>Circuit diagram</h2>
        <button aria-label="Hide the circuit diagram" onClick={onClose}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d="M4 4l8 8M12 4l-8 8" />
          </svg>
        </button>
      </header>
      <div className="circuit-sheet">
        <MiniSchematic circuit={drawn.circuit} parts={drawn.catalog} lit={lit} least={{ w: 260, h: 150 }} />
      </div>
      <p className="circuit-says">{says ?? 'What each step connects lights up here.'}</p>
    </section>
  );
}
