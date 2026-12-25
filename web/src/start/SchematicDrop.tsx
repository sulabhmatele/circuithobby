import { useEffect, useRef } from 'react';
import { OPEN_ACCEPT, useFileDrop } from '../read/drop.ts';

// Phones get a camera button; on a computer it would only open the same file picker.
const touch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;

interface Props {
  onFiles: (files: File[]) => void;
  onDraw: () => void;
  // Why the last file, picture or link did not open.
  error: string;
}

// Where a schematic someone already has goes: dropped, picked or photographed.
export function SchematicDrop({ onFiles, onDraw, error }: Props) {
  const camera = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const drop = useFileDrop(onFiles);
  // A picture pasted from further down the page: this comes back into view, with what it says.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error) box.current?.scrollIntoView({ block: 'nearest' });
  }, [error]);
  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])];
    e.target.value = '';
    if (files.length) onFiles(files);
  };
  return (
    <div ref={box} className={`drop${drop.over ? ' over' : ''}`} {...drop.handlers}>
      <svg className="drop-art" viewBox="0 0 220 110" aria-hidden="true">
        {/* A folded sheet with a circuit on it, and the board it becomes. */}
        <path d="M10 14H74L92 32V98H10Z" className="drop-paper" />
        <path d="M74 14V32H92" className="drop-line" />
        <path d="M24 84V52H36L39 46L45 58L51 46L57 58L60 52H78V62M70 62H86L78 76ZM70 77H86M78 77V88H24" className="drop-line" />
        <path d="M106 56H124M117 49L124 56L117 63" className="drop-arrow" />
        <rect x={136} y={22} width={76} height={68} rx={8} className="drop-board" />
        {[34, 46, 66, 78].map((y) => (
          <path key={y} d={`M146 ${y}H204`} className="drop-holes" />
        ))}
        <path d="M152 46C152 26 176 26 176 46" className="drop-wire" />
        <circle cx={188} cy={58} r={9} className="drop-led" />
      </svg>
      <div className="drop-text">
        {/* Always there, as a screen reader says what appears in it. */}
        <div className="sheet-error" role="alert">
          {error && <p>{error}</p>}
        </div>
        <div className="sheet-actions">
          <button className="sheet-go" onClick={() => (touch ? camera : picker).current?.click()}>
            {touch ? 'Take a photo of it' : 'Open your schematic'}
          </button>
          <span className="sheet-hint">
            {touch ? (
              <>
                or <button onClick={() => picker.current?.click()}>choose a picture</button>
              </>
            ) : (
              'or drop it here'
            )}
            , or <button onClick={onDraw}>draw it</button>
          </span>
        </div>
        <p className="drop-files">A photo or screenshot (read by AI), or an LTspice, KiCad or SPICE netlist file (no AI).</p>
      </div>
      {drop.over && <div className="sheet-drop">Let go to open it</div>}
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={pick} />
      <input ref={picker} type="file" accept={OPEN_ACCEPT} multiple hidden onChange={pick} />
    </div>
  );
}
