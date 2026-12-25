import { useEffect, useRef, useState } from 'react';
import type { Idea, PlanError } from '../../../server/protocol.ts';
import { AiTrouble } from '../help/AiTrouble.tsx';
import { useAi } from '../keys/ready.ts';
import { ideasFor, whyNot } from '../help/ask.ts';
import './have.css';

interface Props {
  have: string[];
  // The one they want, in words, as they would have typed it.
  onPick: (want: string) => void;
}

const LEVEL = { easy: 'Easy', medium: 'Some work', hard: 'A challenge' } as const;

// For someone with parts and no plan: a few things those parts can become.
export function IdeasFrom({ have, onPick }: Props) {
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<PlanError>();
  const ai = useAi();
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  const list = have.join('\n');
  // Ideas for another list of parts are no longer true.
  useEffect(() => {
    abort.current?.abort();
    setIdeas([]);
    setAsking(false);
  }, [list]);

  const start = async () => {
    if (ai.ready === 'none') return setError('off');
    const ctrl = new AbortController();
    abort.current = ctrl;
    setAsking(true);
    setError(undefined);
    try {
      const next = await ideasFor(have, ctrl.signal);
      if (ctrl.signal.aborted) return;
      setIdeas(next);
    } catch (e) {
      if (ctrl.signal.aborted) return;
      setError(whyNot(e));
    }
    setAsking(false);
  };

  if (!have.length) return null;
  return (
    <div className="ideas-from">
      <button type="button" className="btn" disabled={asking} onClick={start}>
        {asking ? 'Thinking of projects' : ideas.length ? 'Suggest others' : 'What can I make with these?'}
      </button>
      {error && <AiTrouble why={error} onChange={() => setError(undefined)} />}
      {ideas.length > 0 && (
        <ul aria-label="Ideas">
          {ideas.map((i) => (
            <li key={i.title}>
              <button type="button" onClick={() => onPick(`${i.title}. ${i.about}`)}>
                <strong>{i.title}</strong>
                <span>{i.about}</span>
                <small>
                  {LEVEL[i.level]} · {i.needs.length ? `you still need: ${i.needs.join(', ')}` : 'you have the parts'}
                </small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
