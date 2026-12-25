import { useEffect, useMemo, useState } from 'react';
import type { Circuit } from '../../../core/src/circuit.ts';
import { layOut } from '../check/arrange.ts';
import { catalog } from '../data.ts';
import { copyText } from '../read/clipboard.ts';
import { examples } from '../samples.ts';
import { creditedCode, keepParts, keptParts, matches, onBoard, PARTS, shoppingOf } from './projects.ts';
import type { Match, Project } from './projects.ts';

const files = import.meta.glob('../../../projects/*.json', { eager: true, import: 'default' }) as Record<string, Omit<Project, 'id'>>;

// What the start page's examples do, as they have no words of their own.
const ABOUT: Record<string, string> = {
  'First light': 'One LED that lights. The place to start.',
  'LED blinker': 'A 555 timer blinks an LED, with no program.',
  'Two-LED flasher': 'A 555 timer lights two LEDs in turn.',
  'Arduino blink': 'The Arduino blinks an LED: the Blink sketch that comes with the Arduino program.',
};

const projects: Project[] = [
  ...examples.map((e) => ({ id: e.name, name: e.name, about: ABOUT[e.name] ?? '', circuit: e.circuit })),
  ...Object.entries(files).map(([path, p]) => ({ id: path.replace(/^.*\/|\.json$/g, ''), ...p })),
];

interface Props {
  // Opens the circuit on the Check screen.
  onCircuit: (circuit: Circuit) => void;
}

// Someone ticks the parts they have, and the projects they can make come first, with what is missing
// for the others. No AI: every circuit was drawn beforehand and passes the checks.
export function ProjectsScreen({ onCircuit }: Props) {
  const [have, setHave] = useState(keptParts);
  useEffect(() => keepParts(have), [have]);
  const list = useMemo(() => matches(projects, have), [have]);
  const toggle = (id: string) => {
    const next = new Set(have);
    if (!next.delete(id)) next.add(id);
    setHave(next);
  };
  const ready = list.filter((m) => !m.missing.length).length;
  return (
    <main className="make projects">
      <section className="panel make-panel">
        <div>
          <h1 className="title">Ready projects</h1>
          <p className="detail">Tick what you have. The projects you can make come first. No AI is used, and your list stays in this browser.</p>
        </div>
        <div className="have" role="group" aria-label="The parts you have">
          {Object.entries(PARTS).map(([id, name]) => (
            <button key={id} aria-pressed={have.has(id)} onClick={() => toggle(id)}>
              {name}
            </button>
          ))}
        </div>
        {have.size > 0 && (
          <p className="detail have-now" role="status">
            {ready ? `You can make ${ready} of ${list.length} now.` : 'You need a few more parts for each of these.'}{' '}
            <button onClick={() => setHave(new Set())}>Clear</button>
          </p>
        )}
      </section>
      <ul className="project-list">
        {list.map((m) => (
          <li key={m.project.id}>
            <ProjectCard match={m} asked={have.size > 0} onCircuit={onCircuit} />
          </li>
        ))}
      </ul>
      <p className="detail">These circuits pass the site's checks and simulation and fit a breadboard. They, and their programs, have not been tried on real boards yet.</p>
    </main>
  );
}

function ProjectCard({ match, asked, onCircuit }: { match: Match; asked: boolean; onCircuit: (circuit: Circuit) => void }) {
  const { project: p, missing } = match;
  // Picked here, it stays; until then it is the one they have.
  const [picked, setPicked] = useState<string>();
  const board = picked ?? match.board;
  const [copied, setCopied] = useState('');
  const circuit = board ? onBoard(p, board) : p.circuit;
  const open = () => onCircuit(circuit.layout ? circuit : layOut(circuit, catalog));
  return (
    <article className="panel project">
      <h2>{p.name}</h2>
      <p>{p.about}</p>
      {asked && <p className={missing.length ? 'project-needs' : 'project-ready'}>{missing.length ? `You still need: ${missing.map((id) => PARTS[id]).join(', ')}` : 'You have the parts'}</p>}
      {p.boards && (
        <label className="project-board">
          Board{' '}
          <select value={board} onChange={(e) => setPicked(e.target.value)}>
            {p.boards.map((b) => (
              <option key={b} value={b}>
                {PARTS[b]}
              </option>
            ))}
          </select>
        </label>
      )}
      <details className="fold">
        <summary>Parts{p.program ? ' and program' : ''}</summary>
        <ul>
          {shoppingOf(circuit).map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
        {p.notes?.map((n) => <p key={n}>{n}</p>)}
        {p.links?.map((l) => (
          <p key={l.url}>
            <a href={l.url} target="_blank" rel="noreferrer">
              {l.title}
            </a>
          </p>
        ))}
        {p.program && (
          <>
            <div className="make-code-head">
              <h3>{p.program.language}</h3>
              <button className="btn small" onClick={async () => setCopied((await copyText(creditedCode(p.name, p.program!))) ? 'Copied' : "Couldn't copy")}>
                {copied || 'Copy'}
              </button>
            </div>
            <pre className="make-code" tabIndex={0}>
              {p.program.code.join('\n')}
            </pre>
          </>
        )}
      </details>
      <button className="btn next" onClick={open}>
        See the circuit
      </button>
    </article>
  );
}
