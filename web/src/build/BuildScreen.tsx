// The Build screen: the board in 3D and the step card beside it. Loaded when a circuit is built.

import type { Job } from '../list/job.ts';
import { Program } from '../list/Program.tsx';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_RAIL_ORDER, LETTERINGS } from '../../../core/src/board.ts';
import type { Circuit } from '../../../core/src/circuit.ts';
import type { FaultCheck } from '../../../core/src/faults.ts';
import type { Placement, WireStyle } from '../../../core/src/place.ts';
import { buildSteps, lookFor, looksFixed } from '../../../core/src/steps.ts';
import type { BuildStep } from '../../../core/src/steps.ts';
import { layOutAside } from './aside.ts';
import { BuildFeedback } from './BuildFeedback.tsx';
import { askFor, catalog } from '../data.ts';
import type { FlatFit, Laid } from '../data.ts';
import { SOURCE_URL, TO_GITHUB } from '../Footer.tsx';
import { LitLogo } from '../Logo.tsx';
import { isPhone, isUpright } from '../phone.ts';
import { SceneView } from '../SceneView.tsx';
import type { ViewMode } from '../scene/BoardScene.ts';
import { FINISH_MS } from '../scene/finish.ts';
import { has3D } from '../scene/has3d.ts';
import { SLIDE_MS } from '../scene/motion.ts';
import { BoardEditor } from './BoardEditor.tsx';
import { CircuitPane } from './CircuitPane.tsx';
import type { BoardLook } from './RailPicker.tsx';
import { ShareButton } from '../ShareButton.tsx';
import { StepCard } from './StepCard.tsx';
import { counted } from '../usage.ts';
import { keepDiagram, keepLettering, keepRails, keepSize, keepWires, keptDiagram, keptLettering, keptRails, keptSize, keptWires } from '../work.ts';
import type { BoardSize } from '../work.ts';

const VIEWS: { id: ViewMode; label: string }[] = [
  { id: 'top', label: 'Top' },
  { id: 'tilted', label: 'Tilted' },
  { id: 'free', label: '3D' },
];

// Goes through the steps on its own, faster and faster, for a student who is further along already:
// as far as the checks before the power goes on, which are theirs to do.
const [SLOWEST_MS, FASTEST_MS] = [440, 170];
function useFastForward(index: number, steps: BuildStep[], next: () => void) {
  const [running, setRunning] = useState(false);
  const pace = useRef(SLOWEST_MS);
  const checks = steps.findIndex((s) => s.checklist);
  const end = checks < 0 ? steps.length - 1 : checks;
  useEffect(() => {
    if (!running) return;
    if (index >= end) return setRunning(false);
    const timer = setTimeout(next, pace.current);
    pace.current = Math.max(FASTEST_MS, pace.current * 0.9);
    return () => clearTimeout(timer);
  }, [running, index, end, next]);
  const start = () => {
    pace.current = SLOWEST_MS;
    setRunning(true);
    next();
  };
  // Not from the list of parts, nor for the last step or two.
  return { running, start, stop: useCallback(() => setRunning(false), []), offered: index > 0 && end - index > 1 };
}

// A build opens at the first thing to place. The list of parts is one step back from there.
const FIRST = 1;

// The phone lies next to the breadboard: it should neither lose the step nor go dark.
function useRememberedStep(key: string, count: number) {
  const [index, setIndex] = useState(() => {
    try {
      const saved = Number(sessionStorage.getItem(key) ?? FIRST);
      return Number.isInteger(saved) && saved >= 0 && saved < count ? saved : 0;
    } catch {
      return FIRST;
    }
  });
  useEffect(() => {
    try {
      sessionStorage.setItem(key, String(index));
    } catch {
      // Private mode or blocked storage: the step just isn't remembered.
    }
  }, [key, index]);
  return [index, setIndex] as const;
}

