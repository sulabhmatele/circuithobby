import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import type { ReadStatus } from '../../../server/protocol.ts';
import { canSignIn, onSignIn, signIn, signInAt } from './openrouter.ts';
import { chooseModel, DAYS, forgetKey, keepKey, onOwnKey, ownKey } from './own.ts';
import type { Kept } from './own.ts';
import { SOURCE_URL } from '../repo.ts';
import { onPlan, planAt, signInToPlan, signOutOfPlan, USAGE } from './plan.ts';
import { apiUrl, choicesFor, FREE, given, nameOf, PROVIDERS, providerOf, tryKey, wrongWith } from './providers.ts';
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
  const local = !!site?.claudeCode || !!site?.chatgpt;
  const add = <AddKey onChange={onChange} failed={back === 'failed'} />;
  return (
    <div className="keys">
      {local && site && <Local site={site} />}
      {site?.ready && !local && <p>This site has AI of its own, with a daily limit. With your own key there is no limit but your provider's.</p>}
      {site?.ready ? (
        <details className="keys-more">
          <summary>Use my own key instead</summary>
          {add}
        </details>
      ) : (
        add
      )}
      {!local && (
        <p className="detail">
          Have a ChatGPT or Claude plan? Those plans can't be used on a public site, but they work when you{' '}
          <a href={`${SOURCE_URL}#run-it`} target="_blank" rel="noopener noreferrer">
            run this site on your own computer
          </a>
          .
        </p>
      )}
    </div>
  );
}

const Lock = () => (
  <svg viewBox="0 0 20 20" aria-hidden="true">
    <path d="M5.5 9V6.5a4.5 4.5 0 0 1 9 0V9M4 9h12v8H4z" />
  </svg>
);
const KeyPromise = ({ to }: { to: string }) => (
  <p className="keys-promise">
    <Lock />
    <span>
      <strong>We never save your key on a server.</strong> It stays in this browser and goes from here straight to {to}, not through us.
    </span>
  </p>
);

