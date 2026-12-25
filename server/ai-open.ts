// Every other provider behind the site's own way of asking (ai.ts), with plain fetch. OpenRouter, Google
// and most others take OpenAI's Chat Completions; OpenAI itself is asked through its newer Responses
// API, which its models need for tools.
//
// A visitor's own key is used this way from their browser, straight to the provider. On a site someone runs
// on their own computer, so is their ChatGPT plan (chatgpt.ts).

import { isObj, PlanFailed } from './ai.ts';
import type { Chat, Effort, Model, Opening, Size, Turn } from './ai.ts';
import type { PlanError } from './protocol.ts';

export interface OpenOptions {
  // The address of the API, without a slash at the end: https://openrouter.ai/api/v1.
  url: string;
  // None for a program on one's own computer that asks for none.
  key?: string;
  models: Record<Size, string>;
  // How a provider is told how much to think. Nothing is said to one that may not know it.
  think?: 'openrouter' | 'effort';
  // It can be held to a JSON schema. It is told the shape in words in any case.
  shapes?: boolean;
  // Someone's ChatGPT plan pays (chatgpt.ts). It is asked for a stream, and takes no limit on the length.
  plan?: boolean;
  // A model on someone's own computer, which has room for less than asked and says so in its own settings.
  local?: boolean;
  timeout?: number;
  fetch?: typeof fetch;
  // Before the one other try, in ms.
  wait?: number;
}

type Json = Record<string, any>;

const parse = (text: unknown): unknown => {
  try {
    return JSON.parse(String(text));
  } catch {
    return undefined;
  }
};

// Providers name the same trouble in different ways, so the words count as well as the number.
export function whyNot(status: number, said: string): PlanError {
  if (/usage_limit_exceeded/.test(said)) return 'plan-limit';
  if (/user_not_eligible|chatpass_v2_/.test(said)) return 'no-plan';
  if (/subscription_sharing_invalid_user/.test(said)) return 'signed-out';
  if (/subscription_sharing_\w*unavailable/.test(said)) return 'busy';
  if (/subscription_sharing_/.test(said)) return 'failed';
  // Google speaks of quota and billing also when it is only too much for one minute of its free tier.
  if (status === 429 && /RESOURCE_EXHAUSTED/.test(said)) return 'busy';
  if (status === 402 || /insufficient_quota|insufficient credits|more credits|credit balance|exceeded your current quota|key limit exceeded|billing/i.test(said)) return 'credit';
  if (status === 401 || /api.?key not valid|valid api.?key|incorrect api.?key/i.test(said)) return 'key';
  if (status === 404 || /model.{0,40}(not found|does not exist)|not a valid model|no endpoints found|support (image|tool|function)|(image|tool|function)\w*( \w+){0,3} (is|are) not supported/i.test(said)) return 'model';
  if (status === 403) return 'key';
  if (status === 408 || status === 429 || status === 502 || status === 503 || status === 529) return 'busy';
  return 'failed';
}

// The answer at the end of a stream. An error in it, or an end without the answer, is told like any other.
async function streamed(body: ReadableStream<Uint8Array>): Promise<Json> {
  const text = new TextDecoder();
  const items: Json[] = [];
  let rest = '';
  for await (const piece of body as unknown as AsyncIterable<Uint8Array>) {
    rest += text.decode(piece, { stream: true });
    const events = rest.split(/\r?\n\r?\n/);
    rest = events.pop()!;
    for (const event of events) {
      const said = parse(event.split(/\r?\n/).filter((l) => l.startsWith('data:')).map((l) => l.slice(5)).join('\n')) as Json | undefined;
      if (said?.type === 'response.output_item.done') items.push(said.item);
      if (said?.type === 'response.completed' || said?.type === 'response.incomplete') return { ...said.response, output: said.response?.output?.length ? said.response.output : items };
      if (said?.type === 'response.failed') return { error: said.response?.error ?? {} };
      if (said?.type === 'error') return { error: said.error ?? said };
    }
  }
  return { error: { message: 'The answer broke off.' } };
}

