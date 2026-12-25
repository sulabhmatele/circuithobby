// Anthropic's models behind the site's own way of asking (ai.ts), with their SDK. On the server with the
// site's key, and in the browser with a visitor's.

import Anthropic from '@anthropic-ai/sdk';
import { PlanFailed } from './ai.ts';
import type { Chat, Model, Opening, Reply, Size, Turn } from './ai.ts';
import type { PlanError } from './protocol.ts';

function why(e: unknown): PlanError {
  if (!(e instanceof Anthropic.APIError)) return 'failed';
  if (e.status === 402 || /credit balance/i.test(e.message)) return 'credit';
  if (e.status === 401 || e.status === 403) return 'key';
  if (e.status === 404) return 'model';
  if (e.status === 429 || e.status === 503 || e.status === 529) return 'busy';
  return 'failed';
}

const picture = (data: string) => ({ type: 'image' as const, source: { type: 'base64' as const, media_type: 'image/jpeg' as const, data } });

function turnFrom(message: Anthropic.Message | Anthropic.Beta.BetaMessage): Turn {
  const { usage, stop_reason } = message;
  const text: string[] = [];
  const calls: Turn['calls'] = [];
  for (const block of message.content) {
    if (block.type === 'text') text.push(block.text);
    if (block.type === 'tool_use') calls.push({ id: block.id, name: block.name, input: block.input });
  }
  const stop = stop_reason === 'refusal' ? 'refused' : stop_reason === 'tool_use' ? 'calls' : stop_reason === 'end_turn' ? 'done' : 'cut';
  return { text: text.join(''), calls, stop, by: message.model, used: { input: usage.input_tokens, cached: usage.cache_read_input_tokens ?? 0, output: usage.output_tokens } };
}

export function claude(client: Anthropic, models: Record<Size, string>): Model {
  return {
    start(o: Opening): Chat {
      const model = models[o.size];
      const content = [...(o.images ?? []).map(picture), { type: 'text' as const, text: o.text }];
      const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content }];
      const ask = async (signal?: AbortSignal) => {
        // One question, one answer.
        if (o.shape) {
          return client.messages.create(
            {
              model,
              max_tokens: o.maxTokens,
              system: [{ type: 'text', text: o.system, cache_control: { type: 'ephemeral' } }],
              messages: [{ role: 'user', content }],
              output_config: { effort: o.effort, format: { type: 'json_schema', schema: o.shape as Record<string, unknown> } },
            },
            { signal },
          );
        }
        return client.beta.messages
          .stream(
            {
              model,
              max_tokens: o.maxTokens,
              system: o.system,
              ...(o.tools ? { tools: o.tools as Anthropic.Beta.BetaTool[] } : {}),
              messages,
              output_config: { effort: o.effort },
              // The instructions, the tools and every turn so far are read again at a tenth of the price.
              cache_control: { type: 'ephemeral' },
              // Should the model decline by mistake, another one answers.
              betas: ['server-side-fallback-2026-07-01'],
              fallbacks: 'default',
            },
            { signal },
          )
          .finalMessage();
      };
      return {
        async next(reply?: Reply, signal?: AbortSignal) {
          if (reply) {
            messages.push({
              role: 'user',
              content: 'text' in reply ? reply.text : reply.results.map((r) => ({ type: 'tool_result' as const, tool_use_id: r.id, content: r.said, ...(r.bad ? { is_error: true } : {}) })),
            });
          }
          try {
            const message = await ask(signal);
            messages.push({ role: 'assistant', content: message.content as Anthropic.Beta.BetaContentBlockParam[] });
            return turnFrom(message);
          } catch (e) {
            if (signal?.aborted) throw e;
            throw new PlanFailed(why(e), e instanceof Error ? e.message : undefined);
          }
        },
      };
    },
  };
}
