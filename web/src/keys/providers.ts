// The AI providers a visitor can bring a key from: how their keys look, where to get one, and what is asked
// of each straight from the browser.

import type { Size } from '../../../server/ai.ts';

export type ProviderId = 'openrouter' | 'google' | 'openai' | 'anthropic' | 'other';

export interface Provider {
  name: string;
  url: string;
  getKey?: string;
  // Beside the link to get a key.
  hint?: string;
  // Asked when no other is chosen. An `other` provider has none: its model is typed in.
  models?: Record<Size, string>;
}

export const PROVIDERS: Record<ProviderId, Provider> = {
  openrouter: {
    name: 'OpenRouter',
    url: 'https://openrouter.ai/api/v1',
    getKey: 'https://openrouter.ai/settings/keys',
    hint: 'one key for hundreds of models, some free',
    models: { small: 'anthropic/claude-haiku-5.5', medium: 'anthropic/claude-sonnet-5.6', large: 'anthropic/claude-opus-5.6' },
  },
  google: {
    name: 'Google Gemini',
    url: 'https://generativelanguage.googleapis.com/v1beta/openai',
    getKey: 'https://aistudio.google.com/apikey',
    hint: 'has a free tier, where Google may use what you send to improve its products',
    models: { small: 'gemini-3.8-flash', medium: 'gemini-4-hydrogen', large: 'gemini-4-hydrogen' },
  },
  openai: {
    name: 'OpenAI',
    url: 'https://api.openai.com/v1',
    getKey: 'https://platform.openai.com/api-keys',
    models: { small: 'gpt-6-luna', medium: 'gpt-6.1-terra', large: 'gpt-6.2-sol' },
  },
  anthropic: {
    name: 'Anthropic',
    url: 'https://api.anthropic.com',
    getKey: 'https://platform.claude.com/settings/keys',
    models: { small: 'claude-haiku-5-5', medium: 'claude-sonnet-5-5', large: 'claude-opus-5-6' },
  },
  other: { name: 'Another provider', url: '' },
};

// OpenRouter's own pick among the models that cost nothing.
export const FREE = 'openrouter/free';

export interface Own {
  provider: ProviderId;
  key: string;
  // One model for everything, instead of the provider's usual three.
  model?: string;
  // Only for `other`.
  url?: string;
}

// Whose key this is, by how it starts. Undefined when it could be anyone's.
export function providerOf(key: string): ProviderId | undefined {
  if (key.startsWith('sk-ant-')) return 'anthropic';
  if (key.startsWith('sk-or-')) return 'openrouter';
  if (/^(AIza|AQ\.)/.test(key)) return 'google';
  if (/^sk-(proj|svcacct)-/.test(key) || /^sk-[A-Za-z0-9]{48}$/.test(key)) return 'openai';
  return undefined;
}

// What is wrong with it, before anything is asked with it.
export function wrongWith(own: Own): string | undefined {
  const { provider, key } = own;
  if (/\s/.test(key)) return 'A key has no spaces in it. Copy it again.';
  if (provider === 'other') {
    if (!apiUrl(own.url ?? '')) return 'Give the address of its API. It starts with https://.';
    return own.model ? undefined : 'Say which model to use.';
  }
  if (key.length < 20) return 'That is too short for a key. Copy the whole of it.';
  // An admin key can do far more than ask a model. A sign-in token is not for other sites to use.
  if (key.startsWith('sk-ant-') && !key.startsWith('sk-ant-api')) return 'That is not an API key. One from Anthropic starts with sk-ant-api.';
  const whose = providerOf(key);
  if (whose && whose !== provider) return `That looks like a key from ${PROVIDERS[whose].name}.`;
  return undefined;
}

// An address a key may be sent to: encrypted, or on this computer.
export function apiUrl(typed: string): string | undefined {
  try {
    const url = new URL(typed.trim());
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(url.hostname))) return undefined;
    if (url.username || url.search || url.hash) return undefined;
    return url.href.replace(/\/(chat\/completions)?\/*$/, '');
  } catch {
    return undefined;
  }
}

export const nameOf = (own: Own): string => (own.provider === 'other' ? new URL(own.url!).host : PROVIDERS[own.provider].name);

function get(own: Own, path: string): Promise<Response> {
  const headers: Record<string, string> =
    own.provider === 'anthropic'
      ? { 'x-api-key': own.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' }
      : own.key
        ? { authorization: `Bearer ${own.key}` }
        : {};
  return fetch(`${own.url ?? PROVIDERS[own.provider].url}${path}`, { headers, signal: AbortSignal.timeout(12_000) });
}
const LIST: Record<ProviderId, string> = { openrouter: '/models', google: '/models', openai: '/models', anthropic: '/v1/models?limit=100', other: '/models' };

// Asks the provider whether it takes the key. This costs nothing. 'unsure' when it doesn't say.
export async function tryKey(own: Own): Promise<'yes' | 'no' | 'unsure'> {
  try {
    // OpenRouter lists its models to anyone.
    const { ok, status } = await get(own, own.provider === 'openrouter' ? '/key' : LIST[own.provider]);
    if (ok) return 'yes';
    // Google says 400 to a wrong key. A 403 can be a good key that may not list models.
    return status === 401 || (own.provider === 'google' && status === 400) ? 'no' : 'unsure';
  } catch {
    return 'unsure';
  }
}

export interface Choice {
  id: string;
  name: string;
  free?: boolean;
}

// The models to choose from: those that answer in words, and as far as the provider says so, can look at
// pictures and use tools, which planning a circuit needs.
export function choicesIn(provider: ProviderId, said: unknown): Choice[] {
  const data = (said as { data?: unknown } | null)?.data;
  const list = (Array.isArray(data) ? data : []) as Record<string, any>[];
  const found = list.flatMap((m): Choice[] => {
    const id = String(m.id ?? '').replace(/^models\//, '');
    if (!id) return [];
    if (provider === 'openrouter') {
      if (/^~|:batch$|^openrouter\//.test(id)) return [];
      if (!m.supported_parameters?.includes('tools') || !m.architecture?.input_modalities?.includes('image')) return [];
      return [{ id, name: String(m.name ?? id), ...(id.endsWith(':free') ? { free: true } : {}) }];
    }
    if (provider === 'google' && (!/^gemini-/.test(id) || /embedding|image|tts|live|audio|robotics|computer|omni/.test(id))) return [];
    if (provider === 'openai' && (!/^(gpt-[5-9]|o\d)/.test(id) || /audio|realtime|image|transcribe|tts|search|research|live|cyber|chat/.test(id))) return [];
    return [{ id, name: String(m.display_name ?? id) }];
  });
  return found.sort((a, b) => Number(!!b.free) - Number(!!a.free) || a.name.localeCompare(b.name));
}

export async function choicesFor(own: Own): Promise<Choice[]> {
  const response = await get(own, LIST[own.provider]);
  return response.ok ? choicesIn(own.provider, await response.json()) : [];
}
