// A project's program with a button to copy it: on its shopping list, and again once it is built.

import { useState } from 'react';
import { copyText } from '../read/clipboard.ts';
import type { Job } from './job.ts';

export function Program({ program }: { program: NonNullable<Job['program']> }) {
  const [copied, setCopied] = useState('');
  return (
    <section className="panel list-facts">
      <div className="list-title">
        <h2>Program ({program.language})</h2>
        <button className="btn small" onClick={async () => setCopied((await copyText(program.code)) ? 'Copied' : "Couldn't copy")}>
          {copied || 'Copy'}
        </button>
      </div>
      <pre className="make-code" tabIndex={0}>
        {program.code}
      </pre>
    </section>
  );
}
