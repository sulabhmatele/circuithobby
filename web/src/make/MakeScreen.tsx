import { useEffect, useRef, useState } from 'react';
import type { Circuit } from '../../../core/src/circuit.ts';
import type { Plan, PlanError, PlanStep } from '../../../server/protocol.ts';
import { KeySetup } from '../keys/KeySetup.tsx';
import { askSite, useAi } from '../keys/ready.ts';
import { copyText } from '../read/clipboard.ts';
import { ImageError, prepareImage } from '../read/image.ts';
import type { PreparedImage } from '../read/image.ts';
import { asBase64 } from '../read/reader.ts';
import { keepMaking, keptMaking } from '../work.ts';
import { NoPlan, plan } from './planner.ts';

const MOST_PHOTOS = 4;
const LONGEST = { want: 2000, have: 3000 };

const STEPS: Record<PlanStep, string> = {
  thinking: 'Thinking it through',
  parts: 'Looking up the parts',
  checking: 'Checking the wiring',
  mending: 'Fixing what the check found',
};

const FAILED: Record<PlanError, string> = {
  off: "This site has no AI key right now. Add your own below.",
  limit: "Today's free plans are used up. Add your own API key below, or come back tomorrow.",
  'bad-request': "That couldn't be sent. Try fewer words or fewer photos.",
  busy: 'The AI is busy, or a free limit there is used up for now. Try again in a few minutes.',
  key: "Your AI provider didn't accept the key. Remove it below and add it again.",
  credit: 'Your account at the AI provider has too little credit for this. Add some there, or choose another model below.',
  refused: "The AI won't help with this one. Try describing it another way.",
  stuck: "No circuit passed the checks this time. Try a simpler version, or say more about your parts.",
  'signed-out': "Claude Code isn't signed in any more. Run claude auth login in a terminal, then try again.",
  'plan-limit': 'Your Claude plan has reached its limit for now. Try again later, or use an API key.',
  model: "The AI model you chose can't do this: it has to see pictures and use tools. Choose another one below.",
  unreachable: "Your AI provider couldn't be reached. Check your connection. Some providers don't take requests from a web page.",
  failed: 'Something went wrong. Check your connection and try again.',
};

const IDEAS = ['Light an LED when it gets dark', 'Water my plant when the soil is dry', 'Take a photo when I press a button'];

interface Props {
  // Opens the circuit on the Check screen.
  onCircuit: (circuit: Circuit) => void;
}

// Someone says what they want to make and what they have, and gets a circuit for it that passed the
// checks, with what is missing and what stands in for it. From there it is checked and built like
// any other.
export function MakeScreen({ onCircuit }: Props) {
  const [kept] = useState(keptMaking);
  const [want, setWant] = useState(kept?.want ?? '');
  const [have, setHave] = useState(kept?.have ?? '');
  const [made, setMade] = useState<Plan | null>(kept?.plan ?? null);
  const [photos, setPhotos] = useState<PreparedImage[]>([]);
  const [step, setStep] = useState<PlanStep | null>(null);
  const [error, setError] = useState('');
  const ai = useAi();
  const picker = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => keepMaking(want || have || made ? { want, have, plan: made } : null), [want, have, made]);
  useEffect(() => () => abort.current?.abort(), []);
  const shown = useRef(photos);
  shown.current = photos;
  useEffect(() => () => shown.current.forEach((p) => URL.revokeObjectURL(p.url)), []);

  const addPhotos = async (files: File[]) => {
    setError('');
    for (const file of files.slice(0, MOST_PHOTOS - photos.length)) {
      try {
        const photo = await prepareImage(file);
        setPhotos((old) => [...old, photo]);
      } catch (e) {
        setError(e instanceof ImageError ? e.message : "That image couldn't be opened. Try a JPG or PNG.");
      }
    }
  };
  const dropPhoto = (photo: PreparedImage) => {
    URL.revokeObjectURL(photo.url);
    setPhotos((old) => old.filter((p) => p !== photo));
  };

  const start = async () => {
    const ctrl = new AbortController();
    abort.current = ctrl;
    setError('');
    setStep('thinking');
    try {
      const images = await Promise.all(photos.map((p) => asBase64(p.blob)));
      const next = await plan({ want: want.trim(), have: have.trim(), images }, ctrl.signal, (s) => !ctrl.signal.aborted && setStep(s));
      if (ctrl.signal.aborted) return;
      setMade(next);
      window.scrollTo(0, 0);
    } catch (e) {
      if (ctrl.signal.aborted) return;
      const why = e instanceof NoPlan ? e.why : 'failed';
      setError(FAILED[why]);
      if (why === 'signed-out') await askSite();
    }
    setStep(null);
  };
  const cancel = () => {
    abort.current?.abort();
    setStep(null);
  };

  if (made) return <PlanView plan={made} onCircuit={onCircuit} onBack={() => setMade(null)} />;

  const canStart = want.trim().length >= 3 && ai.ready === 'ready';
  return (
    <main className="make">
      <section className="panel make-panel">
        <div>
          <h1 className="title">What do you want to make?</h1>
          <p className="detail">Say it in your own words. You get a circuit as close to it as your parts allow, and a list of what is missing.</p>
        </div>
        {step ? (
          <div className="snap-reading">
            <p className="reading-now" role="status">
              {STEPS[step]}
            </p>
            <p className="detail">This can take a few minutes. Keep this page open.</p>
            <button className="btn" onClick={cancel}>
              Cancel
            </button>
          </div>
        ) : (
          <>
            <label className="make-field">
              <span>Your project</span>
              <textarea className="make-input" rows={3} maxLength={LONGEST.want} value={want} placeholder="A light that turns on when it gets dark" onChange={(e) => setWant(e.target.value)} />
            </label>
            {!want && (
              <div className="make-ideas" role="group" aria-label="Ideas">
                {IDEAS.map((idea) => (
                  <button key={idea} className="btn small" onClick={() => setWant(idea)}>
                    {idea}
                  </button>
                ))}
              </div>
            )}
            <label className="make-field">
              <span>The parts you have</span>
              <textarea
                className="make-input"
                rows={4}
                maxLength={LONGEST.have}
                value={have}
                placeholder="Raspberry Pi 3B, Camera Module 3, a few LEDs, 330 and 10k resistors, a push button"
                onChange={(e) => setHave(e.target.value)}
              />
            </label>
            <div className="make-photos">
              {photos.map((p, i) => (
                <div key={p.url} className="make-photo">
                  <img src={p.url} alt={`Your parts, photo ${i + 1}`} />
                  <button aria-label={`Remove photo ${i + 1}`} onClick={() => dropPhoto(p)}>
                    ×
                  </button>
                </div>
              ))}
              {photos.length < MOST_PHOTOS && (
                <button className="btn" onClick={() => picker.current?.click()}>
                  {photos.length ? 'Add another photo' : 'Add photos of your parts'}
                </button>
              )}
              <input
                ref={picker}
                type="file"
                accept="image/*"
                multiple
                hidden
                onChange={(e) => {
                  const files = [...(e.target.files ?? [])];
                  e.target.value = '';
                  void addPhotos(files);
                }}
              />
            </div>
            {error && (
              <div className="field-error" role="alert">
                {error}
              </div>
            )}
            <button className="btn next make-go" disabled={!canStart} onClick={start}>
              Plan my circuit
            </button>
            {ai.to && <p className="detail">Your words and photos go to {ai.to}. We don't keep them.</p>}
            {ai.ready === 'none' && (
              <div className="make-ai">
                <KeySetup />
              </div>
            )}
            {ai.ready === 'ready' && (
              <details className="make-ai keys-more">
                <summary>AI settings</summary>
                <KeySetup />
              </details>
            )}
          </>
        )}
      </section>
    </main>
  );
}

