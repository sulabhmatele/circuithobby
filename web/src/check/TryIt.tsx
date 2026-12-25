import { useMemo, useState } from 'react';
import type { Circuit } from '../../../core/src/circuit.ts';
import { expected } from '../../../core/src/expect.ts';
import { said, simulate } from '../../../core/src/simulate.ts';
import type { Choices, Control, PartReading } from '../../../core/src/simulate.ts';
import { listed } from '../../../core/src/naming.ts';
import { catalog } from '../data.ts';

// More pins than this on one wire are only counted.
const MOST_PINS = 4;
const pinsOf = (pins: string[]) => {
  const shown = pins.slice(0, MOST_PINS).map((p) => p.replace('.', ' '));
  return shown.join(', ') + (pins.length > MOST_PINS ? ` and ${pins.length - MOST_PINS} more` : '');
};

const LIT = { off: 'Off', dim: 'Dim', lit: 'Lit', 'too much': 'Too bright' } as const;
const doing = (p: PartReading) => (p.lit ? LIT[p.lit] : p.on === undefined ? '' : p.on ? 'On' : 'Off');

// The circuit switched on without building it: press its buttons, set its pins, and read every wire as
// a meter would. It is worked out in the browser, without AI (core/src/simulate.ts).
export function TryIt({ circuit }: { circuit: Circuit }) {
  const [open, setOpen] = useState(false);
  return (
    <details className="try-it" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Try it: voltages and currents</summary>
      {open && <Readings circuit={circuit} />}
    </details>
  );
}

function Readings({ circuit }: { circuit: Circuit }) {
  const [chosen, setChosen] = useState<Choices>({});
  const now = useMemo(() => {
    try {
      return simulate(circuit, catalog, chosen);
    } catch (e) {
      console.error(e);
      return undefined;
    }
  }, [circuit, chosen]);
  const does = useMemo(() => expected(circuit).sentences, [circuit]);

  if (!now) return <p className="try-it-in">This one can't be worked out. It needs a supply with a voltage, and a ground.</p>;
  const choose = (control: Control, value: string) => setChosen({ ...chosen, [control.id]: value });
  const pinsOn = (net: string) => circuit.nets.find((n) => n.name === net)?.pins ?? [];
  return (
    <div className="try-it-in">
      {does.length > 0 && <p>{does.join(' ')}</p>}
      {now.controls.length > 0 && (
        <section>
          <h3>Change something</h3>
          {now.controls.map((c) => (
            <div key={c.id} className="try-row">
              <span id={`try-${c.id}`}>{c.label}</span>
              {c.options.length > 3 ? (
                <select aria-labelledby={`try-${c.id}`} value={c.value} onChange={(e) => choose(c, e.target.value)}>
                  {c.options.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="try-pick" role="group" aria-labelledby={`try-${c.id}`}>
                  {c.options.map((o) => (
                    <button key={o.value} aria-pressed={o.value === c.value} onClick={() => choose(c, o.value)}>
                      {o.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </section>
      )}
      <div role="status">
        {now.findings.map((f) => (
          <p key={f.message} className="field-error">
            {f.message}
          </p>
        ))}
      </div>
      {now.parts.length > 0 && (
        <table>
          <thead>
            <tr>
              <th scope="col">Part</th>
              <th scope="col">Voltage</th>
              <th scope="col">Current</th>
              <th scope="col">Heat</th>
            </tr>
          </thead>
          <tbody>
            {now.parts.map((p) => (
              <tr key={p.ref}>
                <th scope="row">
                  {p.ref}{' '}
                  <span className="try-lit" data-lit={p.lit}>
                    {doing(p)}
                  </span>
                </th>
                <td>{said(Math.abs(p.volts))} V</td>
                <td>{said(Math.abs(p.milliamps))} mA</td>
                <td>{p.watts < 0.1 ? `${said(p.watts * 1000)} mW` : `${said(p.watts)} W`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <table>
        <thead>
          <tr>
            <th scope="col">Wire, by the legs on it</th>
            <th scope="col">To ground</th>
          </tr>
        </thead>
        <tbody>
          {now.wires
            .filter((w) => pinsOn(w.net).length > 0)
            .map((w) => (
              <tr key={w.net}>
                <th scope="row">{pinsOf(pinsOn(w.net))}</th>
                {w.volts !== undefined ? <td>{said(w.volts)} V</td> : <td className="none">{w.why === 'floating' ? 'Joined to nothing' : 'Not known'}</td>}
              </tr>
            ))}
        </tbody>
      </table>
      {now.left.length > 0 && <p>Not worked out: {listed(now.left)}. Wires they act on read "Not known".</p>}
      <p className="detail">Worked out for typical parts once everything has settled, so yours will read a little differently. It doesn't run a board's program: set the pins yourself.</p>
    </div>
  );
}
