import { useState } from 'react';
import type { ClaudeCodeState } from '../../../server/protocol.ts';

const INSTALL = 'https://code.claude.com/docs/en/setup';

interface Props {
  state: ClaudeCodeState;
  // Asks again, once they have signed in.
  onAgain: () => Promise<void>;
}

// On a site that runs on one's own computer: whether Claude Code there does the planning, and what to
// do when it can't yet. They sign in to it themselves, in a terminal, and never here.
export function ClaudeCodePanel({ state, onAgain }: Props) {
  const [asking, setAsking] = useState(false);
  const again = async () => {
    setAsking(true);
    await onAgain();
    setAsking(false);
  };
  if (state === 'ready') {
    return (
      <div className="key-panel">
        <strong>Using Claude Code on this computer.</strong> No API key needed. Each plan counts towards the limits of the account you signed in with.
      </div>
    );
  }
  return (
    <div className="key-panel">
      <strong>No API key? Use your Claude plan</strong>
      <ol className="claude-code-steps">
        {state === 'missing' && (
          <li>
            <a href={INSTALL} target="_blank" rel="noopener">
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
    </div>
  );
}