async function post(path: string, body: object, { url, key, plan, timeout = 300_000, fetch: fetchFn = fetch, wait = 3000 }: OpenOptions, signal?: AbortSignal): Promise<Json> {
  for (let attempt = 0; ; attempt++) {
    let status = 0;
    let said: Json | undefined;
    let trouble: PlanFailed;
    try {
      const response = await fetchFn(`${url}${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(key ? { authorization: `Bearer ${key}` } : {}) },
        body: JSON.stringify(body),
        signal: AbortSignal.any([AbortSignal.timeout(timeout), ...(signal ? [signal] : [])]),
      });
      status = response.status;
      const text = response.ok && plan ? '' : await response.text();
      const whole = response.ok && plan ? await streamed(response.body!) : parse(text);
      // Google puts an error in a list.
      said = (Array.isArray(whole) ? whole[0] : whole) as Json | undefined;
      // An error can come with a 200 too, once the provider had begun to answer.
      const error = said?.error ?? said?.choices?.[0]?.error;
      if (response.ok && isObj(said) && !error) return said;
      const words = isObj(error) ? `${error.code ?? ''} ${error.type ?? error.status ?? ''} ${error.message ?? ''}` : text.slice(0, 300);
      if (response.ok) status = Number(isObj(error) ? error.code : 0) || 500;
      trouble = new PlanFailed(whyNot(status, words), `${status} ${words.trim()}`);
    } catch (e) {
      if (signal?.aborted) throw e;
      if (e instanceof Error && e.name === 'TimeoutError') throw new PlanFailed('busy', 'No answer in time.');
      // No connection, or a provider that takes no requests from a web page. A browser doesn't say which.
      trouble = new PlanFailed('unreachable', e instanceof Error ? e.message : undefined);
    }
    if (attempt || (trouble.why !== 'busy' && trouble.why !== 'unreachable' && (trouble.why !== 'failed' || status < 500))) throw trouble;
    await new Promise((r) => setTimeout(r, wait));
    signal?.throwIfAborted();
  }
}

// A model that isn't held to the shape has only these words to go by.
const inWords = ({ system, shape }: Opening): string => (shape ? `${system}\n\nAnswer with one JSON object and nothing else, in the shape of this JSON schema:\n${JSON.stringify(shape)}` : system);
const jpeg = (data: string) => `data:image/jpeg;base64,${data}`;
// Google has no level above high.
const upToHigh = (effort: Effort) => (effort === 'xhigh' || effort === 'max' ? 'high' : effort);

// OpenAI's Chat Completions, as OpenRouter, Google and most others take it.
export function chatCompletions(options: OpenOptions): Model {
  return {
    start(o: Opening): Chat {
      const model = options.models[o.size];
      const messages: Json[] = [
        { role: 'system', content: inWords(o) },
        { role: 'user', content: [...(o.images ?? []).map((i) => ({ type: 'image_url', image_url: { url: jpeg(i) } })), { type: 'text', text: o.text }] },
      ];
      const known = !model.startsWith('openrouter/');
      const rest = {
        model,
        // OpenRouter's own pick can be a model with less room than this.
        ...(known && !options.local ? { max_tokens: o.maxTokens } : {}),
        ...(o.tools ? { tools: o.tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.input_schema } })) } : {}),
        ...(o.shape && options.shapes ? { response_format: { type: 'json_schema', json_schema: { name: 'answer', schema: o.shape } } } : {}),
        ...(options.think === 'openrouter' && known ? { reasoning: { effort: o.effort } } : {}),
        ...(options.think === 'effort' ? { reasoning_effort: upToHigh(o.effort) } : {}),
      };
      return {
        async next(reply, signal): Promise<Turn> {
          if (reply && 'text' in reply) messages.push({ role: 'user', content: reply.text });
          else if (reply) messages.push(...reply.results.map((r) => ({ role: 'tool', tool_call_id: r.id, content: r.bad ? `Error: ${r.said}` : r.said })));
          const said = await post('/chat/completions', { ...rest, messages }, options, signal);
          const choice = said.choices?.[0];
          if (!isObj(choice?.message)) throw new PlanFailed('failed', 'The answer has no message.');
          const { message, finish_reason } = choice as { message: Json; finish_reason?: string };
          // Back as it came: some models need their own signed thinking with it.
          messages.push(message);
          const calls = (Array.isArray(message.tool_calls) ? message.tool_calls : []).map((c: Json) => ({ id: String(c.id), name: String(c.function?.name), input: parse(c.function?.arguments) }));
          const { prompt_tokens = 0, completion_tokens = 0, prompt_tokens_details } = said.usage ?? {};
          const cached = prompt_tokens_details?.cached_tokens ?? 0;
          return {
            text: typeof message.content === 'string' ? message.content : '',
            calls,
            // Some say "stop" with calls in hand.
            stop: finish_reason === 'content_filter' || message.refusal ? 'refused' : finish_reason === 'length' ? 'cut' : calls.length ? 'calls' : 'done',
            by: String(said.model ?? model),
            used: { input: prompt_tokens - cached, cached, output: completion_tokens },
          };
        },
      };
    },
  };
}

// OpenAI's Responses API. Nothing of the conversation is kept there: it goes along whole each time.
export function responses(options: OpenOptions): Model {
  return {
    start(o: Opening): Chat {
      const model = options.models[o.size];
      const input: Json[] = [{ role: 'user', content: [...(o.images ?? []).map((i) => ({ type: 'input_image', image_url: jpeg(i), detail: 'high' })), { type: 'input_text', text: o.text }] }];
      const rest = {
        model,
        instructions: inWords(o),
        ...(options.plan ? { stream: true } : { max_output_tokens: o.maxTokens }),
        reasoning: { effort: o.effort },
        store: false,
        include: ['reasoning.encrypted_content'],
        ...(o.tools ? { tools: o.tools.map((t) => ({ type: 'function', name: t.name, description: t.description, parameters: t.input_schema, strict: false })) } : {}),
        ...(o.shape ? { text: { format: { type: 'json_schema', name: 'answer', schema: o.shape, strict: false } } } : {}),
      };
      return {
        async next(reply, signal): Promise<Turn> {
          if (reply && 'text' in reply) input.push({ role: 'user', content: reply.text });
          else if (reply) input.push(...reply.results.map((r) => ({ type: 'function_call_output', call_id: r.id, output: r.bad ? `Error: ${r.said}` : r.said })));
          const said = await post('/responses', { ...rest, input }, options, signal);
          const output: Json[] = Array.isArray(said.output) ? said.output : [];
          input.push(...output);
          const parts = output.filter((x) => x.type === 'message').flatMap((x) => (x.content ?? []) as Json[]);
          const calls = output.filter((x) => x.type === 'function_call').map((x) => ({ id: String(x.call_id), name: String(x.name), input: parse(x.arguments) }));
          const refused = parts.some((p) => p.type === 'refusal') || said.incomplete_details?.reason === 'content_filter';
          const cached = said.usage?.input_tokens_details?.cached_tokens ?? 0;
          return {
            text: parts.map((p) => (p.type === 'output_text' ? p.text : '')).join(''),
            calls,
            stop: refused ? 'refused' : said.status === 'incomplete' ? 'cut' : calls.length ? 'calls' : 'done',
            by: String(said.model ?? model),
            used: { input: (said.usage?.input_tokens ?? 0) - cached, cached, output: said.usage?.output_tokens ?? 0 },
          };
        },
      };
    },
  };
}
