// The shopping list of a project: what it takes, what someone has of it already, and what is still to
// get. From here it is one button to the first part on the board.

import { useEffect, useMemo, useState } from 'react';
import type { Circuit } from '../../../core/src/circuit.ts';
import { PartIcon } from '../build/PartIcon.tsx';
import { catalog } from '../data.ts';
import { keptParts, PARTS } from '../projects/projects.ts';
import { copyText } from '../read/clipboard.ts';
import { keepGot, keptGot } from '../work.ts';
import { linesOf } from './items.ts';
import type { Job } from './job.ts';

interface Props {
  job: Job;
  // The project's circuit as it is now: it can have been changed since.
  circuit?: Circuit;
  // Another of the boards the project works on.
  onBoard: (board: string) => void;
  onBuild: () => void;
  onEdit: () => void;
  onBack: () => void;
}

const Facts = ({ title, items }: { title: string; items: string[] }) =>
  items.length > 0 && (
    <section className="panel list-facts">
      <h2>{title}</h2>
      <ul>
        {items.map((x, i) => (
          <li key={i}>{x}</li>
        ))}
      </ul>
    </section>
  );

export function ListScreen({ job, circuit, onBoard, onBuild, onEdit, onBack }: Props) {
  const lines = useMemo(() => (circuit ? linesOf(circuit, catalog) : []), [circuit]);
  const [got, setGot] = useState(() => {
    const kept = keptGot(job.title);
    if (kept) return new Set(kept);
    const have = keptParts();
    return new Set(lines.filter((l) => l.kind && have.has(l.kind)).map((l) => l.id));
  });
  useEffect(() => keepGot({ title: job.title, ids: [...got] }), [job.title, got]);
  const tick = (id: string) => {
    const next = new Set(got);
    if (!next.delete(id)) next.add(id);
    setGot(next);
  };
  const left = lines.filter((l) => !got.has(l.id));
  const [copied, setCopied] = useState('');
  const [copiedCode, setCopiedCode] = useState('');
  const text = [job.title, ...left.map((l) => `- ${l.count > 1 ? `${l.count} x ` : ''}${l.name}`), ...job.missing.map((m) => `- ${m.part}`)].join('\n');
  const build = circuit && (
    <button className="btn next list-build" onClick={onBuild}>
      Build it
    </button>
  );
  return (
    <main className="list-page">
      <header className="list-head">
        <div>
          <h1>{job.title}</h1>
          <p>{job.about}</p>
          {job.project && job.project.boards.length > 1 && (
            <label className="list-board">
              Board{' '}
              <select value={job.project.board} onChange={(e) => onBoard(e.target.value)}>
                {job.project.boards.map((b) => (
                  <option key={b} value={b}>
                    {PARTS[b]}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <div className="list-go">
          {build}
          {circuit && (
            <button className="btn" onClick={onEdit}>
              Edit circuit
            </button>
          )}
        </div>
      </header>
      {job.findings.length > 0 && (
        <div className="make-findings" role="note">
          <strong>Look at this before you build</strong>
          <ul>
            {job.findings.map((f, i) => (
              <li key={i}>{f.message}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="list-body">
        <div className="list-main">
          {job.missing.length > 0 && (
            <section className="panel list-missing">
              <h2>You still need</h2>
              <ul>
                {job.missing.map((m, i) => (
                  <li key={i}>
                    <strong>{m.part}</strong>
                    {m.why && <span>{m.why}</span>}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {lines.length > 0 && (
            <section className="panel list-parts">
              <div className="list-title">
                <h2>Shopping list</h2>
                <span role="status">{left.length ? `${left.length} of ${lines.length} to get` : 'You have it all'}</span>
                <button className="btn small" onClick={async () => setCopied((await copyText(text)) ? 'Copied' : "Couldn't copy")}>
                  {copied || 'Copy list'}
                </button>
              </div>
              <p className="detail">Tick what you have.</p>
              <ul>
                {lines.map((l) => (
                  <li key={l.id}>
                    <label>
                      <input type="checkbox" checked={got.has(l.id)} onChange={() => tick(l.id)} />
                      <span className="list-pic">
                        <PartIcon item={l.item} size={44} />
                      </span>
                      <span className="list-name">{l.name}</span>
                      {l.count > 1 && <span className="list-count">× {l.count}</span>}
                    </label>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {!circuit && (
            <button className="btn next" onClick={onBack}>
              Change what I asked
            </button>
          )}
        </div>
        <div className="list-side">
          {job.swaps.length > 0 && (
            <section className="panel list-facts">
              <h2>What stands in</h2>
              <ul>
                {job.swaps.map((s, i) => (
                  <li key={i}>
                    <strong>{s.used}</strong> instead of {s.usual}
                    {s.effect && `. ${s.effect}`}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <Facts title="What it doesn't do" items={job.leftOut} />
          <Facts title="Connect this yourself" items={job.offBoard} />
          <Facts title="Good to know" items={job.notes} />
          {job.links.length > 0 && (
            <section className="panel list-facts">
              <h2>Read more</h2>
              <ul>
                {job.links.map((l) => (
                  <li key={l.url}>
                    <a href={l.url} target="_blank" rel="noreferrer">
                      {l.title}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {job.program && (
            <section className="panel list-facts">
              <div className="list-title">
                <h2>Program ({job.program.language})</h2>
                <button className="btn small" onClick={async () => setCopiedCode((await copyText(job.program!.code)) ? 'Copied' : "Couldn't copy")}>
                  {copiedCode || 'Copy'}
                </button>
              </div>
              <pre className="make-code" tabIndex={0}>
                {job.program.code}
              </pre>
            </section>
          )}
          <p className="detail">
            {job.from === 'project'
              ? "This circuit passes the site's checks and fits a breadboard. It has not been tried on real parts yet."
              : circuit
                ? 'An AI designed this. Its wiring passed the electrical checks and fits a breadboard, but nobody has tested that it does what you want. The program was not run.'
                : 'An AI wrote this. There is no circuit in it to check.'}
          </p>
        </div>
      </div>
      {build && <div className="list-bar">{build}</div>}
    </main>
  );
}