function useScreenAwake() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const request = async () => {
      try {
        if (document.visibilityState === 'visible' && 'wakeLock' in navigator) lock = await navigator.wakeLock.request('screen');
      } catch {
        // Not supported or not allowed: the screen may dim as usual.
      }
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') void request();
    };
    void request();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      void lock?.release().catch(() => {});
    };
  }, []);
}

// On a phone the step's card lies over the bottom of the board's picture. Its usual height is kept
// free; this is how much more the steps with more to say cover, for the board to make room. A few
// pixels are let be, so that the board stays where it is from step to step. The card grows and
// shrinks as the board moves.
function useUnder(index: number): number {
  const [under, setUnder] = useState(0);
  // The card's height at the step before, or on its way there.
  const height = useRef(0);
  useLayoutEffect(() => {
    const [scene, card] = ['.scene-panel', '.step-card'].map((c) => document.querySelector(`.main.build ${c}`));
    if (!scene || !card) return;
    let growing: Animation | undefined;
    const measure = () => {
      if (growing?.playState === 'running') return;
      const [s, c] = [scene.getBoundingClientRect(), card.getBoundingClientRect()];
      height.current = c.height;
      const over = s.bottom - c.top - 16;
      setUnder(index > 0 && isUpright() && over > 48 ? Math.round(Math.min(over, s.height * 0.45)) : 0);
    };
    const watch = new ResizeObserver(measure);
    watch.observe(card);
    watch.observe(scene);
    const from = height.current;
    measure();
    const to = height.current;
    if (from && from !== to && isUpright() && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const at = (h: number) => ({ height: `${h}px`, overflow: 'hidden' });
      growing = card.animate([at(from), at(to)], { duration: SLIDE_MS, easing: 'cubic-bezier(0.33, 0, 0.67, 1)' });
    }
    return () => {
      watch.disconnect();
      if (growing?.playState === 'running') height.current = card.getBoundingClientRect().height;
      growing?.cancel();
    };
  }, [index]);
  return under;
}

// A layout kept with the circuit it was made for: one for another circuit is never returned.
type Made = { circuit: Circuit; half: boolean; laid: Laid };
function useKept(circuit: Circuit, half: boolean): [Laid | undefined, (made: Made) => void] {
  const [made, keep] = useState<Made>();
  return [made?.circuit === circuit && made.half === half ? made.laid : undefined, keep];
}

// The circuit laid out for one kind of wire in a worker (aside.ts), while that is wanted. It is
// stopped when it no longer is, or when the circuit changes, and then its answer never comes.
function useAside(circuit: Circuit, half: boolean, wires: WireStyle, wanted: boolean, keep: (made: Made) => void) {
  useEffect(() => {
    if (!wanted) return;
    return layOutAside(askFor(circuit, wires, half), (laid) => keep({ circuit, half, laid }));
  }, [circuit, half, wires, wanted, keep]);
}

