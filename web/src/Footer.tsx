import { Logo } from './Logo.tsx';
import { MAKER, ORIGINAL, SOURCE_URL } from './repo.ts';

export { SOURCE_URL };

// Our own pages on GitHub open in a new tab and are told only that the visit came from
// this site (its name, never the page or a circuit), so the repository's traffic page can
// count visits from CircuitHobbyHub. Links to anyone else's site send nothing.
export const TO_GITHUB = { target: '_blank', rel: 'noopener', referrerPolicy: 'origin' } as const;

// A link to our GitHub pages, with a small arrow saying that it leaves the site.
function Away({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} {...TO_GITHUB}>
      {children}
      <svg className="foot-away" viewBox="0 0 12 12" aria-hidden="true">
        <path d="M4.5 2.5h5v5M9.5 2.5l-7 7" />
      </svg>
    </a>
  );
}

// Brand and links on top, then who made it, what it is based on and its license. The license asks for
// these last lines (NOTICE.md): a changed version keeps them and adds its own.
export function Footer({ onExample, onDraw, onHow, onParts }: { onExample: () => void; onDraw: () => void; onHow: () => void; onParts: () => void }) {
  return (
    <footer className="site-footer">
      <div className="foot-card">
        <div className="foot-top">
          <div className="foot-brand">
            <div className="brand">
              <Logo size={42} />
              <span className="wordmark">CircuitHobbyHub</span>
            </div>
            <p>From the parts you have to a working circuit: pick, describe or draw it, check it, try it, build it step by step. Free and open source.</p>
          </div>
          <nav className="foot-cols" aria-label="Footer">
            <div>
              <div className="foot-h">Build</div>
              <button onClick={onExample}>Try the example</button>
              <button onClick={onDraw}>Draw a circuit</button>
              <a href="/schematic-checker">Schematic check</a>
              <button onClick={onHow}>How it works</button>
              <button onClick={onParts}>Parts</button>
            </div>
            <div>
              <div className="foot-h">Project</div>
              <a href="/about">About</a>
              <Away href={SOURCE_URL}>Source code</Away>
              <Away href={`${SOURCE_URL}/issues`}>Report a problem</Away>
              <a href="/about#license">License and credit</a>
            </div>
          </nav>
        </div>
        <div className="foot-bottom">
          <div className="foot-legal">
            <p className="foot-copy">
              CircuitHobbyHub by{' '}
              <a href={MAKER.url} {...TO_GITHUB}>
                {MAKER.name}
              </a>
              , based on{' '}
              <a href={ORIGINAL.url} {...TO_GITHUB}>
                {ORIGINAL.name}
              </a>{' '}
              by {ORIGINAL.by}
            </p>
            <p>
              © 2026 {MAKER.name} and © 2026 {ORIGINAL.by}. Free software under the{' '}
              <a href={`${SOURCE_URL}/blob/main/LICENSE`} {...TO_GITHUB}>
                AGPL-3.0
              </a>
              : use it, change it and share it, with the source and these credits. No warranty.
            </p>
            <p>Includes work by Sulabh, https://github.com/sulabhmatele</p>
            <p>CircuitHobbyHub is an independent project. Part numbers, datasheets and trademarks belong to their manufacturers.</p>
          </div>
        </div>
      </div>
    </footer>
  );
}
