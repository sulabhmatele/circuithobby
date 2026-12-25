// The start page's own drawing of a breadboard: seen from above and a little from the front, so that
// parts stand up from it. `step` is how far the LED project is (first-led.ts): 0 has the board alone.

const HOLE = 30;
const x = (col: number) => 50 + col * HOLE;
const ROWS: Record<string, number> = { '+': 46, '-': 68, a: 112, b: 137, c: 162, d: 187, e: 212, f: 262, g: 287, h: 312 };
const COLS = Array.from({ length: 14 }, (_, i) => i + 1);

// The two jumper wires, on from a6 to the blue rail and from the red rail to a9.
const GROUND = `C${x(6) + 30} ${ROWS.a - 34} ${x(6) + 26} ${ROWS['-'] - 40} ${x(6)} ${ROWS['-']}`;
const PLUS = `C${x(9) + 32} ${ROWS['+'] - 40} ${x(9) + 36} ${ROWS.a - 34} ${x(9)} ${ROWS.a}`;

const Ring = ({ col, row }: { col: number; row: string }) => <circle className="led-ring" cx={x(col)} cy={ROWS[row]} r={10} />;

function Resistor() {
  return (
    <>
      <path d="M-60 0V-20Q-60 -26 -54 -26H54Q60 -26 60 -20V0" className="led-leg" />
      <path d="M-30 -36a9 9 0 0 1 9 -2h42a9 9 0 0 1 9 2q6 2 6 10t-6 10a9 9 0 0 1 -9 2h-42a9 9 0 0 1 -9 -2q-6 -2 -6 -10t6 -10Z" fill="#ecd3a2" />
      {[
        [-26, '#f28c28'],
        [-13, '#f28c28'],
        [0, '#7a4a1e'],
        [20, '#c9a43a'],
      ].map(([at, colour]) => (
        <rect key={at} x={Number(at)} y={-38} width={6} height={24} fill={String(colour)} />
      ))}
    </>
  );
}

function Led({ lit = false }: { lit?: boolean }) {
  return (
    <>
      <path d="M-15 0V-22L-8 -34V-46M15 0V-22L8 -34V-46" className="led-leg" />
      <path d="M-20 -44V-68a20 20 0 0 1 40 0V-44Z" fill={lit ? '#7dff9b' : '#3fa35c'} />
      <rect x={-24} y={-48} width={48} height={8} rx={3} fill={lit ? '#5fe880' : '#2f8248'} />
      <path d="M-11 -66a11 11 0 0 1 8 -11" className="led-shine" />
    </>
  );
}