// Laying the circuit out can take many seconds on a crowded board, and it can still fail for a
// circuit the Check screen let through (a board too small, say). Meanwhile Build says it is on
// it, and the student can go back; if it fails, Build says so instead of breaking.
export function BuildScreen({ circuit, from, about, program, onBack, onNew }: { circuit: Circuit; from: string; about?: string; program?: Job['program']; onBack: () => void; onNew: () => void }) {
  // The wires the student has, jumper wires unless they have said so: the board is laid out
  // again when they change them.
  const [wires, setWires] = useState<WireStyle>(keptWires);
  const chooseWires = (w: WireStyle) => {
    setWires(w);
    keepWires(w);
  };
  // The breadboard they have: the long one unless they have said so. Where the circuit doesn't go on the
  // short one, it is shown on the long one.
  const [size, setSize] = useState<BoardSize>(keptSize);
  const [tooSmall, setTooSmall] = useState(false);
  useEffect(() => setTooSmall(false), [circuit]);
  const half = size === 'half' && !tooSmall;
  const chooseSize = (s: BoardSize) => {
    setSize(s);
    setTooSmall(false);
    keepSize(s);
  };
  const [flat, keepFlat] = useKept(circuit, half);
  const [jumper, keepJumper] = useKept(circuit, half);
  const fit: FlatFit = flat ?? { kind: 'checking' };
  // Flat wires for a student who has them, once they are known to fit; jumper wires otherwise.
  const shown: WireStyle | undefined = wires === 'jumper' || fit.kind === 'no' ? 'jumper' : fit.kind === 'fits' ? 'flat' : undefined;
  // Laid out for jumper wires when that board is shown, and also once flat wires fit, so that a
  // student who goes back to jumper wires gets their board at once. It asks first, for the worker
  // that may be ready already.
  useAside(circuit, half, 'jumper', !jumper && (shown === 'jumper' || fit.kind === 'fits'), keepJumper);
  // Whether flat wires fit: for a student who has them at once, otherwise once their board is up,
  // so that the choice is ready, or shut, before they make it.
  useAside(circuit, half, 'flat', !flat && (wires === 'flat' || jumper?.kind === 'fits'), keepFlat);
  const laid = shown === 'flat' ? fit : shown === 'jumper' ? jumper : undefined;
  const noRoom = half && laid?.kind === 'no';
  useEffect(() => {
    if (noRoom) setTooSmall(true);
  }, [noRoom]);
  // Changed while a build is open, it stays open over the wait.
  const [editing, setEditing] = useState(false);
  if (!laid || laid.kind === 'checking' || noRoom) return <Waiting from={from} onBack={onBack} />;
  if (laid.kind === 'no') return <NoBoard laid={laid} from={from} onBack={onBack} />;
  return <BuildBoard circuit={circuit} about={about} program={program} placement={laid.prepared.placement} count={laid.prepared.steps.length} wires={shown ?? 'jumper'} onWires={chooseWires} flat={fit} size={size} tooSmall={tooSmall} onSize={chooseSize} editing={editing} onEditing={setEditing} onNew={onNew} />;
}

// Why there is no board, told by whose it is (prepare.ts). A circuit that does not go on the
// board gets the layout's own message, which says what to change. A fault of ours says so, and
// that the circuit is not to blame; its technical detail stays folded away, and in the console.
function NoBoard({ laid, from, onBack }: { laid: Extract<Laid, { kind: 'no' }>; from: string; onBack: () => void }) {
  const ours = laid.whose === 'ours';
  useEffect(() => {
    if (ours) console.error(`CircuitHobbyHub could not show a board: ${laid.reason}`);
  }, [ours, laid.reason]);
  const title = ours ? 'Something went wrong on our side' : laid.code === 'NO_ROOM' || laid.code === 'NO_FLAT' ? "This circuit doesn't fit on the breadboard" : "This circuit can't be laid out";
  // On a phone the board's row is at most 55vh high: the panel grows with its text instead, so
  // that a long message or the opened details never spill out of it.
  return (
    <main className="main" style={{ gridTemplateRows: 'minmax(300px, auto)' }}>
      <section className="panel step-panel build-error" role="alert">
        <h1 className="title">{title}</h1>
        {ours ? (
          <>
            <div className="detail">This is a mistake in CircuitHobbyHub, not in your circuit. We made a board for it, but the board failed our own check, so we don't show it.</div>
            {/* snap-note: its link in the text's own colour, as on the Snap screen. */}
            <div className="detail snap-note">
              Go back and try again: the same circuit with a small change may work. If it keeps happening,{' '}
              <a href={`${SOURCE_URL}/issues`} {...TO_GITHUB}>
                report the problem
              </a>
              .
            </div>
            <details className="read-notes">
              <summary>Details</summary>
              <p>{laid.reason}</p>
            </details>
          </>
        ) : (
          <div className="detail">{laid.reason}</div>
        )}
        <div>
          <button className="btn next" onClick={onBack}>
            Back to {from}
          </button>
        </div>
      </section>
    </main>
  );
}

