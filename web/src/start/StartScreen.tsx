import type { Circuit } from '../../../core/src/circuit.ts';
import { examples } from '../samples.ts';
import { Footer } from '../Footer.tsx';
import { GitHubStar } from '../GitHubStar.tsx';
import { Boards } from './Boards.tsx';
import { HowItWorks } from './HowItWorks.tsx';
import { LedProject } from './LedProject.tsx';
import { Modes } from './Modes.tsx';
import { SchematicDrop } from './SchematicDrop.tsx';

interface Props {
  onExample: (circuit: Circuit) => void;
  // Goes straight to the 3D build.
  onBuildExample: (circuit: Circuit) => void;
  onFiles: (files: File[]) => void;
  onDraw: () => void;
  onMake: () => void;
  onProjects: () => void;
  onHow: () => void;
  onParts: () => void;
  imageError: string;
}

// The first screen: what it is for, beside the simplest project there is, played step by step. Under it,
// everything someone can start from: their parts and board, their words, or a schematic they have.
export function StartScreen({ onExample, onBuildExample, onFiles, onDraw, onMake, onProjects, onHow, onParts, imageError }: Props) {
  const first = examples[0].circuit;
  return (
    <main className="start">
      <section className="hero">
        <div className="hero-say">
          <h1>
            <span>Got parts?</span> <span>Make something.</span>
          </h1>
          <p>Pick a project for the board on your desk, describe your own idea, or draw a circuit. It is checked, tried out and built with you, step by step.</p>
          <div className="hero-go">
            <button className="btn next" onClick={onProjects}>
              Find a project
            </button>
            <GitHubStar />
          </div>
          <Boards onProjects={onProjects} />
        </div>
        <LedProject onBuild={() => onBuildExample(first)} />
      </section>
      <section className="start-ways" aria-labelledby="ways-title">
        <div className="how-head">
          <h2 id="ways-title">Start your way</h2>
          <p>With AI or without. Both go through the same checks.</p>
        </div>
        <Modes onFiles={onFiles} onDraw={onDraw} onMake={onMake} onProjects={onProjects} />
        <SchematicDrop onFiles={onFiles} onDraw={onDraw} error={imageError} />
      </section>
      <HowItWorks />
      <Footer onExample={() => onExample(first)} onDraw={onDraw} onHow={onHow} onParts={onParts} />
    </main>
  );
}
