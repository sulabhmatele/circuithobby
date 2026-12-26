import { useEffect, useRef, useState } from 'react';
import type { Taste, TasteAnswer, TasteError } from '../../../server/protocol.ts';
import { openKeys } from '../keys/open.ts';
import type { Project } from '../projects/projects.ts';
import { keepMaking, keptMaking } from '../work.ts';

const LONGEST = 300;
const IDEAS = ['Light an LED when it gets dark', 'Water my plant when the soil is dry', 'A game for two with buttons'];

// Cloudflare's days change at midnight in London's winter time. Said as the hour it is here.
const renews = () => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
};
const FAILED: Record<TasteError, () => string> = {
  limit: () => `Today's free answers are used up. There are new ones at ${renews()}. With your own AI you can go on now.`,
  busy: () => 'The free AI is busy. Try again in a minute.',
  'not-this': () => "That doesn't sound like something to build with electronics. Try saying what it should do.",
  off: () => 'The free AI is off right now. Connect your own to go on.',
  'bad-request': () => "That couldn't be sent. Try it in fewer words.",
  failed: () => 'Something went wrong. Try again.',
};

async function sketch(want: string, signal: AbortSignal): Promise<TasteAnswer> {
  try {
    const response = await fetch('/api/taste', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ want }), signal });
    return (await response.json()) as TasteAnswer;
  } catch {
    return { error: 'failed' };
  }
}

interface Props {
  projects: Project[];
  onProject: (project: Project) => void;
}

// A real answer without a key: an idea gets a sketch from a small free AI (server/taste.ts), and from there
// it goes on with a project that is ready to build, or with an AI of their own for the whole plan.
export function TasteBox({ projects, onProject }: Props) {
  const [want, setWant] = useState(() => keptMaking()?.want.slice(0, LONGEST) ?? '');
  const [busy, setBusy] = useState(false);
  const [taste, setTaste] = useState<Taste | null>(null);
  const [error, setError] = useState('');
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  // Their words are there again once their own AI is connected.
  const type = (text: string) => {
    setWant(text);
    keepMaking(text ? { want: text, have: keptMaking()?.have ?? '' } : null);
  };
  const ask = async (text: string) => {
    if (busy || text.trim().length < 3) return;
    type(text);
    const ctrl = new AbortController();
    abort.current = ctrl;
    setBusy(true);
    setError('');
    setTaste(null);
    const said = await sketch(text.trim(), ctrl.signal);
    if (ctrl.signal.aborted) return;
    setBusy(false);
    if ('taste' in said) setTaste(said.taste);
    else setError((FAILED[said.error] ?? FAILED.failed)());
  };
  const close = taste && projects.find((p) => p.id === taste.ready);
  const first = projects.find((p) => p.id === 'first-light');
  const next = close || first;
  return (
    <section className="taste" aria-labelledby="taste-title">
      <h2 id="taste-title">No key? Try a small AI for free</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(want);
        }}
      >
        <input value={want} maxLength={LONGEST} placeholder="What would you like to make?" aria-label="What would you like to make?" enterKeyHint="send" onChange={(e) => type(e.target.value)} />
        <button className="btn" disabled={busy || want.trim().length < 3}>
          {busy ? 'Thinking' : 'Ask'}
        </button>
      </form>
      {!taste && !busy && !error && (
        <div className="taste-ideas" role="group" aria-label="Ideas">
          {IDEAS.map((idea) => (
            <button key={idea} onClick={() => void ask(idea)}>
              {idea}
            </button>
          ))}
        </div>
      )}
      <div aria-live="polite">
        {busy && <p className="taste-busy">Sketching your idea</p>}
        {error && <p className="taste-error">{error}</p>}
        {taste && (
          <div className="taste-answer">
            <h3>{taste.title}</h3>
            <p>{taste.how}</p>
            <ul aria-label="Main parts">
              {taste.parts.map((p, i) => (
                <li key={i}>{p}</li>
              ))}
            </ul>
            <p className="taste-care">A first idea from a small AI, not checked. Don't wire from it.</p>
            <div className="taste-next">
              <button className="btn next" onClick={openKeys}>
                Connect my AI for the full plan
              </button>
              {next && (
                <button className="btn" onClick={() => onProject(next)}>
                  {close ? `Build “${next.name}” now` : 'Start with a first LED'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
      <p className="taste-small">Your words go to Cloudflare, which runs this AI. We don't keep them.</p>
    </section>
  );
}
