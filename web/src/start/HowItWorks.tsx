import { BuildArt, CheckArt, StartArt } from './HowArt.tsx';

const STEPS = [
  { t: 'Start', d: 'Pick a ready project, describe your idea, draw a circuit, or bring a schematic as a photo or a file.', art: <StartArt /> },
  { t: 'Check', d: 'See what is wrong before anything burns, fix it, and try the circuit without any parts.', art: <CheckArt /> },
  { t: 'Build', d: 'Place one part at a time. Purple rings show where.', art: <BuildArt /> },
];

// Three cards: a drawing of the step, then the step in words. An arrow leads from card to card.
export function HowItWorks() {
  return (
    <section className="how" id="how" aria-labelledby="how-title">
      <div className="how-head">
        <h2 id="how-title">How it works</h2>
        <p>Three steps from an idea to a working circuit.</p>
      </div>
      <ol className="how-steps">
        {STEPS.map((s, i) => (
          <li key={s.t}>
            <div className="how-art">{s.art}</div>
            {i > 0 && (
              <span className="how-next" aria-hidden="true">
                <svg viewBox="0 0 20 20">
                  <path d="M4 10h11m-4.5-4.5L15 10l-4.5 4.5" />
                </svg>
              </span>
            )}
            <div className="how-text">
              <h3>
                <span className="how-n" aria-hidden="true">
                  {i + 1}
                </span>
                {s.t}
              </h3>
              <p>{s.d}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
