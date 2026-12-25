import { useRef } from 'react';
import { SCHEMATIC_FILES } from '../../../core/src/files.ts';

interface Props {
  onFiles: (files: File[]) => void;
  onDraw: () => void;
  onMake: () => void;
  onProjects: () => void;
}

// The two ways to use the site. Without AI is all of it but reading a photo and designing a circuit
// from words, and needs no key, no account and no server.
export function Modes({ onFiles, onDraw, onMake, onProjects }: Props) {
  const file = useRef<HTMLInputElement>(null);
  const photo = useRef<HTMLInputElement>(null);
  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])];
    e.target.value = '';
    if (files.length) onFiles(files);
  };
  return (
    <div className="modes">
      <section className="mode" aria-labelledby="mode-plain">
        <h2 id="mode-plain">Without AI</h2>
        <p>Pick a project that fits your parts, or draw your own. It is checked, simulated and laid out in your browser. No key needed.</p>
        <div className="mode-go">
          <button className="btn next" onClick={onProjects}>
            Ready projects
          </button>
          <button className="btn" onClick={onDraw}>
            Draw a circuit
          </button>
          <button className="btn" onClick={() => file.current?.click()}>
            Open a file
          </button>
        </div>
      </section>
      <section className="mode" aria-labelledby="mode-ai">
        <h2 id="mode-ai">With AI</h2>
        <p>Say what you want to make and what you have, or take a photo of a schematic. It then goes through the same checks. Works with your own key from any AI provider, kept only in your browser.</p>
        <div className="mode-go">
          <button className="btn next" onClick={onMake}>
            Describe a project
          </button>
          <button className="btn" onClick={() => photo.current?.click()}>
            Read a photo
          </button>
        </div>
      </section>
      <input ref={file} type="file" accept={SCHEMATIC_FILES.join(',')} multiple hidden onChange={pick} />
      <input ref={photo} type="file" accept="image/*" hidden onChange={pick} />
    </div>
  );
}
