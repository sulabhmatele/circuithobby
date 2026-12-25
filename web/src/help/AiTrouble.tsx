import './help.css';
import type { PlanError } from '../../../server/protocol.ts';
import { KeySetup } from '../keys/KeySetup.tsx';
import { whyText } from './ask.ts';

// What a new or another key can mend.
const KEY_HELPS = new Set<PlanError>(['off', 'limit', 'key', 'credit', 'model', 'plan-limit', 'no-plan', 'signed-out']);

// Why there was no answer, with the key setup under it where that helps. No AI set up yet is said the
// same way, before anything is asked, so that nobody takes photos for nothing.
export function AiTrouble({ why, onChange }: { why: PlanError; onChange?: () => void }) {
  return (
    <div className="ai-trouble">
      <p className={why === 'off' ? undefined : 'field-error'} role="alert">
        {whyText(why)}
      </p>
      {KEY_HELPS.has(why) && <KeySetup onChange={onChange} />}
    </div>
  );
}
