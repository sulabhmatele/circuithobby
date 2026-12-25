// One question to the model with one answer in JSON. The only place where the short questions of
// help.ts meet a provider.

import type Anthropic from '@anthropic-ai/sdk';
import { PlanFailed, whyFailed } from './plan.ts';

export interface Question {
  system: string;
  text: string;
  // JPEGs in base64.
  images: string[];
  // A JSON schema for the answer. Not every provider holds to it, so every answer is checked (help.ts).
  shape: Record<string, unknown>;
  // How strong a model it takes.
  size: 'small' | 'medium' | 'large';
  effort: 'low' | 'medium' | 'high';
}

export interface AskOptions {
  signal?: AbortSignal;
  log?: (line: string) => void;
}
export type Ask = (question: Question, options?: AskOptions) => Promise<unknown>;

const MODELS = { small: 'claude-haiku-5-5', medium: 'claude-sonnet-5-6', large: 'claude-opus-5-6' };
const MAX_TOKENS = 12_000;

export const askModel =
  (client: Anthropic): Ask =>
  async ({ system, text, images, shape, size, effort }, { signal, log } = {}) => {
    try {
      const message = await client.messages.create(
        {
          model: MODELS[size],
          max_tokens: MAX_TOKENS,
          system,
          messages: [{ role: 'user', content: [...images.map((data) => ({ type: 'image' as const, source: { type: 'base64' as const, media_type: 'image/jpeg' as const, data } })), { type: 'text', text }] }],
          output_config: { effort, format: { type: 'json_schema', schema: shape } },
        },
        { signal },
      );
      log?.(`help by ${message.model}: ${message.usage.input_tokens} in, ${message.usage.output_tokens} out, ${message.stop_reason}`);
      if (message.stop_reason === 'refusal') throw new PlanFailed('refused');
      return JSON.parse(message.content.find((b) => b.type === 'text')?.text ?? '');
    } catch (e) {
      throw e instanceof PlanFailed ? e : new PlanFailed(whyFailed(e));
    }
  };
