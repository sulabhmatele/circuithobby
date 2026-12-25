// On a phone the pages are behind one button in the top bar, on every screen. What is needed all
// the time while checking or building stays where it is used, not in here.

import { Suspense, useRef } from 'react';
import type { ReactNode } from 'react';
import type { Circuit } from '../../core/src/circuit.ts';
import { SOURCE_URL, TO_GITHUB } from './Footer.tsx';
import { GitHubMark } from './GitHubStar.tsx';
import { Logo } from './Logo.tsx';
import { lazily } from './lazily.ts';
import { ThemeItem } from './ThemeButton.tsx';

// Sharing is offered while a circuit is checked or built, and loads with it.
const ShareItem = lazily(() => import('./ShareButton.tsx').then((m) => m.ShareItem));

const icon = { width: 14, height: 14, viewBox: '0 0 14 14', 'aria-hidden': true, fill: 'none', stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export const HowIcon = () => (
  <svg {...icon} strokeWidth="1.8">
    <circle cx="7" cy="7" r="5.4" />
    <path d="M5.7 4.6L9.4 7l-3.7 2.4z" />
  </svg>
);

export const PartsIcon = () => (
  <svg {...icon} strokeWidth="1.5">
    <path d="M4.2 8.6V5a2.8 2.8 0 0 1 5.6 0v3.6M2.8 8.6h8.4M5.4 8.6v4M8.6 8.6v2.6" />
  </svg>
);

export const CommunityIcon = () => (
  <svg {...icon} strokeWidth="1.5">
    <circle cx="7" cy="3.2" r="1.8" />
    <circle cx="2.9" cy="10.6" r="1.8" />
    <circle cx="11.1" cy="10.6" r="1.8" />
    <path d="M6.1 4.9L3.8 9M7.9 4.9l2.3 4.1M4.7 10.6h4.6" />
  </svg>
);

const NewIcon = () => (
  <svg {...icon} strokeWidth="1.8">
    <path d="M7 2.2v9.6M2.2 7h9.6" />
  </svg>
);

export const DrawIcon = () => (
  <svg {...icon} strokeWidth="1.6">
    <path d="M1.5 9.5h2l1-3.5 2 6 2-6 1 3.5h3" />
    <path d="M4.5 2.5h5" />
  </svg>
);

export const ProjectsIcon = () => (
  <svg {...icon} strokeWidth="1.6">
    <path d="M7 1.8L12.4 4.6 7 7.4 1.6 4.6zM1.6 7.4L7 10.2l5.4-2.8M1.6 10L7 12.8 12.4 10" />
  </svg>
);

export const MakeIcon = () => (
  <svg {...icon} strokeWidth="1.6">
    <path d="M6 2.2L7.3 5.7 10.8 7 7.3 8.3 6 11.8 4.7 8.3 1.2 7l3.5-1.3zM11.2 1.6v2.8M9.8 3h2.8" />
  </svg>
);

const BackIcon = () => (
  <svg {...icon} strokeWidth="1.8">
    <path d="M11.5 7h-9m3.7-3.7L2.5 7l3.7 3.7" />
  </svg>
);

interface Props {
  // The page on screen, if it is one of these.
  at?: 'start' | 'projects' | 'make' | 'draw' | 'parts' | 'community';
  // The circuit being worked on, while another page is open.
  circuit?: string;
  // The circuit on screen, while it is checked or built and can be shared; and whether it can be posted
  // to the community from there.
  sharing?: { circuit: Circuit; community: boolean };
  onCircuit: () => void;
  onNew: () => void;
  onProjects: () => void;
  onMake: () => void;
  onDraw: () => void;
  onHow: () => void;
  onParts: () => void;
  onCommunity: () => void;
}

export function Menu({ at, circuit, sharing, onCircuit, onNew, onProjects, onMake, onDraw, onHow, onParts, onCommunity }: Props) {
  const drawer = useRef<HTMLDialogElement>(null);
  const close = () => drawer.current?.close();
  const item = (mark: ReactNode, text: ReactNode, open: () => void, current = false) => (
    <button
      className="menu-item"
      aria-current={current ? 'page' : undefined}
      onClick={() => {
        close();
        open();
      }}
    >
      <span className="nav-dot">{mark}</span>
      <span>{text}</span>
    </button>
  );
  return (
    <>
      <button className="menu-button" aria-label="Menu" aria-haspopup="dialog" onClick={() => drawer.current?.showModal()}>
        <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M3 5.5h16M3 11h16M3 16.5h16" />
        </svg>
      </button>
      {/* A tap beside it closes it, and so do Escape and a phone's own back button. */}
      <dialog className="menu" ref={drawer} aria-label="Menu" onClick={(e) => e.target === e.currentTarget && close()}>
        <div className="menu-inside">
          <div className="menu-head">
            <Logo />
            <span className="wordmark">CircuitHobbyHub</span>
            <button className="menu-close" aria-label="Close the menu" onClick={close}>
              <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M5 5l10 10M15 5L5 15" />
              </svg>
            </button>
          </div>
          <nav className="menu-list" aria-label="Pages">
            {circuit !== undefined &&
              item(
                <BackIcon />,
                <>
                  Back to your circuit
                  <small>{circuit}</small>
                </>,
                onCircuit,
              )}
            {sharing && (
              <Suspense fallback={null}>
                <ShareItem circuit={sharing.circuit} community={sharing.community} />
              </Suspense>
            )}
            {item(<NewIcon />, 'New schematic', onNew, at === 'start')}
            {item(<ProjectsIcon />, 'Ready projects', onProjects, at === 'projects')}
            {item(<MakeIcon />, 'Describe a project (AI)', onMake, at === 'make')}
            {item(<DrawIcon />, 'Draw a circuit', onDraw, at === 'draw')}
            {item(<HowIcon />, 'How it works', onHow)}
            {item(<PartsIcon />, 'Parts', onParts, at === 'parts')}
            {item(<CommunityIcon />, 'Community', onCommunity, at === 'community')}
          </nav>
          <div className="menu-list menu-end">
            <ThemeItem />
            <a className="menu-item" href={SOURCE_URL} {...TO_GITHUB} onClick={close}>
              <span className="nav-dot">
                <GitHubMark size={15} />
              </span>
              <span>Star on GitHub</span>
            </a>
          </div>
        </div>
      </dialog>
    </>
  );
}
