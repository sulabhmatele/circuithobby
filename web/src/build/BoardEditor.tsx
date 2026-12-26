// The breadboard someone builds on: how long it is, its colours and letters, and their wires. A build
// starts with the most common board, or the one of the last build; this is where it is changed.

import { useEffect, useRef } from 'react';
import type { WireStyle } from '../../../core/src/place.ts';
import type { BoardSize } from '../work.ts';
import { RailPicker } from './RailPicker.tsx';
import type { BoardLook } from './RailPicker.tsx';
import { WirePicker } from './WirePicker.tsx';
import type { FlatChoice } from './WirePicker.tsx';

const SIZES: { id: BoardSize; label: string; sub: string; columns: number }[] = [
  { id: 'full', label: 'Long', sub: '830 holes, 63 columns', columns: 63 },
  { id: 'half', label: 'Short', sub: '400 holes, 30 columns', columns: 30 },
];

interface Props {
  size: BoardSize;
  // The short board was asked for, but the circuit needs the long one.
  tooSmall: boolean;
  onSize: (size: BoardSize) => void;
  look: BoardLook;
  // It has to lie one way round for what goes into it.
  fixed: boolean;
  onLook: (look: BoardLook) => void;
  wires: WireStyle;
  onWires: (wires: WireStyle) => void;
  flat: FlatChoice;
  onClose: () => void;
}

export function BoardEditor({ size, tooSmall, onSize, look, fixed, onLook, wires, onWires, flat, onClose }: Props) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => box.current?.showModal(), []);
  return (
    <dialog className="board-editor" ref={box} aria-labelledby="board-editor-title" onClose={onClose} onClick={(e) => e.target === e.currentTarget && box.current?.close()}>
      <div className="board-editor-in">
        <header>
          <h2 id="board-editor-title">Your breadboard</h2>
          <button className="btn next" onClick={() => box.current?.close()}>
            Done
          </button>
        </header>
        <fieldset className="rails-pick">
          <legend>How long is it?</legend>
          <div className="edge-choice">
            {SIZES.map((s) => (
              <button key={s.id} type="button" aria-pressed={size === s.id} onClick={() => onSize(s.id)}>
                <span className="wire-choice">
                  <svg width={s.columns * 1.7} height="26" aria-hidden="true">
                    <rect x="0.75" y="0.75" width={s.columns * 1.7 - 1.5} height="24.5" rx="3" fill="#f6f5f0" stroke="#b9b6ac" strokeWidth="1.5" />
                    <path d={`M4 5h${s.columns * 1.7 - 8}M4 21h${s.columns * 1.7 - 8}`} stroke="#d93b3b" strokeWidth="1.2" />
                    <path d={`M4 13h${s.columns * 1.7 - 8}`} stroke="#c9c6bb" strokeWidth="2.5" />
                  </svg>
                  {s.label}
                  <small>{s.sub}</small>
                </span>
              </button>
            ))}
          </div>
          {tooSmall && (
            <p className="wires-note" role="status">
              This circuit needs the long one, so that is what you see.
            </p>
          )}
        </fieldset>
        {fixed ? <p className="wires-note">The breakout board fits one way round, so the picture shows your breadboard like that: column 1 and the cable at the left, 5 V at the far side.</p> : <RailPicker chosen={look} onChoose={onLook} nudge={0} />}
        <WirePicker chosen={wires} onChoose={onWires} flat={flat} />
      </div>
    </dialog>
  );
}
