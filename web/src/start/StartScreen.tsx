import { useRef } from 'react';
import type { Plan } from '../../../server/protocol.ts';
import { Footer } from '../Footer.tsx';
import { useAi } from '../keys/ready.ts';
import { MakeScreen } from '../make/MakeScreen.tsx';
import { projects } from '../projects/all.ts';
import { ProjectCard } from '../projects/ProjectCard.tsx';
import type { Project } from '../projects/projects.ts';
import { ConnectFirst } from './ConnectFirst.tsx';
import { Demo } from './Demo.tsx';
import { SchematicDrop } from './SchematicDrop.tsx';
import { TasteBox } from './Taste.tsx';

interface Props {
  onPlan: (plan: Plan) => void;
  onProject: (project: Project) => void;
  onProjects: () => void;
  onFiles: (files: File[]) => void;
  onDraw: () => void;
  onParts: () => void;
  imageError: string;
}

// Shown here, one of each kind; the rest are a page further.
const SHOWN = ['first-light', 'pi-traffic-light', 'night-light', 'arduino-thermometer', 'pico-dimmer', 'pi-reaction-game'];

// The first screen: connect an AI beside an example of how it helps, or, with one, say what you want to make. Under it, projects that need no AI, and a way in for a
// circuit someone already has.
export function StartScreen({ onPlan, onProject, onProjects, onFiles, onDraw, onParts, imageError }: Props) {
  const shown = SHOWN.flatMap((id) => projects.find((p) => p.id === id) ?? []);
  const { ready, site } = useAi();
  const readyOnes = useRef<HTMLElement>(null);
  return (
    <main className="home">
      <section className="home-top">
        <div className="home-say">
          <h1>Say it. Shop for it. Build it.</h1>
          <p>Describe a gadget in your own words. You get a shopping list, then a 3D guide that shows where every part and wire goes.</p>
          {ready === 'none' ? (
            <>
              <ConnectFirst onReady={() => readyOnes.current?.scrollIntoView({ behavior: 'smooth' })} />
              {site?.taste && <TasteBox projects={projects} onProject={onProject} />}
            </>
          ) : (
            <img src="/projects/night-light.webp" alt="A finished night light on a breadboard, as the 3D guide shows it" width={960} height={640} />
          )}
        </div>
        {ready === 'none' ? <Demo /> : ready === 'asking' ? <div className="connect-wait" aria-busy="true" /> : <MakeScreen onPlan={onPlan} />}
      </section>
      <section ref={readyOnes} className="home-part" aria-labelledby="ready-title">
        <div className="home-head">
          <h2 id="ready-title">Or build one of these</h2>
          <button onClick={onProjects}>All {projects.length} projects</button>
        </div>
        <ul className="project-grid">
          {shown.map((p) => (
            <li key={p.id}>
              <ProjectCard project={p} onOpen={() => onProject(p)} />
            </li>
          ))}
        </ul>
      </section>
      <section className="home-part" aria-labelledby="own-title">
        <div className="home-head">
          <h2 id="own-title">Already have a circuit?</h2>
        </div>
        <SchematicDrop onFiles={onFiles} onDraw={onDraw} error={imageError} />
      </section>
      <Footer onProjects={onProjects} onDraw={onDraw} onParts={onParts} />
    </main>
  );
}
