import { useEffect, useRef, useState } from 'react';
import { pictureOf, SCENES, typedBy } from './demo.ts';
import type { Scene } from './demo.ts';
import './demo.css';

const TICK = 50;
const calm = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// A slow example of one project from words to a lit LED. It plays once when it comes into view, and can be
// paused and stepped through. With reduced motion nothing plays by itself and each scene is shown whole.
export function Demo() {
  const [still] = useState(calm);
  const [{ scene, t }, setAt] = useState({ scene: 0, t: 0 });
  const [playing, setPlaying] = useState(!still);
  const [inView, setInView] = useState(false);
  const box = useRef<HTMLElement>(null);
  const last = SCENES.length - 1;
  const over = scene === last && t >= SCENES[last].lasts;

  useEffect(() => {
    const watch = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.4 });
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  const running = playing && inView && !over;
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(
      () => setAt((at) => (at.t + TICK < SCENES[at.scene].lasts ? { ...at, t: at.t + TICK } : at.scene < last ? { scene: at.scene + 1, t: 0 } : { ...at, t: SCENES[last].lasts })),
      TICK,
    );
    return () => clearInterval(timer);
  }, [running, last]);
  // The next picture is there before its scene.
  useEffect(() => {
    if (!inView) return;
    for (const s of SCENES.slice(scene, scene + 3)) if (s.kind === 'build') new Image().src = pictureOf(s.step);
  }, [scene, inView]);

  const go = (to: number) => setAt({ scene: Math.max(0, Math.min(last, to)), t: 0 });
  const toggle = () => {
    if (over) go(0);
    setPlaying(over || !playing);
  };
  const now = SCENES[scene];
  const goesOn = playing && !over;
  return (
    <section ref={box} className="demo" aria-labelledby="demo-title">
      <header>
        <h2 id="demo-title">Watch AI help with a first LED</h2>
        <span className="demo-tag">Example</span>
      </header>
      <div className="demo-stage" data-kind={now.kind} key={scene} aria-live={goesOn ? 'off' : 'polite'}>
        <Shown scene={now} t={still ? now.lasts : t} />
      </div>
      <div className="demo-bar" aria-hidden="true">
        {SCENES.map((s, i) => (
          <i key={i}>
            <b style={{ width: `${i < scene ? 100 : i > scene ? 0 : still ? 100 : (t / s.lasts) * 100}%` }} />
          </i>
        ))}
      </div>
      <div className="demo-foot">
        <p>
          <span>
            {scene + 1} of {SCENES.length}
          </span>
          {now.name}
        </p>
        <div className="demo-keys">
          <button aria-label="Back" disabled={scene === 0} onClick={() => go(scene - 1)}>
            <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12.5 4.5L7 10l5.5 5.5" /></svg>
          </button>
          {!still && (
            <button aria-label={over ? 'Play again' : playing ? 'Pause' : 'Play'} onClick={toggle}>
              <svg viewBox="0 0 20 20" aria-hidden="true">{goesOn ? <path d="M7 4.5v11M13 4.5v11" /> : over ? <path d="M15.5 10A5.5 5.5 0 1 1 13.6 5.8M14 2.5v3.6h-3.6" /> : <path d="M6.5 4l9 6-9 6z" />}</svg>
            </button>
          )}
          <button aria-label="Next" disabled={scene === last} onClick={() => go(scene + 1)}>
            <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7.5 4.5L13 10l-5.5 5.5" /></svg>
          </button>
        </div>
      </div>
      <p className="demo-written">We wrote this example. Your AI will answer in its own words.</p>
    </section>
  );
}

// Typed letter by letter to the eye, and whole to a screen reader.
function Typed({ text, t }: { text: string; t: number }) {
  const shown = typedBy(text, t);
  return (
    <>
      <span className="demo-whole">{text}</span>
      <span aria-hidden="true" data-typing={shown.length < text.length || undefined}>
        {shown}
      </span>
    </>
  );
}

function Shown({ scene, t }: { scene: Scene; t: number }) {
  if (scene.kind === 'say') {
    return (
      <>
        <p className="demo-label">What do you want to make?</p>
        <p className="demo-you">{scene.have ? scene.want : <Typed text={scene.want} t={t - 600} />}</p>
        {scene.have && (
          <>
            <p className="demo-label">What do you have?</p>
            <ul className="demo-have">
              {scene.have.map((name, i) => (
                <li key={name} data-in={t > 900 + i * 1300 || undefined}>
                  {name}
                </li>
              ))}
            </ul>
          </>
        )}
      </>
    );
  }
  if (scene.kind === 'plan') {
    const each = (scene.lasts - 1500) / scene.steps.length;
    return (
      <ol className="demo-plan">
        {scene.steps.map((name, i) => (
          <li key={name} data-state={t >= (i + 1) * each ? 'done' : t >= i * each ? 'now' : 'later'}>
            <Mark done={t >= (i + 1) * each} />
            {name}
          </li>
        ))}
      </ol>
    );
  }
  if (scene.kind === 'list') {
    return (
      <>
        <p className="demo-label">Your shopping list</p>
        <ul className="demo-list">
          {scene.items.map((item, i) => (
            <li key={item.name} data-in={t > 400 + i * 700 || undefined}>
              <Mark done={item.have} />
              <span>{item.name}</span>
              <em>{item.have ? 'You have it' : 'To get'}</em>
            </li>
          ))}
        </ul>
      </>
    );
  }
  if (scene.kind === 'help') {
    const asked = 600 + scene.ask.length * 65;
    return (
      <>
        <p className="demo-you">
          <Typed text={scene.ask} t={t - 600} />
        </p>
        {t > asked + 700 && (
          <p className="demo-ai">
            <strong>AI</strong>
            {t < asked + 2200 ? 'Looking at your circuit' : <Typed text={scene.answer} t={(t - asked - 2200) * 1.7} />}
          </p>
        )}
      </>
    );
  }
  return (
    <>
      <img src={pictureOf(scene.step)} alt="" width={960} height={640} />
      <div className="demo-step">
        <strong>{scene.title}</strong>
        <span>{scene.text}</span>
      </div>
    </>
  );
}

const Mark = ({ done }: { done: boolean }) => (
  <svg className="demo-mark" data-done={done || undefined} viewBox="0 0 20 20" aria-hidden="true">
    <circle cx="10" cy="10" r="8" />
    {done && <path d="M6.4 10.3l2.4 2.4 4.8-5" />}
  </svg>
);
