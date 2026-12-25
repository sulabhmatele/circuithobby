// The drawings of "How it works": what someone starts from, what the check says, and a part going in.

export function StartArt() {
  return (
    <svg viewBox="0 0 280 150" className="how-draw" role="img" aria-label="A list of parts with some ticked, and an idea in words">
      <rect x={34} y={16} width={104} height={118} rx={12} className="hd-card" />
      {[
        [38, true, 52],
        [62, true, 38],
        [86, false, 46],
        [110, true, 30],
      ].map(([y, on, w]) => (
        <g key={Number(y)} transform={`translate(48 ${y})`}>
          <rect y={-8} width={16} height={16} rx={5} className={on ? 'hd-on' : 'hd-off'} />
          {on && <path d="M4 0l3 3 5-6" className="hd-tick" />}
          <rect x={24} y={-3} width={Number(w)} height={6} rx={3} className="hd-text" />
        </g>
      ))}
      <path d="M164 30H238a12 12 0 0 1 12 12V74a12 12 0 0 1-12 12H190L172 102V86H164a12 12 0 0 1-12-12V42a12 12 0 0 1 12-12Z" className="hd-purple" />
      <path d="M168 48H232M168 60H216" className="hd-said" />
      <circle cx={226} cy={114} r={15} className="hd-amber" />
      <path d="M220 134h12M222 140h8" className="hd-line" />
    </svg>
  );
}

export function CheckArt() {
  return (
    <svg viewBox="0 0 280 150" className="how-draw" role="img" aria-label="A meter reads the current of an LED, and a missing resistor is pointed out">
      <rect x={30} y={14} width={104} height={122} rx={14} className="hd-purple" />
      <rect x={42} y={26} width={80} height={36} rx={7} className="hd-screen" />
      <text x={114} y={51} className="hd-read">
        8.8 mA
      </text>
      <circle cx={82} cy={98} r={24} className="hd-dial" />
      <path d="M82 98L95 82" className="hd-hand" />
      {[-150, -120, -90, -60, -30].map((a) => (
        <circle key={a} cx={82 + 31 * Math.cos((a * Math.PI) / 180)} cy={98 + 31 * Math.sin((a * Math.PI) / 180)} r={2} className="hd-dot" />
      ))}
      <rect x={152} y={26} width={104} height={42} rx={11} className="hd-card" />
      <circle cx={172} cy={47} r={10} className="hd-on" />
      <path d="M167.500 47l3.200 3.200 5.600-6.400" className="hd-tick" />
      <rect x={190} y={39} width={52} height={6} rx={3} className="hd-text" />
      <rect x={190} y={50} width={34} height={6} rx={3} className="hd-text" />
      <rect x={152} y={80} width={104} height={42} rx={11} className="hd-card" />
      <path d="M172 90l11 20h-22Z" className="hd-amber" />
      <path d="M172 97v6M172 106.500v.1" className="hd-bang" />
      <rect x={190} y={93} width={44} height={6} rx={3} className="hd-text" />
      <rect x={190} y={104} width={56} height={6} rx={3} className="hd-text" />
    </svg>
  );
}

export function BuildArt() {
  return (
    <svg viewBox="0 0 280 150" className="how-draw" role="img" aria-label="An LED goes into two ringed holes of a breadboard">
      <rect x={30} y={66} width={220} height={70} rx={12} className="hd-card" />
      {[84, 101, 118].flatMap((y) => Array.from({ length: 11 }, (_, i) => <rect key={`${y}-${i}`} x={46 + i * 18} y={y - 3} width={6} height={6} rx={1.5} className="hd-hole" />))}
      <path d="M67 84C67 44 121 44 121 84" className="hd-wire" />
      <circle cx={157} cy={101} r={9} className="hd-ring" />
      <circle cx={175} cy={101} r={9} className="hd-ring" />
      <g className="hd-drop">
        <path d="M157 82V62M175 78V62" className="hd-line" />
        <path d="M150 62V38a16 16 0 0 1 32 0V62Z" className="hd-amber" />
        <rect x={146} y={58} width={40} height={7} rx={3} className="hd-amber" />
      </g>
      <path d="M207 30V56M200 49L207 56L214 49" className="hd-arrow" />
    </svg>
  );
}
