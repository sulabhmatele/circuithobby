import { useState } from 'react';
import { copyText } from '../read/clipboard.ts';
import { CREDIT } from '../repo.ts';

// Asked at the end of a build, and never required: what someone builds is theirs.
export function CreditLine() {
  const [said, setSaid] = useState('');
  return (
    <p className="credit-line">
      Showing it to someone? A credit helps others find this.{' '}
      <button onClick={async () => setSaid((await copyText(CREDIT)) ? 'Copied' : "Couldn't copy")}>{said || 'Copy the credit line'}</button>
    </p>
  );
}