function Keep({ days, onDays, what = 'the key' }: { days: boolean; onDays: (days: boolean) => void; what?: string }) {
  const name = useId();
  return (
    <fieldset className="keys-keep">
      <legend>Keep {what} in this browser</legend>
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
  const [listed, setListed] = useState<Choice[] | undefined>();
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
  const provider = picked;
  const local = !!provider && !!PROVIDERS[provider].local;
  const own = !!provider && given(provider);
  const pick = (id: ProviderId) => {
    setPicked(id);
    setUrl(PROVIDERS[id].local ? PROVIDERS[id].url : '');
    setModel('');
    setListed(undefined);
    setError('');
    if (PROVIDERS[id].local) setTyped('');
  };
  const type = (text: string) => {
    setTyped(text);
    setError('');
    // The key says whose it is better than anyone remembers. An address of their own may take any key.
    const whose = providerOf(text.trim());
    if (whose && !own) setPicked(whose);
  };
  const paste = async () => {
    try {
      type((await navigator.clipboard.readText()).trim());
    } catch {
      // Not allowed: they paste it themselves.
      field.current?.focus();
    }
  };
  // Asks the address which models it has.
  const find = async () => {
    if (!provider) return;
    const at = apiUrl(url);
    if (!at) return setError(wrongWith({ provider, key, url })!);
    setError('');
    setBusy(true);
    const models = await choicesFor({ provider, key, url: at }).catch(() => undefined);
    if (gone.current) return;
    setBusy(false);
    setListed(models?.length ? models : undefined);
    setModel(models?.[0]?.id ?? '');
    if (!models) setError(local ? `${PROVIDERS[provider].name} didn't answer. Go through the steps above.` : "No answer from this address. It may be wrong, or it may not take requests from a web page. If you're sure of it, type the model's name.");
    else if (!models.length) setError(local ? 'It answers, but has no model yet. Get one there first.' : "It named no models. If you know the model's name, type it.");
  };
  const save = async () => {
    if (!provider) return setError(key ? "This key doesn't show whose it is. Choose the provider above." : 'Choose a provider first.');
    const next: Own = { provider, key, ...(own ? { url: apiUrl(url) ?? url, model: model.trim() } : {}) };
    const wrong = wrongWith(next);
    if (wrong) return setError(wrong);
    if (!listed) {
      setBusy(true);
      const taken = await tryKey(next);
      if (gone.current) return;
      setBusy(false);
      if (taken === 'no') return setError(`${nameOf(next)} didn't accept this key. Check that you copied all of it.`);
    }
    keepKey(next, days);
    onChange?.();
  };
  const toOpenRouter = () => signIn(days).catch(() => setError("The sign-in couldn't start. Paste a key instead."));
  const canOpenRouter = canSignIn() && (!provider || provider === 'openrouter');

  return (
    <form
      className="keys-add"
      onSubmit={(e) => {
        e.preventDefault();
        void (own && !model.trim() ? find() : save());
      }}
    >
      <label className="keys-field">
        <span>AI provider</span>
        <select value={picked} onChange={(e) => pick(e.target.value as ProviderId)}>
          <option value="" disabled>
            Choose a provider
          </option>
          <optgroup label="With a key">
            {NAMED.map((id) => (
              <option key={id} value={id}>
                {id === 'openai' ? 'OpenAI (ChatGPT)' : id === 'anthropic' ? 'Anthropic (Claude)' : PROVIDERS[id].name}
              </option>
            ))}
          </optgroup>
          <optgroup label="On my own computer">
            <option value="ollama">Ollama</option>
            <option value="lmstudio">LM Studio</option>
          </optgroup>
          <optgroup label="Anything else">
            <option value="other">Another provider or address</option>
          </optgroup>
        </select>
      </label>
      {local && <LocalSteps provider={provider as 'ollama' | 'lmstudio'} />}
      {own && (
        <label className="keys-field">
          <span>Address</span>
          <input
            type="url"
            inputMode="url"
            value={url}
            placeholder="https://api.example.com/v1"
            autoCapitalize="off"
            spellCheck={false}
            onChange={(e) => {
              setUrl(e.target.value);
              setListed(undefined);
            }}
          />
        </label>
      )}
      {!local && (
        <>
          <label className="keys-field">
            <span>{own ? 'Key, if it needs one' : 'API key'}</span>
            <span className="keys-row">
              <input
                ref={field}
                type={seen ? 'text' : 'password'}
                value={typed}
                placeholder="Paste your key"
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
            </span>
          </label>
          {found && !own && (
            <p className="detail" role="status">
              This is a key from {PROVIDERS[found].name}.
            </p>
          )}
          {key && !found && !provider && <p className="detail">This key doesn't show whose it is. Choose the provider above.</p>}
          {provider && !own && !key && (
            <p className="detail">
              No key yet?{' '}
              <a href={PROVIDERS[provider].getKey} target="_blank" rel="noopener noreferrer">
                Get one from {PROVIDERS[provider].name}
              </a>
              {PROVIDERS[provider].hint && `: ${PROVIDERS[provider].hint}`}.
            </p>
          )}
          {provider === 'other' && <p className="detail">It must take OpenAI's Chat Completions format and requests from a web page.</p>}
        </>
      )}
      {own && (listed || !local) && (
        <label className="keys-field">
          <span>Model</span>
          {listed ? (
            <select value={model} onChange={(e) => setModel(e.target.value)}>
              {listed.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          ) : (
            <input value={model} placeholder="Leave empty to see what it has" autoCapitalize="off" spellCheck={false} onChange={(e) => setModel(e.target.value)} />
          )}
        </label>
      )}
      {own && listed && <p className="detail">Pick one that can use tools, and see pictures if you want photos read. Small models often can't plan a circuit that passes the checks.</p>}
      <Keep days={days} onDays={setDays} what={local ? 'this choice' : 'the key'} />
      {error && (
        <div className="field-error" role="alert">
          {error}
        </div>
      )}
      <button className={`btn keys-go${key || own ? ' next' : ''}`} type="submit" disabled={busy || (!key && !own)}>
        {busy ? (own ? 'Asking it' : 'Checking the key') : own && !model.trim() ? 'Find my models' : own ? 'Use this model' : 'Save the key'}
      </button>
      {canOpenRouter && !key && (
        <>
          <div className="keys-or">or without a key</div>
          <button type="button" className="btn next keys-go" onClick={toOpenRouter}>
            Sign in with OpenRouter
          </button>
          <p className="detail">Nothing to copy, so it is the easy way on a phone. It works with hundreds of models, some of them free.</p>
        </>
      )}
      {local ? <LocalPromise /> : <KeyPromise to={provider && provider !== 'other' ? PROVIDERS[provider].name : 'the AI provider'} />}
    </form>
  );
}

const LocalPromise = () => (
  <p className="keys-promise">
    <Lock />
    <span>
      <strong>Nothing you ask goes through our server.</strong> This browser asks the model on your computer directly.
    </span>
  </p>
);

// What someone does in the program that runs their model, before this page can ask it.
function LocalSteps({ provider }: { provider: 'ollama' | 'lmstudio' }) {
  const { origin, hostname, protocol } = window.location;
  const here = /^(localhost|127\.0\.0\.1)$/.test(hostname);
  return (
    <section className="keys-local">
      <ol>
        <li>
          Install{' '}
          <a href={PROVIDERS[provider].getKey} target="_blank" rel="noopener noreferrer">
            {PROVIDERS[provider].name}
          </a>{' '}
          and get a model that can use tools and see pictures.
        </li>
        {provider === 'ollama' ? (
          <>
            {!here && (
              <li>
                Let this site ask it: set <code>OLLAMA_ORIGINS</code> to <code>{origin}</code>.
              </li>
            )}
            <li>
              Give it room for a circuit: set <code>OLLAMA_CONTEXT_LENGTH</code> to <code>32768</code>. Then restart Ollama.{' '}
              <a href="https://docs.ollama.com/faq" target="_blank" rel="noopener noreferrer">
                How to set these
              </a>
            </li>
          </>
        ) : (
          <>
            <li>
              In its server settings, turn on <strong>Enable CORS</strong>, then start the server.
            </li>
            <li>Load the model with a context length of 32768 or more.</li>
          </>
        )}
        <li>Press Find my models.{!here && ' If your browser asks to reach apps on this device, allow it.'}</li>
      </ol>
      {!here && protocol === 'https:' && (
        <p className="detail">
          Use Chrome, Edge or Firefox on the computer that runs the model. Safari and all iPhone browsers block this. For a phone, choose Another provider or address and give
          an https address that reaches your computer.
        </p>
      )}
    </section>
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
            {own.until ? `${own.key ? 'k' : 'K'}ept until ${day(own.until)}` : `${own.key ? 'k' : 'K'}ept until you close this tab`}
          </small>
        </div>
        <button className="btn small" onClick={remove}>
          {own.key || !given(own.provider) ? 'Remove key' : 'Disconnect'}
        </button>
      </div>
      {given(own.provider) ? <p className="detail">Model: {own.model}</p> : <Models own={own} />}
      <Keep days={!!own.until} onDays={keep} what={own.key ? 'the key' : 'this choice'} />
      {own.key ? <KeyPromise to={name} /> : <LocalPromise />}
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

// On a site that runs on one's own computer: which of their AI plans does the work, and how to sign in to one.
// They sign in to ChatGPT at OpenAI, and to Claude Code themselves in a terminal. Never here.
function Local({ site }: { site: ReadStatus }) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState('');
  const back = useSyncExternalStore(onPlan, planAt, () => 'no' as const);
  const { claudeCode, chatgpt } = site;
  const again = async () => {
    setAsking(true);
    await askSite();
    setAsking(false);
  };
  const toChatGpt = async () => {
    setAsking(true);
    setError('');
    if (await signInToPlan()) return;
    setAsking(false);
    setError("The sign-in couldn't start. Check that the site still runs on this computer.");
  };
  const leave = async () => {
    setAsking(true);
    const told = await signOutOfPlan();
    await askSite();
    setAsking(false);
    if (!told) setError("You're signed out here, but OpenAI didn't confirm it. You can disconnect this app in your ChatGPT settings.");
  };
  const trouble = error || (back === 'declined' ? "You didn't allow the use of your plan, so nothing was connected." : back === 'failed' ? "The ChatGPT sign-in didn't finish. Try again." : '');
  const said = trouble && (
    <div className="field-error" role="alert">
      {trouble}
    </div>
  );
  if (chatgpt === 'ready') {
    return (
      <>
        <div className="keys-on">
          <span className="keys-dot" aria-hidden="true" />
          <div>
            <strong>{back === 'done' ? "You're using your ChatGPT plan" : 'Using ChatGPT plan'}</strong>
            <small>
              What you ask here counts towards your plan's limits.{' '}
              <a href={USAGE} target="_blank" rel="noopener noreferrer">
                Manage usage
              </a>
            </small>
          </div>
          <button className="btn small" disabled={asking} onClick={leave}>
            Sign out
          </button>
        </div>
        {said}
      </>
    );
  }
  const chat = chatgpt && (
    <>
      <button type="button" className="btn next keys-go" disabled={asking} onClick={toChatGpt}>
        Continue with ChatGPT
      </button>
      <p className="detail">Uses your Plus or Pro plan. You sign in at OpenAI, and the sign-in is kept in a file on this computer only.</p>
      {said}
    </>
  );
  if (claudeCode === 'ready') {
    return (
      <>
        <div className="keys-on">
          <span className="keys-dot" aria-hidden="true" />
          <div>
            <strong>Using your Claude plan</strong>
            <small>Through Claude Code on this computer. No key needed, and it counts towards your plan's limits.</small>
          </div>
        </div>
        {chat && (
          <details className="keys-more" open={!!said || undefined}>
            <summary>Use my ChatGPT plan instead</summary>
            {chat}
          </details>
        )}
      </>
    );
  }
  return (
    <section className="keys-local keys-plans">
      <h3>On your own computer: use your plan, no key</h3>
      {chat}
      {claudeCode && (
        <details className="keys-more">
          <summary>Use my Claude plan, with Claude Code</summary>
          <ol>
            {claudeCode === 'missing' && (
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
        </details>
      )}
    </section>
  );
}
