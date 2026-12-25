import { useEffect, useRef, useState } from 'react';
import { LED_STEPS } from './first-led.ts';
import { LedArt } from './LedArt.tsx';

const STEP_MS = 3600;

// The simplest project there is, played step by step. It stops as soon as someone takes over, plays only
// while it is in view, and waits on the first step for a visitor who asked for less motion.
export function LedProject({ onBuild }: { onBuild: () => void }) {
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(() => typeof window !== 'undefined' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [seen, setSeen] = useState(false);
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    const watch = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0.3 });
    if (box.current) watch.observe(box.current);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    if (!playing || !seen) return;
    const next = setTimeout(() => setAt((i) => (i + 1) % LED_STEPS.length), at === LED_STEPS.length - 1 ? STEP_MS * 1.6 : STEP_MS);
    return () => clearTimeout(next);
  }, [playing, seen, at]);
  const to = (i: number) => {
    setPlaying(false);
    setAt(i);
  };
  const step = LED_STEPS[at];
  const last = at === LED_STEPS.length - 1;
  return (
    <section className="led" ref={box} aria-labelledby="led-title">
      <div className="led-head">
        <h2 id="led-title">Your first LED, step by step</h2>
        <button className="led-play" onClick={() => setPlaying(!playing)} aria-label={playing ? 'Pause' : 'Play the steps'}>
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d={playing ? 'M6 4h3v12H6zM11 4h3v12h-3z' : 'M6 3.5v13l10.5-6.5z'} />
          </svg>
        </button>
      </div>
      <LedArt step={at} />
      <div className="led-say" aria-live={playing ? 'off' : 'polite'}>
        <h3>
          <span className="led-n">
            {at + 1}
            <small> / {LED_STEPS.length}</small>
          </span>
          {step.title}
          {step.at && <span className="led-at">{step.at}</span>}
        </h3>
        <p>{step.why}</p>
      </div>
      <div className="led-go">
        <button onClick={() => to(at - 1)} disabled={at === 0}>
          Back
        </button>
        <button onClick={() => to(last ? 0 : at + 1)}>{last ? 'Again' : 'Next'}</button>
        <button className="led-build" onClick={onBuild}>
          Build it in 3D
        </button>
      </div>
    </section>
  );
}
