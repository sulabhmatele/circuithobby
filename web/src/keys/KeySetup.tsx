import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import type { ClaudeCodeState } from '../../../server/protocol.ts';
import { canSignIn, onSignIn, signIn, signInAt } from './openrouter.ts';
import { chooseModel, DAYS, forgetKey, keepKey, onOwnKey, ownKey } from './own.ts';
import type { Kept } from './own.ts';
import { apiUrl, choicesFor, FREE, nameOf, PROVIDERS, providerOf, tryKey, wrongWith } from './providers.ts';
import type { Choice, Own, ProviderId } from './providers.ts';
import { askSite, useAi } from './ready.ts';
import './keys.css';

const INSTALL = 'https://code.claude.com/docs/en/setup';
const NAMED: ProviderId[] = ['openrouter', 'google', 'openai', 'anthropic'];
const day = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'long' });

interface Props {
  // After a key was saved, changed or removed.
  onChange?: () => void;
}

// Where someone connects an AI: signs in at OpenRouter or gives a key from any provider, says how long it is
// kept, and takes it away again.
export function KeySetup({ onChange }: Props) {
  const own = useSyncExternalStore(onOwnKey, ownKey, () => undefined);
  const back = useSyncExternalStore(onSignIn, signInAt, () => 'no' as const);
  const { site } = useAi();
  if (own) return <Connected own={own} onChange={onChange} />;
  if (back === 'working') {
    return (
      <p className="keys" role="status">
        Finishing your OpenRouter sign-in
      </p>
    );
  }
  const local = site?.claudeCode;
  const add = <AddKey onChange={onChange} failed={back === 'failed'} />;
  return (
    <div className="keys">
      {local && <Local state={local} />}
      {site?.ready && !local && <p>This site has AI of its own, with a daily limit. With your own key there is no limit but your provider's.</p>}
      {site?.ready ? (
        <details className="keys-more">
          <summary>Use my own key instead</summary>
          {add}
        </details>
      ) : (
        add
      )}
    </div>
  );
}

const KeyPromise = ({ to }: { to: string }) => (
  <p className="keys-promise">
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path d="M5.5 9V6.5a4.5 4.5 0 0 1 9 0V9M4 9h12v8H4z" />
    </svg>
    <span>
      <strong>We never save your key on a server.</strong> It stays in this browser and goes from here straight to {to}, not through us.
    </span>
  </p>
);

function Keep({ days, onDays }: { days: boolean; onDays: (days: boolean) => void }) {
  const name = useId();
  return (
    <fieldset className="keys-keep">
      <legend>Keep the key in this browser</legend>
      {[
        [false, 'Until I close this tab', 'Best on a shared device'],
        [true, `For ${DAYS} days`, 'On your own phone or computer'],
      ].map(([value, title, note]) => (
        <label key={String(value)}>
          <input type="radio" name={name} checked={days === value} onChange={() => onDays(value as boolean)} />
          <span>
            {title}
            <small>{note}</small>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

function AddKey({ onChange, failed }: Props & { failed: boolean }) {
  const [typed, setTyped] = useState('');
  const [picked, setPicked] = useState<ProviderId | ''>('');
  const [url, setUrl] = useState('');
  const [model, setModel] = useState('');
  const [days, setDays] = useState(false);
  const [seen, setSeen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(failed ? "The OpenRouter sign-in didn't finish. Try again, or paste a key." : '');
  const field = useRef<HTMLInputElement>(null);
  const gone = useRef(false);
  useEffect(() => {
    gone.current = false;
    return () => void (gone.current = true);
  }, []);

  const key = typed.trim();
  const found = providerOf(key);
  const provider = found ?? picked;
  const type = (text: string) => {
    setTyped(text);
    setError('');
  };
  const paste = async () => {
    try {
      type((await navigator.clipboard.readText()).trim());
    } catch {
      // Not allowed: they paste it themselves.
      field.current?.focus();
    }
  };
  const save = async () => {
    if (!provider) return setError('Pick who the key is from.');
    const own: Own = { provider, key, ...(provider === 'other' ? { url: apiUrl(url) ?? url, model: model.trim() } : {}) };
    const wrong = wrongWith(own);
    if (wrong) return setError(wrong);
    setBusy(true);
    const taken = await tryKey(own);
    if (gone.current) return;
    setBusy(false);
    if (taken === 'no') return setError(`${nameOf(own)} didn't accept this key. Check that you copied all of it.`);
    keepKey(own, days);
    onChange?.();
  };
  const toOpenRouter = () => signIn(days).catch(() => setError("The sign-in couldn't start. Paste a key instead."));

  return (
    <form
      className="keys-add"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <Keep days={days} onDays={setDays} />
      {canSignIn() && (
        <>
          <button type="button" className="btn next keys-go" onClick={toOpenRouter}>
            Sign in with OpenRouter
          </button>
          <p className="detail">Nothing to copy, so it is the easy way on a phone. It works with hundreds of models, some of them free.</p>
          <div className="keys-or">or paste a key</div>
        </>
      )}
      <div className="keys-row">
        <input
          ref={field}
          type={seen ? 'text' : 'password'}
          value={typed}
          placeholder="A key from any provider"
          aria-label="Your API key"
          aria-invalid={!!error}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          onChange={(e) => type(e.target.value)}
        />
        {typed ? (
          <button type="button" className="btn" aria-pressed={seen} onClick={() => setSeen(!seen)}>
            {seen ? 'Hide' : 'Show'}
          </button>
        ) : (
          typeof navigator !== 'undefined' && !!navigator.clipboard?.readText && (
            <button type="button" className="btn" onClick={paste}>
              Paste
            </button>
          )
        )}
      </div>
      {found && <p className="detail">This key is from {PROVIDERS[found].name}.</p>}
      {!found && (key || picked === 'other') && (
        <label className="keys-field">
          <span>Who is it from?</span>
          <select value={picked} onChange={(e) => setPicked(e.target.value as ProviderId)}>
            <option value="" disabled>
              Pick one
            </option>
            {[...NAMED, 'other' as const].map((id) => (
              <option key={id} value={id}>
                {PROVIDERS[id].name}
              </option>
            ))}
          </select>
        </label>
      )}
      {provider === 'other' && (
        <>
          <label className="keys-field">
            <span>Address of its API</span>
            <input type="url" inputMode="url" value={url} placeholder="https://api.example.com/v1" autoCapitalize="off" spellCheck={false} onChange={(e) => setUrl(e.target.value)} />
          </label>
          <label className="keys-field">
            <span>Model</span>
            <input value={model} placeholder="Its name, as the provider writes it" autoCapitalize="off" spellCheck={false} onChange={(e) => setModel(e.target.value)} />
          </label>
          <p className="detail">It must take OpenAI's Chat Completions format and requests from a web page. Pick a model that can see pictures and use tools.</p>
        </>
      )}
      {error && (
        <div className="field-error" role="alert">
          {error}
        </div>
      )}
      <button className="btn keys-go" type="submit" disabled={busy || (!key && picked !== 'other')}>
        {busy ? 'Checking the key' : 'Save the key'}
      </button>
      <KeyPromise to={provider && provider !== 'other' ? PROVIDERS[provider].name : 'the AI provider'} />
      <details className="keys-more">
        <summary>I don't have a key</summary>
        <ul>
          {NAMED.map((id) => (
            <li key={id}>
              <a href={PROVIDERS[id].getKey} target="_blank" rel="noopener noreferrer">
                {PROVIDERS[id].name}
              </a>
              {PROVIDERS[id].hint && `: ${PROVIDERS[id].hint}`}
            </li>
          ))}
          <li>
            <button type="button" className="keys-link" onClick={() => setPicked('other')}>
              Another provider, or a model on my own computer
            </button>
          </li>
        </ul>
        <p className="detail">The provider charges you for what you use. Set a spending limit there if it has one.</p>
      </details>
    </form>
  );
}

function Connected({ own, onChange }: { own: Kept; onChange?: () => void }) {
  const name = nameOf(own);
  const keep = (days: boolean) => {
    if (days === !!own.until) return;
    keepKey(own, days);
    onChange?.();
  };
  const remove = () => {
    forgetKey();
    onChange?.();
  };
  return (
    <div className="keys">
      <div className="keys-on">
        <span className="keys-dot" aria-hidden="true" />
        <div>
          <strong>Connected to {name}</strong>
          <small>
            {own.key && `Key ending in ${own.key.slice(-4)}, `}
            {own.until ? `kept until ${day(own.until)}` : 'kept until you close this tab'}
          </small>
        </div>
        <button className="btn small" onClick={remove}>
          Remove key
        </button>
      </div>
      {own.provider === 'other' ? <p className="detail">Model: {own.model}</p> : <Models own={own} />}
      <Keep days={!!own.until} onDays={keep} />
      <KeyPromise to={name} />
      {own.provider === 'openrouter' && (
        <p className="detail">
          Removing it here doesn't switch it off at OpenRouter. You can do that{' '}
          <a href={PROVIDERS.openrouter.getKey} target="_blank" rel="noopener noreferrer">
            in your OpenRouter settings
          </a>
          .
        </p>
      )}
    </div>
  );
}

function Models({ own }: { own: Kept }) {
  const [choices, setChoices] = useState<Choice[] | undefined>();
  const { provider, key } = own;
  useEffect(() => {
    let gone = false;
    choicesFor({ provider, key }).then(
      (c) => !gone && setChoices(c),
      () => !gone && setChoices([]),
    );
    return () => void (gone = true);
  }, [provider, key]);
  const listed = choices ?? [];
  const extra = own.model && own.model !== FREE && !listed.some((c) => c.id === own.model);
  return (
    <label className="keys-field">
      <span>Model</span>
      <select value={own.model ?? ''} onChange={(e) => chooseModel(e.target.value || undefined)}>
        <option value="">Best for each task (recommended)</option>
        {provider === 'openrouter' && <option value={FREE}>Free models, no credit needed (slower, more mistakes)</option>}
        {extra && <option value={own.model}>{own.model}</option>}
        {listed.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </label>
  );
}

// On a site that runs on one's own computer: whether Claude Code there does the work, and what to do when it
// can't yet. They sign in to it themselves, in a terminal, and never here.
function Local({ state }: { state: ClaudeCodeState }) {
  const [asking, setAsking] = useState(false);
  const again = async () => {
    setAsking(true);
    await askSite();
    setAsking(false);
  };
  if (state === 'ready') {
    return (
      <div className="keys-on">
        <span className="keys-dot" aria-hidden="true" />
        <div>
          <strong>Using your Claude plan</strong>
          <small>Through Claude Code on this computer. No key needed, and it counts towards your plan's limits.</small>
        </div>
      </div>
    );
  }
  return (
    <section className="keys-local">
      <h3>On your own computer: use your Claude plan, no key</h3>
      <ol>
        {state === 'missing' && (
          <li>
            <a href={INSTALL} target="_blank" rel="noopener noreferrer">
              Install Claude Code
            </a>{' '}
            on this computer.
          </li>
        )}
        <li>
          Open a terminal and run <code>claude auth login</code>.
        </li>
        <li>Come back here and check again.</li>
      </ol>
      <button className="btn small" disabled={asking} onClick={again}>
        {asking ? 'Checking' : 'Check again'}
      </button>
    </section>
  );
}
