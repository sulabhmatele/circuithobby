import { keepParts, keptParts, PARTS } from '../projects/projects.ts';

const BOARDS = ['RPI-3B', 'RPI-4B', 'RPI-5', 'RPI-PICO', 'JETSON-ORIN-NANO', 'ARDUINO-UNO', 'ARDUINO-NANO'];

// The boards there are ready projects for. One pressed is ticked in the list of parts someone has, and
// the projects open with those for it first.
export function Boards({ onProjects }: { onProjects: () => void }) {
  const open = (id: string) => {
    keepParts(new Set([...keptParts(), id]));
    onProjects();
  };
  return (
    <div className="boards" role="group" aria-labelledby="boards-title">
      <h2 id="boards-title">What's on your desk?</h2>
      <div className="have">
        {BOARDS.map((id) => (
          <button key={id} onClick={() => open(id)}>
            {PARTS[id]}
          </button>
        ))}
        <button onClick={onProjects}>No board</button>
      </div>
    </div>
  );
}
