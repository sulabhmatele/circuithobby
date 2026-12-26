// Signing in with a ChatGPT plan, on a site someone runs on their own computer. The server there does it
// (server/chatgpt.ts) and keeps the sign-in: this browser never has it.

// Where OpenAI wants people sent who ask about their plan's use.
export const USAGE = 'https://chatgpt.com/settings/usage';

export type PlanBack = 'no' | 'done' | 'declined' | 'failed';
let at: PlanBack = 'no';
const listeners = new Set<() => void>();
const set = (next: PlanBack) => {
  at = next;
  listeners.forEach((f) => f());
};
export const planAt = (): PlanBack => at;
export const planSeen = (): void => set('no');
export function onPlan(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

const ask = (body: object): Promise<Response> => fetch('/api/chatgpt', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20_000) });

// Leaves for OpenAI. False when it couldn't.
export async function signInToPlan(): Promise<boolean> {
  try {
    const { url } = (await (await ask({ do: 'sign-in', hash: window.location.hash })).json()) as { url?: unknown };
    if (typeof url !== 'string' || new URL(url).origin !== 'https://auth.openai.com') return false;
    window.location.assign(url);
    return true;
  } catch {
    return false;
  }
}

// False when OpenAI hasn't confirmed it. The sign-in is gone from this computer in any case.
export async function signOutOfPlan(): Promise<boolean> {
  try {
    return ((await (await ask({ do: 'sign-out' })).json()) as { told?: unknown }).told === true;
  } catch {
    return false;
  }
}

// Called once, before the app reads its address: how the sign-in went is in it.
export function finishPlan(): void {
  const query = new URLSearchParams(window.location.search);
  const how = query.get('chatgpt');
  if (how === null) return;
  query.delete('chatgpt');
  const rest = query.toString();
  window.history.replaceState(window.history.state, '', `${window.location.pathname}${rest ? `?${rest}` : ''}${window.location.hash}`);
  if (how === 'done' || how === 'declined' || how === 'failed') set(how);
}
