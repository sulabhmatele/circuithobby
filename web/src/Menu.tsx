// While a circuit is checked or built on a phone, the board has the whole screen: the pages, and sharing
// what is on it, are behind this one button.

import { Suspense, useRef } from 'react';
import type { Circuit } from '../../core/src/circuit.ts';
import { SOURCE_URL, TO_GITHUB } from './Footer.tsx';
import { GitHubMark } from './GitHubStar.tsx';
import { Logo } from './Logo.tsx';
import { lazily } from './lazily.ts';
import { PLACES } from './Nav.tsx';
import type { Place } from './Nav.tsx';
import { ThemeItem } from './ThemeButton.tsx';

// Sharing is offered while a circuit is checked or built, and loads with it.
const ShareItem = lazily(() => import('./ShareButton.tsx').then((m) => m.ShareItem));

interface Props {
  // The page on screen, if it is one of these.
  at?: Place;
  // The circuit on screen, while it is checked or built and can be shared; and whether it can be posted
  // to the community from there.
  sharing?: { circuit: Circuit; community: boolean };
  onOpen: (place: Place) => void;
}

export function Menu({ at, sharing, onOpen }: Props) {
  const drawer = useRef<HTMLDialogElement>(null);
  const close = () => drawer.current?.close();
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
            {sharing && (
              <Suspense fallback={null}>
                <ShareItem circuit={sharing.circuit} community={sharing.community} />
              </Suspense>
            )}
            {PLACES.map((p) => (
              <button
                key={p.id}
                className="menu-item"
                aria-current={at === p.id ? 'page' : undefined}
                onClick={() => {
                  close();
                  onOpen(p.id);
                }}
              >
                <span className="nav-dot">{p.icon}</span>
                <span>{p.name}</span>
              </button>
            ))}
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