// While the board is laid out. Nothing for the first moment, so that a board that comes quickly
// comes without it.
const WAIT_MS = 400;
function Waiting({ from, onBack }: { from: string; onBack: () => void }) {
  const [long, setLong] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setLong(true), WAIT_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <main className="main" aria-busy="true">
      {long && (
        <section className="panel step-panel build-wait" role="status">
          <LitLogo size={64} />
          <h1 className="title">Laying out your board</h1>
          <div className="detail">A big circuit can take a minute.</div>
          <div>
            <button className="btn" onClick={onBack}>
              Back to {from}
            </button>
          </div>
        </section>
      )}
    </main>
  );
}

function BuildBoard({ circuit, about, program, placement, count, wires, onWires, flat, size, tooSmall, onSize, editing, onEditing, onNew }: { circuit: Circuit; about?: string; program?: Job['program']; placement: Placement; count: number; wires: WireStyle; onWires: (w: WireStyle) => void; flat: FlatFit; size: BoardSize; tooSmall: boolean; onSize: (s: BoardSize) => void; editing: boolean; onEditing: (on: boolean) => void; onNew: () => void }) {
  const [index, setIndex] = useRememberedStep(`circuithobby:step:${circuit.title}`, count);
  // Seen from above, a phone shows every hole and its row and column; the tilt hides some of them.
  const [chosen, setView] = useState<ViewMode>(() => (isPhone() ? 'top' : 'tilted'));
  const [endView, setEndView] = useState<ViewMode>();
  // What the student's board looks like: the colours of its rails, and the letters by its rows. The most
  // common ones, or those of their last build, so that they can start at once.
  const [ownRails, setRails] = useState(() => keptRails() ?? DEFAULT_RAIL_ORDER);
  const [ownLettering, setLettering] = useState(() => keptLettering() ?? LETTERINGS[0]);
  // Unless something on it fits one way round only.
  const fixed = looksFixed(placement);
  const { rails, lettering } = useMemo(() => lookFor(placement, { rails: ownRails, lettering: ownLettering }), [placement, ownRails, ownLettering]);
  // A guess until they have looked at it.
  const [told, setTold] = useState(() => !!keptRails());
  // How long a flat wire is depends on the order of the rails on the student's board, and every
  // hole is named as their board prints it.
  const steps = useMemo(() => buildSteps(circuit, catalog, placement, rails, lettering), [circuit, placement, rails, lettering]);
  const shot = useRef<(() => string) | null>(null);
  // The line of the list on the last step that the board shows the part of.
  const [pointed, setPointed] = useState<FaultCheck>();
  const unpoint = useCallback(() => setPointed(undefined), []);
  useScreenAwake();

  const last = steps.length - 1;
  const shown = Math.min(index, last);
  // The finished board is not seen from above, unless they ask for it.
  const view = steps[shown].finish ? (endView ?? (chosen === 'top' ? 'tilted' : chosen)) : chosen;
  const under = useUnder(shown);
  const back = useCallback(() => setIndex((i) => Math.max(0, i - 1)), [setIndex]);
  const next = useCallback(() => setIndex((i) => Math.min(last, i + 1)), [setIndex, last]);
  const fast = useFastForward(shown, steps, next);
  // While that runs, any of the buttons only stops it.
  const { running, stop } = fast;
  const [onBack, onNext] = useMemo(() => (running ? [stop, stop] : [back, next]), [running, stop, back, next]);
  // Beside the board on a computer; on a phone, which has less room, once it is asked for.
  const [diagram, setDiagram] = useState(() => keptDiagram() ?? !isPhone());
  const showDiagram = (on: boolean) => {
    setDiagram(on);
    keepDiagram(on);
  };
  const closeEditor = () => {
    onEditing(false);
    // Looked at and left as it is, it is their board.
    if (!fixed) chooseBoard({ rails, lettering });
  };
  const chooseBoard = (look: BoardLook) => {
    setTold(true);
    setRails(look.rails);
    setLettering(look.lettering);
    keepRails(look.rails);
    keepLettering(look.lettering);
  };
  // A phone gives one short tap as the tick lands: once, not again after a look back.
  const arrival = useRef({ from: shown, felt: false, counted: false });
  useEffect(() => {
    const a = arrival.current;
    const arrived = !!steps[shown].finish && a.from < shown;
    a.from = shown;
    // A build that got to its last step, once each time it is opened.
    if (arrived && !a.counted) {
      a.counted = true;
      counted('built');
    }
    if (!arrived || a.felt) return;
    const timer = setTimeout(() => {
      a.felt = true;
      navigator.vibrate?.(20);
    }, FINISH_MS);
    return () => clearTimeout(timer);
  }, [shown, steps]);
  // A finished build starts at its first step the next time it is opened.
  const startOver = () => {
    setIndex(0);
    setTimeout(onNew);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || document.querySelector('dialog[open]')) return;
      if (e.key === 'ArrowRight') onNext();
      if (e.key === 'ArrowLeft') onBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBack, onNext]);

  return (
    <main className="main build" data-diagram={diagram ? '' : undefined}>
      <section className="panel scene-panel" aria-label="Breadboard">
        <SceneView placement={placement} steps={steps} index={shown} view={view} pointed={steps[shown].finish && pointed} onPicked={unpoint} rails={rails} lettering={lettering} under={under} passing={running} shot={shot} />
        <ShareButton circuit={circuit} />
        <div className="stage-tools">
          <button onClick={() => onEditing(true)}>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <rect x="1.5" y="3.5" width="13" height="9" rx="1.5" />
              <path d="M4 6.2h.01M7 6.2h.01M10 6.2h.01M12.5 6.2h.01M4 9.8h.01M7 9.8h.01M10 9.8h.01M12.5 9.8h.01" />
            </svg>
            <span>
              Edit<span className="tool-more"> board</span>
            </span>
          </button>
          <button aria-pressed={diagram} onClick={() => showDiagram(!diagram)}>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M1 8h2.5l1-2.6 2 5.2 2-5.2 1 2.6H15M4 2.5h8M4 13.5h8" />
            </svg>
            Circuit
          </button>
        </div>
        {has3D && (
          <div className="views" role="group" aria-label="View">
            {VIEWS.map((v) => (
              <button key={v.id} aria-pressed={view === v.id} onClick={() => (steps[shown].finish ? setEndView : setView)(v.id)}>
                {v.label}
              </button>
            ))}
          </div>
        )}
        {has3D && (running || fast.offered) && (
          <button className="fast" aria-label={running ? 'Stop' : 'Fast forward'} title={running ? 'Stop' : 'Fast forward'} onClick={running ? stop : fast.start}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path d={running ? 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z' : 'M3.5 5.5 11.5 12l-8 6.5zM12.5 5.5l8 6.5-8 6.5z'} fill="currentColor" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
            </svg>
          </button>
        )}
      </section>
      {diagram && <CircuitPane circuit={circuit} placement={placement} steps={steps} index={steps[shown].finish && pointed?.step !== undefined ? pointed.step : shown} onClose={() => showDiagram(false)} />}
      <StepCard
        steps={steps}
        index={shown}
        onBack={onBack}
        onNext={onNext}
        passing={running}
        onEditBoard={told ? undefined : () => onEditing(true)}
        pointed={pointed}
        onPoint={has3D ? setPointed : undefined}
        onPicture={has3D ? () => savePicture(shot.current, circuit.title) : undefined}
        expect={about && (program ? `Put the program below on it and start it. ${about}` : about)}
        feedback={
          <>
            {program && <Program program={program} />}
            <BuildFeedback circuit={circuit} program={program} lettering={lettering} />
          </>
        }
        onNew={startOver}
      />
      {editing && <BoardEditor size={size} tooSmall={tooSmall} onSize={onSize} look={{ rails, lettering }} fixed={fixed} onLook={chooseBoard} wires={wires} onWires={onWires} flat={flat} onClose={closeEditor} />}
    </main>
  );
}

function savePicture(take: (() => string) | null, title: string): void {
  if (!take) return;
  const link = document.createElement('a');
  link.href = take();
  link.download = `${title.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'breadboard'}.png`;
  link.click();
}
