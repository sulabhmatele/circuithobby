import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { KeySetup } from './KeySetup.tsx';
import { onOpenKeys } from './open.ts';
import { onSignIn, signInAt, signInSeen } from './openrouter.ts';
import { onPlan, planAt, planSeen } from './plan.ts';
import { useAi } from './ready.ts';
import './keys.css';

// In the top bar of every page: whether an AI is connected, and the way to connect one.
export function KeyButton() {
  const { ready, by, site } = useAi();
  const box = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const back = useSyncExternalStore(onSignIn, signInAt, () => 'no' as const);
  const plan = useSyncExternalStore(onPlan, planAt, () => 'no' as const);
  const show = () => {
    setOpen(true);
    if (!box.current?.open) box.current?.showModal();
  };
  // Asked for from the page: it closes again once an AI is connected, so that they can go on there.
  const [asked, setAsked] = useState(false);
  useEffect(
    () =>
      onOpenKeys(() => {
        setAsked(true);
        show();
      }),
    [],
  );
  // Back from signing in: it says there how that went.
  useEffect(() => {
    if (back !== 'no' || plan !== 'no') show();
  }, [back, plan]);
  const close = () => box.current?.close();
  const on = ready === 'ready';
  return (
    <>
      <button className="key-button" data-on={on || undefined} aria-haspopup="dialog" onClick={show}>
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <circle cx="7" cy="13" r="3.6" />
          <path d="M9.6 10.4l6.9-6.9M13.5 6.5L16 9" />
        </svg>
        <span>{by === 'local' && site?.chatgpt === 'ready' ? 'Using ChatGPT plan' : on ? 'AI is on' : 'Connect AI'}</span>
      </button>
      <dialog
        className="key-sheet"
        ref={box}
        aria-labelledby="key-sheet-title"
        onClose={() => {
          setOpen(false);
          setAsked(false);
          planSeen();
          if (signInAt() !== 'working') signInSeen();
        }}
        onClick={(e) => e.target === e.currentTarget && close()}
      >
        <div className="key-sheet-in">
          <div className="key-sheet-head">
            <h2 id="key-sheet-title">{on ? 'Your AI' : 'Connect an AI'}</h2>
            <button aria-label="Close" onClick={close}>
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path d="M5 5l10 10M15 5L5 15" />
              </svg>
            </button>
          </div>
          {open && <KeySetup onChange={asked ? close : undefined} />}
        </div>
      </dialog>
    </>
  );
}
