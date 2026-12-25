// The site's places: a dark rail down the side of a computer's screen, and tabs under a thumb on a phone.

import type { ReactNode } from 'react';
import { Logo } from './Logo.tsx';

export type Place = 'start' | 'projects' | 'draw' | 'parts' | 'community';

const icon = { width: 24, height: 24, viewBox: '0 0 24 24', 'aria-hidden': true, fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export const PLACES: { id: Place; name: string; icon: ReactNode }[] = [
  {
    id: 'start',
    name: 'New',
    icon: (
      <svg {...icon}>
        <path d="M4 5.5h16v10.5h-8.5L7 20v-4H4zM12 8.2v5.2M9.4 10.8h5.2" />
      </svg>
    ),
  },
  {
    id: 'projects',
    name: 'Projects',
    icon: (
      <svg {...icon}>
        <rect x="3.5" y="4" width="7.2" height="7.2" rx="1.6" />
        <rect x="13.3" y="4" width="7.2" height="7.2" rx="1.6" />
        <rect x="3.5" y="13.8" width="7.2" height="7.2" rx="1.6" />
        <path d="M16.9 14.2v6.4M13.7 17.4h6.4" />
      </svg>
    ),
  },
  {
    id: 'draw',
    name: 'Draw',
    icon: (
      <svg {...icon}>
        <path d="M2.5 14h4l1.7-5 3 9.5 3-9.5 1.7 5h5.6M8 4.5h8" />
      </svg>
    ),
  },
  {
    id: 'parts',
    name: 'Parts',
    icon: (
      <svg {...icon}>
        <rect x="6.5" y="4.5" width="11" height="15" rx="1.6" />
        <path d="M3.5 8h3M3.5 12h3M3.5 16h3M17.5 8h3M17.5 12h3M17.5 16h3M10.6 4.8a1.4 1.4 0 0 0 2.8 0" />
      </svg>
    ),
  },
  {
    id: 'community',
    name: 'Community',
    icon: (
      <svg {...icon}>
        <circle cx="9" cy="8.5" r="3.2" />
        <path d="M3 19.5c.4-3.6 2.8-5.4 6-5.4s5.6 1.8 6 5.4M15.6 5.7a3 3 0 0 1 0 5.6M17.6 14.7c2 .7 3.2 2.3 3.4 4.800" />
      </svg>
    ),
  },
];

interface Props {
  at?: Place;
  onOpen: (place: Place) => void;
}

const Links = ({ at, onOpen }: Props) =>
  PLACES.map((p) => (
    <button key={p.id} aria-current={at === p.id ? 'page' : undefined} onClick={() => onOpen(p.id)}>
      {p.icon}
      <span>{p.name}</span>
    </button>
  ));

export function Rail({ at, onOpen }: Props) {
  return (
    <aside className="rail">
      <button className="rail-mark" onClick={() => onOpen('start')} aria-label="CircuitHobbyHub, start page">
        <Logo size={40} />
      </button>
      <nav aria-label="Pages">
        <Links at={at} onOpen={onOpen} />
      </nav>
    </aside>
  );
}

export function Tabs({ at, onOpen }: Props) {
  return (
    <nav className="tabs" aria-label="Pages">
      <Links at={at} onOpen={onOpen} />
    </nav>
  );
}