export function LedArt({ step }: { step: number }) {
  const lit = step === 5;
  return (
    <svg viewBox="0 0 520 408" className="led-art" aria-hidden="true">
      <defs>
        <radialGradient id="led-glow">
          <stop offset="0" stopColor="#8dffa6" stopOpacity="0.95" />
          <stop offset="0.45" stopColor="#5fe880" stopOpacity="0.35" />
          <stop offset="1" stopColor="#5fe880" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x={28} y={24} width={464} height={318} rx={16} fill="#17103a" opacity={0.45} />
      <rect x={28} y={16} width={464} height={318} rx={16} fill="#d9d4ea" />
      <rect x={28} y={16} width={464} height={308} rx={16} fill="#f7f5fd" />
      <path d="M52 32H468" stroke="#e0443e" strokeWidth={3} strokeLinecap="round" />
      <path d="M52 83H468" stroke="#3a6fd8" strokeWidth={3} strokeLinecap="round" />
      <rect x={28} y={228} width={464} height={18} fill="#e4dff2" />
      {/* The columns whose holes the circuit uses: joined inside the board. */}
      {step >= 1 && step < 5 && [5, 9].map((c) => <rect key={c} className="led-strip" x={x(c) - 10} y={ROWS.a - 10} width={20} height={ROWS.e - ROWS.a + 20} rx={10} />)}
      {step >= 2 && step < 5 && <rect className="led-strip" x={x(6) - 10} y={ROWS.a - 10} width={20} height={ROWS.e - ROWS.a + 20} rx={10} />}
      {COLS.map((c) => (
        <g key={c}>
          {Object.values(ROWS).map((y) => (
            <rect key={y} x={x(c) - 4} y={y - 4} width={8} height={8} rx={2} fill="#6a6384" />
          ))}
          {(c === 1 || c % 5 === 0) && (
            <text x={x(c)} y={99} className="led-mark">
              {c}
            </text>
          )}
        </g>
      ))}
      {['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((r) => (
        <text key={r} x={52} y={ROWS[r] + 4} className="led-mark">
          {r}
        </text>
      ))}

      {step === 1 && [<Ring key="1" col={5} row="b" />, <Ring key="2" col={9} row="b" />]}
      {step === 2 && [<Ring key="1" col={5} row="e" />, <Ring key="2" col={6} row="e" />]}
      {step === 3 && [<Ring key="1" col={6} row="a" />, <Ring key="2" col={6} row="-" />]}
      {step === 4 && [<Ring key="1" col={9} row="a" />, <Ring key="2" col={9} row="+" />]}

      {step >= 3 && (
        <g className={step === 3 ? 'led-new' : undefined}>
          <path d={`M${x(6)} ${ROWS.a}${GROUND}`} className="led-wire" stroke="#26223a" />
        </g>
      )}
      {step >= 4 && (
        <g className={step === 4 ? 'led-new' : undefined}>
          <path d={`M${x(9)} ${ROWS['+']}${PLUS}`} className="led-wire" stroke="#e0443e" />
        </g>
      )}
      {lit && <circle className="led-glow" cx={x(5.5)} cy={ROWS.e - 62} r={92} fill="url(#led-glow)" />}
      {step >= 1 && (
        <g transform={`translate(${x(7)} ${ROWS.b})`}>
          <g className={step === 1 ? 'led-new' : undefined}>
            <Resistor />
          </g>
        </g>
      )}
      {step >= 2 && (
        <g transform={`translate(${x(5.5)} ${ROWS.e})`}>
          <g className={step === 2 ? 'led-new' : undefined}>
            <Led lit={lit} />
          </g>
        </g>
      )}
      {lit && (
        <g className="led-new">
          <path d={`M${x(10)} ${ROWS['+']}V0`} className="led-wire" stroke="#e0443e" />
          <path d={`M${x(13)} ${ROWS['-']}V0`} className="led-wire" stroke="#26223a" />
          {[
            [10, '5 V'],
            [13, 'GND'],
          ].map(([c, name]) => (
            <g key={name} transform={`translate(${x(Number(c))} 12)`}>
              <rect x={-24} y={-11} width={48} height={22} rx={7} fill="#17103a" />
              <text y={5} className="led-lead">
                {name}
              </text>
            </g>
          ))}
          {/* The way the current goes: down from 5 V, through the resistor and the LED, back to ground. */}
          <path
            className="led-flow"
            d={`M${x(10)} ${ROWS['+']}H${x(9)}${PLUS}V${ROWS.b}V${ROWS.b - 26}H${x(5)}V${ROWS.e - 22}L${x(5.5) - 8} ${ROWS.e - 34}V${ROWS.e - 60}H${x(5.5) + 8}V${ROWS.e - 34}L${x(6)} ${ROWS.e - 22}V${ROWS.a}${GROUND}H${x(13)}`}
          />
        </g>
      )}

      {/* What is still to go in, on the mat in front of the board. */}
      {step < 1 && (
        <g transform="translate(150 404)">
          <Resistor />
        </g>
      )}
      {step < 2 && (
        <g transform="translate(258 402) scale(0.62)">
          <Led />
        </g>
      )}
      {lit ? (
        <text x={260} y={384} className="led-meter">
          about 9 mA through the LED
        </text>
      ) : (
        <g transform="translate(466 377)">
          <rect x={-26} y={-19} width={52} height={38} rx={9} fill="#17103a" />
          <text y={5} className="led-lead">
            5 V
          </text>
        </g>
      )}
      {step < 3 && <path d="M302 390q26 -36 52 0" className="led-wire" stroke="#0f0b22" />}
      {step < 4 && <path d="M372 390q26 -36 52 0" className="led-wire" stroke="#e0443e" />}
    </svg>
  );
}
