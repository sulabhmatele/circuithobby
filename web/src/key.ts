// The visitor's own Anthropic key, if they gave one. It stays in this browser: for as long as the
// tab is open, or until they remove it when they asked to have it remembered. It goes to
// Anthropic with each request and never to this site's server.

import type Anthropic from '@anthropic-ai/sdk';

const KEY = 'circuithobby:own-key';

const from = (store: () => Storage): string => {
  try {
    return store().getItem(KEY) ?? '';
  } catch {
    // Storage blocked.
    return '';
  }
};

// Kept here too, so that it works for this visit where storage is blocked.
let here = '';

export const ownKey = (): string => here || from(() => sessionStorage) || from(() => localStorage);
export const isRemembered = (): boolean => !!from(() => localStorage);

export function forgetKey(): void {
  here = '';
  for (const store of [() => sessionStorage, () => localStorage]) {
    try {
      store().removeItem(KEY);
    } catch {
      // Storage blocked: nothing was kept.
    }
  }
}

export function keepKey(key: string, remember: boolean): void {
  forgetKey();
  here = key;
  try {
    (remember ? localStorage : sessionStorage).setItem(KEY, key);
  } catch {
    // Kept for this visit only.
  }
}

// Caught here, before a request is spent on it: another provider's key, or an admin key.
export const looksLikeKey = (key: string): boolean => /^sk-ant-(?!admin)[\w-]{20,}$/.test(key);

// Straight from this browser to Anthropic. The key is the visitor's own, typed in by them, which is
// what makes that safe: there is no key of the site's in here to find.
export async function ownClient(key: string, timeout: number): Promise<Anthropic> {
  const { default: Client } = await import('@anthropic-ai/sdk');
  return new Client({ baseURL: 'https://api.anthropic.com', apiKey: key, authToken: null, dangerouslyAllowBrowser: true, maxRetries: 1, timeout });
}