const List = ({ title, items }: { title: string; items: string[] }) =>
  items.length > 0 && (
    <section>
      <h2>{title}</h2>
      <ul>
        {items.map((x, i) => (
          <li key={i}>{x}</li>
        ))}
      </ul>
    </section>
  );

function PlanView({ plan: p, onCircuit, onBack }: { plan: Plan; onCircuit: (circuit: Circuit) => void; onBack: () => void }) {
  const [copied, setCopied] = useState('');
  const copy = async () => setCopied((await copyText(p.program!.code)) ? 'Copied' : "Couldn't copy");
  return (
    <main className="make">
      <article className="panel make-panel make-plan">
        <div>
          <h1 className="title">{p.title}</h1>
          <p>{p.summary}</p>
        </div>
        {p.findings.length > 0 && (
          <div className="make-findings" role="note">
            <strong>Look at this before you build</strong>
            <ul>
              {p.findings.map((f, i) => (
                <li key={i}>{f.message}</li>
              ))}
            </ul>
          </div>
        )}
        {p.missing.length > 0 && (
          <section>
            <h2>What you still need</h2>
            <ul>
              {p.missing.map((m, i) => (
                <li key={i}>
                  <strong>{m.part}</strong>
                  {m.why && `: ${m.why}`}
                </li>
              ))}
            </ul>
          </section>
        )}
        {p.swaps.length > 0 && (
          <section>
            <h2>What stands in</h2>
            <ul>
              {p.swaps.map((s, i) => (
                <li key={i}>
                  <strong>{s.used}</strong> instead of {s.usual}
                  {s.effect && `. ${s.effect}`}
                </li>
              ))}
            </ul>
          </section>
        )}
        <List title="What it doesn't do" items={p.leftOut} />
        <List title="Connect this yourself" items={p.offBoard} />
        <List title="Good to know" items={p.notes} />
        {p.program && (
          <section>
            <div className="make-code-head">
              <h2>Program ({p.program.language})</h2>
              <button className="btn small" onClick={copy}>
                {copied || 'Copy'}
              </button>
            </div>
            <pre className="make-code" tabIndex={0}>
              {p.program.code}
            </pre>
          </section>
        )}
        <p className="detail">
          An AI designed this.{' '}
          {p.circuit
            ? 'Its wiring passed the electrical checks and fits a breadboard, but nobody has tested that it does what you want. The program was not run.'
            : 'There is no circuit in it to check.'}
        </p>
        <div className="snap-actions">
          {p.circuit && (
            <button className="btn next" onClick={() => onCircuit(p.circuit!)}>
              See the circuit
            </button>
          )}
          <button className="btn" onClick={onBack}>
            Change what I asked
          </button>
        </div>
      </article>
    </main>
  );
}
