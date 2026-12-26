import { useEffect, useMemo, useState } from 'react';
import { projects } from './all.ts';
import { KITS } from './kits.ts';
import type { Kit } from './kits.ts';
import { ProjectCard } from './ProjectCard.tsx';
import { keepParts, keptParts, matches, PARTS } from './projects.ts';
import type { Project } from './projects.ts';

interface Props {
  // Opens its shopping list. `board`: the one of its boards to build it with.
  onProject: (project: Project, board?: string) => void;
}

// Someone ticks the parts they have, and the projects they can make come first, with what is missing
// for the others. No AI: every circuit was drawn beforehand and passes the checks.
export function ProjectsScreen({ onProject }: Props) {
  const [have, setHave] = useState(keptParts);
  useEffect(() => keepParts(have), [have]);
  const list = useMemo(() => matches(projects, have), [have]);
  const toggle = (id: string) => {
    const next = new Set(have);
    if (!next.delete(id)) next.add(id);
    setHave(next);
  };
  // One kit at a time: another takes the place of its parts.
  const [kit, setKit] = useState<Kit>();
  const toggleKit = (next: Kit) => {
    const rest = [...have].filter((id) => !kit?.parts.includes(id));
    setKit(next === kit ? undefined : next);
    setHave(new Set(next === kit ? rest : [...rest, ...next.parts]));
  };
  const ready = list.filter((m) => !m.missing.length).length;
  return (
    <main className="page-in">
      <header className="page-head">
        <h1>Ready projects</h1>
        <p>Tick what you have, and the projects you can make come first.</p>
      </header>
      <div className="kits">
        <h2>Do you have one of these kits?</h2>
        <div className="have" role="group" aria-label="Starter kits">
          {KITS.map((k) => (
            <button key={k.id} aria-pressed={k === kit} onClick={() => toggleKit(k)}>
              {k.name}
            </button>
          ))}
        </div>
        {kit && (
          <p>
            Its parts are ticked below. {kit.add} Kits change, so check yours on{' '}
            <a href={kit.url} target="_blank" rel="noopener noreferrer">
              the maker’s page
            </a>
            . CircuitHobbyHub has no connection to the maker.
          </p>
        )}
      </div>
      <div className="have" role="group" aria-label="The parts you have">
        {Object.entries(PARTS).map(([id, name]) => (
          <button key={id} aria-pressed={have.has(id)} onClick={() => toggle(id)}>
            {name}
          </button>
        ))}
      </div>
      {have.size > 0 && (
        <p className="have-now" role="status">
          {ready ? `You can make ${ready} of ${list.length} now.` : 'You need a few more parts for each of these.'} <button onClick={() => (setHave(new Set()), setKit(undefined))}>Clear</button>
        </p>
      )}
      <ul className="project-grid">
        {list.map((m) => (
          <li key={m.project.id}>
            <ProjectCard project={m.project} missing={have.size ? m.missing : undefined} onOpen={() => onProject(m.project, m.board)} />
          </li>
        ))}
      </ul>
    </main>
  );
}
