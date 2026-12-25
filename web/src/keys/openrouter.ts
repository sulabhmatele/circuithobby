// Signing in at OpenRouter instead of copying a key: they ask the visitor, and hand this browser a key of
// its own. https://openrouter.ai/docs/guides/overview/auth/oauth
//
// They come back to this page with a code in its address. The code alone is worth nothing: only the
// browser that has the secret it was asked with can turn it into a key.

import { keepKey } from './own.ts';
import { PROVIDERS } from './providers.ts';

const ASKED = 'circuithobby:openrouter';
interface Asked {
  secret: string;
  state: string;
  days: boolean;
  // The screen they left from.
  hash: string;
}

const base64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = () => base64url(crypto.getRandomValues(new Uint8Array(32)));

// Not on a page opened over plain http from another computer, where browsers don't have what it takes.
export const canSignIn = (): boolean => typeof crypto !== 'undefined' && !!crypto.subtle;

export async function signIn(days: boolean): Promise<void> {
  const asked: Asked = { secret: random(), state: random(), days, hash: window.location.hash };
  const challenge = base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(asked.secret))));
  sessionStorage.setItem(ASKED, JSON.stringify(asked));
  const to = new URL('https://openrouter.ai/auth');
  to.search = new URLSearchParams({
    callback_url: `${window.location.origin}${window.location.pathname}`,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    state: asked.state,
    key_label: 'CircuitHobbyHub',
  }).toString();
  window.location.assign(to);
}

export type SignIn = 'no' | 'working' | 'done' | 'failed';
let at: SignIn = 'no';
const listeners = new Set<() => void>();
const set = (next: SignIn) => {
  at = next;
  listeners.forEach((f) => f());
};
export const signInAt = (): SignIn => at;
export const signInSeen = (): void => set('no');
export function onSignIn(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

// Called once, before the app reads its address: takes the code out of it and gets the key.
export async function finishSignIn(): Promise<void> {
  let asked: Asked | undefined;
  try {
    asked = JSON.parse(sessionStorage.getItem(ASKED) ?? 'null') ?? undefined;
    sessionStorage.removeItem(ASKED);
  } catch {
    // Storage blocked: no sign-in was begun.
  }
  const query = new URLSearchParams(window.location.search);
  const code = query.get('code');
  if (!asked || !code) return;
  const mine = query.get('state') === asked.state;
  for (const name of ['code', 'state']) query.delete(name);
  const rest = query.toString();
  window.history.replaceState(window.history.state, '', `${window.location.pathname}${rest ? `?${rest}` : ''}${asked.hash}`);
  if (!mine) return set('failed');
  set('working');
  try {
    const response = await fetch(`${PROVIDERS.openrouter.url}/auth/keys`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code, code_verifier: asked.secret, code_challenge_method: 'S256' }),
      signal: AbortSignal.timeout(20_000),
    });
    const { key } = (await response.json()) as { key?: unknown };
    if (!response.ok || typeof key !== 'string' || !key) return set('failed');
    keepKey({ provider: 'openrouter', key }, asked.days);
    set('done');
  } catch {
    set('failed');
  }
}
