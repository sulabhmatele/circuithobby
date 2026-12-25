// The visitor's own AI key. It stays in this browser: until they close the tab, or for 30 days if they
// ask for that. It goes from here straight to the provider they chose with each request, and never to
// this site's server.

import type { Model } from '../../../server/ai.ts';
import { apiUrl, askAt, given, placeOf, PROVIDERS } from './providers.ts';
import type { Own } from './providers.ts';

const STORE = 'circuithobby:ai-key';
// Where an Anthropic key was kept before there were other providers.
const BEFORE = 'circuithobby:own-key';
export const DAYS = 30;
const DAY = 24 * 60 * 60 * 1000;

export interface Kept extends Own {
  // When it goes, in ms. None for a key that goes with the tab.
  until?: number;
}

const stores = [() => sessionStorage, () => localStorage];
const read = (store: () => Storage, name: string): string | null => {
  try {
    return store().getItem(name);
  } catch {
    // Storage blocked.
    return null;
  }
};
const drop = (store: () => Storage, name: string): void => {
  try {
    store().removeItem(name);
  } catch {
    // Storage blocked: nothing was kept.
  }
};

function keptIn(store: () => Storage): Kept | undefined {
  const text = read(store, STORE);
  if (text === null) return undefined;
  try {
    const kept = JSON.parse(text) as Kept;
    const known = kept.provider in PROVIDERS && typeof kept.key === 'string' && (!given(kept.provider) || (!!apiUrl(kept.url ?? '') && !!kept.model));
    // Past its day. A key on the device always has one.
    const over = kept.until === undefined ? store === stores[1] : !(kept.until > Date.now() && kept.until <= Date.now() + DAYS * DAY);
    if (known && !over) return kept;
  } catch {
    // Not ours, or broken.
  }
  drop(store, STORE);
  return undefined;
}

// Kept here too, so that it works for this visit where storage is blocked.
let here: Kept | undefined;
let now: Kept | undefined;
const listeners = new Set<() => void>();

function look(): void {
  const next = (here && !(here.until && here.until <= Date.now()) ? here : undefined) ?? keptIn(stores[0]) ?? keptIn(stores[1]);
  // The same one stays the same object, for React.
  if (JSON.stringify(next) !== JSON.stringify(now)) now = next;
}
function changed(): void {
  look();
  listeners.forEach((f) => f());
}

export function ownKey(): Kept | undefined {
  look();
  return now;
}

export function onOwnKey(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function forgetKey(): void {
  here = undefined;
  for (const store of stores) for (const name of [STORE, BEFORE]) drop(store, name);
  changed();
}

export function keepKey({ provider, key, model, url }: Own, days: boolean): void {
  const kept: Kept = { provider, key, ...(model ? { model } : {}), ...(url ? { url } : {}), ...(days ? { until: Date.now() + DAYS * DAY } : {}) };
  forgetKey();
  here = kept;
  try {
    (days ? localStorage : sessionStorage).setItem(STORE, JSON.stringify(kept));
  } catch {
    // Kept for this visit only.
    here = { ...kept, until: undefined };
  }
  changed();
}

// Another model for the key there is. How long it is kept stays as it was.
export function chooseModel(model: string | undefined): void {
  const own = ownKey();
  if (!own) return;
  const next: Kept = { ...own, model };
  if (!model) delete next.model;
  here = next;
  try {
    (own.until ? localStorage : sessionStorage).setItem(STORE, JSON.stringify(next));
  } catch {
    // For this visit only.
  }
  changed();
}

// Once, as the page opens: a key past its day goes, one kept the old way moves over, and one removed in
// another tab is gone here too.
export function watchKeys(): void {
  for (const store of stores) {
    const old = read(store, BEFORE);
    if (old?.startsWith('sk-ant-api') && !ownKey()) keepKey({ provider: 'anthropic', key: old }, store === stores[1]);
    drop(store, BEFORE);
  }
  look();
  window.addEventListener('storage', (e) => {
    if (e.storageArea !== localStorage || (e.key !== STORE && e.key !== null)) return;
    if (here?.until) here = undefined;
    changed();
  });
}

const TIMEOUT = 300_000;

// The model that answers with the visitor's own key, or nothing without one. Straight from this
// browser to the provider: the key is the visitor's own, typed in by them, which is what makes that
// safe. There is no key of the site's in here to find.
export async function ownModel(): Promise<Model | undefined> {
  const own = ownKey();
  if (!own) return undefined;
  const provider = PROVIDERS[own.provider];
  const models = own.model ? { small: own.model, medium: own.model, large: own.model } : provider.models!;
  if (own.provider === 'anthropic') {
    const [{ default: Client }, { claude }] = await Promise.all([import('@anthropic-ai/sdk'), import('../../../server/ai-claude.ts')]);
    return claude(new Client({ baseURL: provider.url, apiKey: own.key, authToken: null, dangerouslyAllowBrowser: true, maxRetries: 1, timeout: TIMEOUT }), models);
  }
  const { chatCompletions, responses } = await import('../../../server/ai-open.ts');
  const options = { url: own.url ?? provider.url, key: own.key, models, timeout: TIMEOUT };
  if (own.provider === 'openai') return responses(options);
  if (own.provider === 'openrouter') return chatCompletions({ ...options, think: 'openrouter', shapes: true });
  if (own.provider === 'google') return chatCompletions({ ...options, think: 'effort', shapes: true });
  return chatCompletions({ ...options, local: placeOf(options.url) !== 'public', fetch: askAt as typeof fetch });
}
