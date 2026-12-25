// A ready project as a card: the finished board, its name and what it does.

import { PARTS } from './projects.ts';
import type { Project } from './projects.ts';

// `missing`: what someone still needs for it, once they have said what they have.
export function ProjectCard({ project: p, missing, onOpen }: { project: Project; missing?: string[]; onOpen: () => void }) {
  return (
    <button className="project-card" onClick={onOpen}>
      <img src={`/projects/${p.id}.webp`} alt="" width={480} height={320} loading="lazy" />
      <span className="project-text">
        <strong>{p.name}</strong>
        <span>{p.about}</span>
        {missing && <em data-ready={missing.length ? undefined : ''}>{missing.length ? `Still needed: ${missing.map((id) => PARTS[id]).join(', ')}` : 'You have the parts'}</em>}
      </span>
    </button>
  );
}
