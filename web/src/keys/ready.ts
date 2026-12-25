// Whether AI can be used here, and whose: the visitor's own key first, else the Claude Code they are
// or ChatGPT plan they are signed in to on this computer (only on a site they run themselves), else the site's own key.

import { useEffect, useSyncExternalStore } from 'react';
import type { ReadStatus } from '../../../server/protocol.ts';
import { onOwnKey, ownKey } from './own.ts';
import { nameOf } from './providers.ts';

let site: ReadStatus | undefined;
let asking: Promise<ReadStatus> | undefined;
const listeners = new Set<() => void>();

async function ask(): Promise<ReadStatus> {
  try {
    const response = await fetch('/api/read', { signal: AbortSignal.timeout(6000) });
    if (response.ok) return (await response.json()) as ReadStatus;
  } catch {
    // No server, or no connection just now.
  }
  return { ready: false };
}

// Asks the site again, once they have signed in, say.
export function askSite(): Promise<ReadStatus> {
  return (asking ??= ask().then((status) => {
    asking = undefined;
    site = status;
    listeners.forEach((f) => f());
    return status;
  }));
}

export interface Ai {
  ready: 'ready' | 'none' | 'asking';
  // own: with the visitor's key. local: with their own AI plan, on this computer. site: with the site's key.
  by?: 'own' | 'local' | 'site';
  // Who gets what is sent.
  to?: string;
  site?: ReadStatus;
}

export function useAi(): Ai {
  const own = useSyncExternalStore(onOwnKey, ownKey, () => undefined);
  const status = useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => void listeners.delete(f);
    },
    () => site,
    () => undefined,
  );
  useEffect(() => {
    if (!site) void askSite();
  }, []);
  if (own) return { ready: 'ready', by: 'own', to: nameOf(own), site: status };
  if (!status) return { ready: 'asking' };
  return status.ready ? { ready: 'ready', by: status.claudeCode || status.chatgpt === 'ready' ? 'local' : 'site', to: status.chatgpt === 'ready' ? 'OpenAI' : 'Anthropic', site: status } : { ready: 'none', site: status };
}

export const useAiReady = (): Ai['ready'] => useAi().ready;
