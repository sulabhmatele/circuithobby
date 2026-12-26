import { useEffect, useState } from 'react';
import type { Circuit } from '../../core/src/circuit.ts';
import { toShareCode } from '../../core/src/share.ts';
import type { ShareError } from '../../core/src/share.ts';
import { copyTextLater } from './read/clipboard.ts';
import { linkTo } from './route.ts';
import { shortLink } from './shortLink.ts';

// A phone has its own sheet for sending things; on a computer the link is copied.
const hasSheet = () => 'share' in navigator && window.matchMedia('(pointer: coarse)').matches;

// How the link went out: copied, sent from the phone's sheet, or to be copied by hand.
type Sent = 'copied' | 'shared' | 'by-hand';
// A circuit's link, or why no link can hold it (share.ts).
type Made = { circuit: Circuit } & ({ code: string } | { why: string });

// A link that opens this circuit. The circuit is in the long link itself; the short one is kept on
// the site's server, only once the student shares it.
function useShare(circuit: Circuit) {
  // The long link is made ahead, and opened once to see that it does, because a browser only copies
  // right on the click. The short one is asked for on the click, and copied when it comes.
  const [made, setMade] = useState<Made>();
  // Never the link of the circuit as it was before a change.
  const now = made?.circuit === circuit ? made : undefined;
  const code = now && 'code' in now ? now.code : '';
  const why = now && 'why' in now ? now.why : '';
  const [refused, setRefused] = useState(false);
  const [shown, setShown] = useState('');
  const [sent, setSent] = useState<Sent>();
  const [copied, setCopied] = useState(false);
  const link = code && linkTo(code);

  useEffect(() => {
    let gone = false;
    setSent(undefined);
    setRefused(false);
    void toShareCode(circuit).then(
      (code) => !gone && setMade({ circuit, code }),
      (e: ShareError) => !gone && setMade({ circuit, why: e.message }),
    );
    return () => {
      gone = true;
    };
  }, [circuit]);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(t);
  }, [copied]);

  useEffect(() => {
    if (!sent && !refused) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sent, refused]);
  const close = () => {
    setSent(undefined);
    setRefused(false);
  };

  const share = async () => {
    if (why) return setRefused(true);
    const short = shortLink(code, link);
    if (hasSheet()) {
      // A phone's sheet must open soon after the tap: the long link if the short one is slow.
      const url = await Promise.race([short, new Promise<string>((done) => setTimeout(() => done(link), 1500))]);
      setShown(url);
      try {
        await navigator.share({ title: `${circuit.title} · CircuitHobbyHub`, url });
        setSent('shared');
      } catch (e) {
        // Closed without sending.
        if (e instanceof DOMException && e.name === 'AbortError') return;
        setSent('by-hand');
      }
      return;
    }
    const done = await copyTextLater(short);
    setShown(await short);
    setCopied(done);
    setSent(done ? 'copied' : 'by-hand');
  };

  const box = refused ? (
    <div className="share-box share-panel" role="alert">
      <ShareHead says={why} onClose={close} />
    </div>
  ) : (
    sent && (
      <div className="share-box share-panel" role="group" aria-label="Share this circuit">
        <ShareHead says={HEAD[sent]} onClose={close} />
        <input readOnly value={shown} aria-label="Link" autoFocus={sent === 'by-hand'} onFocus={(e) => e.target.select()} />
      </div>
    )
  );
  return { share, box, ready: !!now, copied };
}

const HEAD: Record<Sent, string> = { copied: 'Link copied', shared: 'Link sent', 'by-hand': 'Copy this link:' };

function ShareHead({ says, onClose }: { says: string; onClose: () => void }) {
  return (
    <div className="share-head">
      <span>{says}</span>
      <button className="share-close" aria-label="Close" onClick={onClose}>
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <path d="M3 3l8 8M11 3l-8 8" />
        </svg>
      </button>
    </div>
  );
}

export const ShareIcon = ({ done }: { done: boolean }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    {done ? <path d="M3 8.600l3.2 3.200L13 4.8" /> : <path d="M8 10V2m0 0L5.2 4.800M8 2l2.8 2.800M3 9v3.500A1.5 1.5 0 0 0 4.5 14h7a1.5 1.5 0 0 0 1.5-1.500V9" />}
  </svg>
);

export function ShareButton({ circuit }: { circuit: Circuit }) {
  const { share, box, ready, copied } = useShare(circuit);
  return (
    <div className="share">
      <button className="share-button" onClick={share} disabled={!ready} title="A link that opens this circuit">
        <ShareIcon done={copied} />
        <span aria-live="polite">{copied ? 'Link copied' : 'Share'}</span>
      </button>
      {box}
    </div>
  );
}

// The same in a phone's menu, where a finger on the board can't press it by accident.
export function ShareItem({ circuit }: { circuit: Circuit }) {
  const { share, box, ready, copied } = useShare(circuit);
  return (
    <>
      <button className="menu-item" onClick={share} disabled={!ready}>
        <span className="nav-dot">
          <ShareIcon done={copied} />
        </span>
        <span aria-live="polite">{copied ? 'Link copied' : 'Share this circuit'}</span>
      </button>
      {box}
    </>
  );
}
