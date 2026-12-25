import { useEffect, useMemo, useState } from 'react';
import { projects } from './all.ts';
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
  const ready = list.filter((m) => !m.missing.length).length;
  return (
    <main className="page-in">
      <header className="page-head">
        <h1>Ready projects</h1>
        <p>Tick what you have, and the projects you can make come first.</p>
      </header>
      <div className="have" role="group" aria-label="The parts you have">
        {Object.entries(PARTS).map(([id, name]) => (
          <button key={id} aria-pressed={have.has(id)} onClick={() => toggle(id)}>
            {name}
          </button>
        ))}
      </div>
      {have.size > 0 && (
        <p className="have-now" role="status">
          {ready ? `You can make ${ready} of ${list.length} now.` : 'You need a few more parts for each of these.'} <button onClick={() => setHave(new Set())}>Clear</button>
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
