import { openKeys } from '../keys/open.ts';
import './demo.css';

interface Props {
  // To the ready projects, which need no AI.
  onReady: () => void;
}

// What stands where the questions will be until an AI is connected: nobody types an idea first
// and hears about a key after.
export function ConnectFirst({ onReady }: Props) {
  return (
    <section className="connect-first" aria-label="Connect your AI">
      <ol>
        <li data-now>
          <b>1</b>
          <span>
            <strong>Connect your AI</strong>
            Sign in with OpenRouter, where some models are free, or use a key from any provider.
          </span>
        </li>
        <li>
          <b>2</b>
          <span>
            <strong>Say what you want to make</strong>
            It opens here as soon as your AI is connected.
          </span>
        </li>
      </ol>
      <button className="btn next" onClick={openKeys}>
        Connect your AI
      </button>
      <p>
        No AI? <button onClick={onReady}>Build a ready project</button>. Those work without one.
      </p>
    </section>
  );
}
