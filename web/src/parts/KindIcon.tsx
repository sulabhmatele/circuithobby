// The kinds of part, each drawn small as in a schematic or as it looks: for the parts page
// and for the list of parts to draw with.

export const ALL = 'All';
export const NEXT = 'Coming next';

const KINDS: Record<string, string> = {
  [ALL]: 'M3.5 1.6L5.4 3.5L3.5 5.4L1.6 3.5ZM8.6 1.8h3.4v3.4H8.6zM1.8 8.6h3.4V12H1.8zM8.5 10.3a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0-3.6 0',
  Basics: 'M1 9.5V7H3.5M10.5 7H13V9.5M5 4.8h4a1.5 1.5 0 0 1 1.5 1.5v1.4A1.5 1.5 0 0 1 9 9.2H5a1.5 1.5 0 0 1-1.5-1.5V6.3A1.5 1.5 0 0 1 5 4.8M6.2 4.8v4.4M8.2 4.8v4.4',
  Boards: 'M2.5 2h9a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1M4 4.3h6M5 7h4v2.8H5z',
  Modules: 'M1.5 2.5h11v6.5h-11zM5.6 5.7a1.3 1.3 0 1 0-2.6 0a1.3 1.3 0 1 0 2.6 0M11 5.7a1.3 1.3 0 1 0-2.6 0a1.3 1.3 0 1 0 2.6 0M4.5 9v3M6.2 9v3M7.8 9v3M9.5 9v3',
  Transistors: 'M3.5 8V5a3.5 3.5 0 0 1 7 0v3zM4.6 8L3.2 12.5M7 8v4.5M9.4 8l1.4 4.5',
  Displays: 'M2 3.2a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1V9a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1zM5 12.2h4M5 5h2.2v2.3H5M9.4 5v2.3',
  Timers: 'M1.2 9.5H3.5V4.5H6V9.5H8.5V4.5H11V9.5H12.8',
  'Op-amps': 'M3.5 2L11.5 7L3.5 12zM1 5h2.5M1 9h2.5M11.5 7H13M5 7h2M6 6v2',
  'Logic gates': 'M2.8 2.8q2.4 4.2 0 8.4q5.7 0 8.4-4.2q-2.7-4.2-8.4-4.2M1 5.2h2.6M1 8.8h2.6M11.2 7H13',
  'More logic': 'M4 2.5h6v9H4zM1.5 4.8H4M1.5 9.2H4M10 4.8h2.5M10 9.2h2.5M6.2 5.5h1.6v3',
  Regulators: 'M4 2h6v2.5H4zM3 4.5h8v4H3zM4.6 8.5v4M7 8.5v4M9.4 8.5v4',
  Others: 'M7 1.8L12 7L7 12.2L2 7zM5 7h.01M7 7h.01M9 7h.01',
  [NEXT]: 'M7 1.8a5.2 5.2 0 1 0 0 10.4a5.2 5.2 0 1 0 0-10.4M7 4.6v4.8M4.6 7h4.8',
};

export const Icon = ({ d }: { d: string }) => (
  <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);

export const KindIcon = ({ kind }: { kind: string }) => <Icon d={KINDS[kind] ?? KINDS.Others} />;
