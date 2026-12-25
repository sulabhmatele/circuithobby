// The mark: a C and an h drawn as the traces of a circuit board, with a lit LED. Its shapes are in
// mark.ts, which also draws it into pictures.
import { useId } from 'react';
import { MARK } from './mark.ts';

const letters = (
  <g fill="none" strokeWidth={MARK.width} strokeLinecap="round" strokeLinejoin="round">
    <path d={MARK.c} stroke="var(--text)" />
    <path d={MARK.h} stroke="var(--accent)" />
  </g>
);
const { x, y, r } = MARK.led;

export function Logo({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      {letters}
      <circle cx={x} cy={y} r={r} fill="var(--led-lit)" />
    </svg>
  );
}

// The mark with its LED blinking, for while something is being made. The blink is in styles.css
// (.logo-lit), in the colours of the theme; it holds still for a visitor who asked for less motion.
export function LitLogo({ size = 48 }: { size?: number }) {
  const id = useId().replace(/[^\w-]/g, '');
  return (
    <svg className="logo-lit" width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <radialGradient id={`${id}-aura`}>
          <stop offset="0%" style={{ stopColor: 'var(--led-glow)', stopOpacity: 0.96 }} />
          <stop offset="52%" style={{ stopColor: 'var(--led-glow)', stopOpacity: 0.38 }} />
          <stop offset="100%" style={{ stopColor: 'var(--led-glow)', stopOpacity: 0 }} />
        </radialGradient>
      </defs>
      <circle className="led-aura" cx={x} cy={y} r={26} fill={`url(#${id}-aura)`} />
      {letters}
      <circle cx={x} cy={y} r={r} fill="var(--led-off)" />
      <circle className="led-on" cx={x} cy={y} r={r} fill="var(--led-lit)" />
    </svg>
  );
}
