import { useEffect, useRef, useState } from 'react';
import type { Plan, PlanError, PlanStep } from '../../../server/protocol.ts';
import { KeySetup } from '../keys/KeySetup.tsx';
import { askSite, useAi } from '../keys/ready.ts';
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

// What another key or model would solve.
const ASKS_SETUP = new Set<PlanError>(['off', 'limit', 'key', 'credit', 'signed-out', 'plan-limit', 'model']);

const IDEAS = ['Light an LED when it gets dark', 'Water my plant when the soil is dry', 'Take a photo when I press a button'];

interface Props {
  // The plan is ready: its shopping list comes next.
  onPlan: (plan: Plan) => void;
}

// The first thing on the start page: someone says what they want to make and what they have, and gets a
// plan with a circuit that passed the checks, what is missing for it and what stands in.
export function MakeScreen({ onPlan }: Props) {
  const [kept] = useState(keptMaking);
  const [want, setWant] = useState(kept?.want ?? '');
  const [have, setHave] = useState(kept?.have ?? '');
  const [photos, setPhotos] = useState<PreparedImage[]>([]);
  const [step, setStep] = useState<PlanStep | null>(null);
  const [error, setError] = useState('');
  const ai = useAi();
  // The setup of an AI, opened by a press of the button without one, or when the AI in use is the problem.
  const [setup, setSetup] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => keepMaking(want || have ? { want, have } : null), [want, have]);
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
    if (ai.ready !== 'ready') return setSetup(true);
    setSetup(false);
    const ctrl = new AbortController();
    abort.current = ctrl;
    setError('');
    setStep('thinking');
    try {
      const images = await Promise.all(photos.map((p) => asBase64(p.blob)));
      const next = await plan({ want: want.trim(), have: have.trim(), images }, ctrl.signal, (s) => !ctrl.signal.aborted && setStep(s));
      if (ctrl.signal.aborted) return;
      onPlan(next);
    } catch (e) {
      if (ctrl.signal.aborted) return;
      const why = e instanceof NoPlan ? e.why : 'failed';
      setError(FAILED[why]);
      if (why === 'signed-out') await askSite();
      if (ASKS_SETUP.has(why)) setSetup(true);
    }
    setStep(null);
  };
  const cancel = () => {
    abort.current?.abort();
    setStep(null);
  };

  const canStart = want.trim().length >= 3 && ai.ready !== 'asking';
  if (step) {
    return (
      <section className="composer composer-busy" aria-label="Planning">
        <p className="reading-now" role="status">
          {STEPS[step]}
        </p>
        <p className="composer-want">{want}</p>
        <p className="detail">This can take a few minutes. Keep this page open.</p>
        <button className="btn" onClick={cancel}>
          Cancel
        </button>
      </section>
    );
  }
  return (
    <section className="composer" aria-label="Describe your project">
      <label className="composer-field">
        <span>What do you want to make?</span>
        <textarea rows={2} maxLength={LONGEST.want} value={want} placeholder="A light that turns on when it gets dark" onChange={(e) => setWant(e.target.value)} />
      </label>
      {!want && (
        <div className="composer-ideas" role="group" aria-label="Ideas">
          {IDEAS.map((idea) => (
            <button key={idea} onClick={() => setWant(idea)}>
              {idea}
            </button>
          ))}
        </div>
      )}
      <label className="composer-field composer-have">
        <span>What do you have?</span>
        <textarea rows={2} maxLength={LONGEST.have} value={have} placeholder="Raspberry Pi 3B, a few LEDs, 330 Ω resistors, a push button" onChange={(e) => setHave(e.target.value)} />
      </label>
      {error && (
        <div className="field-error" role="alert">
          {error}
        </div>
      )}
      <div className="composer-foot">
        {photos.map((p, i) => (
          <div key={p.url} className="make-photo">
            <img src={p.url} alt={`Your parts, photo ${i + 1}`} />
            <button aria-label={`Remove photo ${i + 1}`} onClick={() => dropPhoto(p)}>
              ×
            </button>
          </div>
        ))}
        {photos.length < MOST_PHOTOS && (
          <button className="composer-photo" onClick={() => picker.current?.click()}>
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round">
              <path d="M2.5 6.5h3l1.4-2.3h6.2l1.4 2.3h3v9.6h-15z" />
              <circle cx="10" cy="11" r="3" />
            </svg>
            {photos.length ? 'Add another' : 'Photo of my parts'}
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
        <button className="btn next composer-go" disabled={!canStart} onClick={start}>
          Get my shopping list
        </button>
      </div>
      {ai.to && <p className="composer-small">Planned by AI. Your words and photos go to {ai.to}, and we don't keep them.</p>}
      {ai.ready === 'none' && !setup && (
        <p className="composer-small">
          An AI plans it with you. <button onClick={() => setSetup(true)}>Connect yours</button> with a key from any provider. It stays in your browser.
        </p>
      )}
      {setup && (
        <div className="composer-ai">
          {ai.ready === 'none' && <h2>First, connect an AI</h2>}
          <KeySetup />
        </div>
      )}
    </section>
  );
}
