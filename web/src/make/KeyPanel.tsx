import { useState } from 'react';
import { forgetKey, isRemembered, keepKey, looksLikeKey, ownKey } from '../key.ts';

const GET_KEY = 'https://platform.claude.com/settings/keys';

interface Props {
  // The site can plan without it, so one's own key is a choice.
  optional: boolean;
  onChange: (hasKey: boolean) => void;
}

// Where a visitor gives their own Anthropic key, and takes it away again.
export function KeyPanel({ optional, onChange }: Props) {
  const [has, setHas] = useState(() => !!ownKey());
  const [typed, setTyped] = useState('');
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState('');

  const save = () => {
    const key = typed.trim();
    if (!looksLikeKey(key)) return setError('That is not an Anthropic API key. It starts with sk-ant-.');
    keepKey(key, remember);
    setTyped('');
    setError('');
    setHas(true);
    onChange(true);
  };
  const remove = () => {
    forgetKey();
    setHas(false);
    onChange(false);
  };

  if (has) {
    return (
      <div className="key-panel" data-has="">
        <span>Using your own API key{isRemembered() ? ', remembered on this device' : ' until you close this tab'}.</span>
        <button className="btn small" onClick={remove}>
          Remove key
        </button>
      </div>
    );
  }
  return (
    <details className="key-panel" open={!optional}>
      <summary>{optional ? 'Use my own API key' : 'Add your Anthropic API key'}</summary>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <p className="detail">
          It goes from this browser straight to Anthropic, never to our server. Each plan is billed to your Anthropic account.{' '}
          <a href={GET_KEY} target="_blank" rel="noopener">
            Get a key
          </a>
        </p>
        <div className="key-row">
          <input
            type="password"
            className="make-input"
            value={typed}
            placeholder="sk-ant-..."
            aria-label="Your Anthropic API key"
            aria-invalid={!!error}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            onChange={(e) => {
              setTyped(e.target.value);
              setError('');
            }}
          />
          <button className="btn" type="submit" disabled={!typed.trim()}>
            Save
          </button>
        </div>
        <label className="snap-keep">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          Remember it on this device. Not on a shared computer.
        </label>
        {error && (
          <div className="field-error" role="alert">
            {error}
          </div>
        )}
      </form>
    </details>
  );
}
