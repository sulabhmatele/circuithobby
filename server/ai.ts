// One way to talk to any AI model, whoever makes it. What the site asks (a plan, a reading, a short
// question) is written once against `Model`; which provider answers depends on whose key is used:
// the site's on the server, or a visitor's own in their browser. Each provider is in a file of its own:
// ai-claude.ts for Anthropic, ai-open.ts for the rest.

import type { PlanError } from './protocol.ts';

// Which of a provider's models is asked. small: quick and cheap. medium: reads pictures closely.
// large: designs a circuit.
export type Size = 'small' | 'medium' | 'large';
export type Effort = 'low' | 'medium' | 'high' | 'xhigh' | 'max';

export interface Tool {
  name: string;
  description: string;
  // A JSON schema.
  input_schema: object;
}

export interface Opening {
  system: string;
  text: string;
  // JPEGs, in base64.
  images?: string[];
  tools?: Tool[];
  // The JSON schema the answer must have. Not every model keeps to it: check what comes back.
  shape?: object;
  size: Size;
  effort: Effort;
  // Thinking counts too.
  maxTokens: number;
}

export interface Call {
  id: string;
  name: string;
  // What the model gave, which may be no object at all.
  input: unknown;
}

export interface Turn {
  text: string;
  calls: Call[];
  // cut: it ran out of room.
  stop: 'done' | 'calls' | 'refused' | 'cut';
  // For the log: which model answered, and the tokens it took.
  by: string;
  used: { input: number; cached: number; output: number };
}

// What the model is told next: the result of every call it made, or words.
export type Reply = { results: { id: string; said: string; bad: boolean }[] } | { text: string };

export interface Chat {
  // The first call asks what the chat was opened with. Throws PlanFailed when there is no answer.
  next(reply?: Reply, signal?: AbortSignal): Promise<Turn>;
}

export interface Model {
  start(opening: Opening): Chat;
}

// Why there is no answer, in the few ways that someone can do something about. `detail` is the provider's
// own words, for the log.
export class PlanFailed extends Error {
  readonly why: PlanError;
  constructor(why: PlanError, detail?: string) {
    super(detail ?? why);
    this.why = why;
  }
}

export const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

export const tokensOf = ({ by, used }: Turn): string => `by ${by}: ${used.input} in, ${used.cached} cached, ${used.output} out`;

// The JSON in an answer, also where a model puts it in a code fence or says something around it.
export function jsonIn(text: string): unknown {
  const fenced = /```(?:json)?\s*\n([\s\S]*?)\n\s*```/.exec(text)?.[1];
  const from = text.search(/[{[]/);
  const to = Math.max(text.lastIndexOf('}'), text.lastIndexOf(']'));
  for (const candidate of [text, fenced, from >= 0 && to > from ? text.slice(from, to + 1) : undefined]) {
    if (candidate === undefined) continue;
    try {
      return JSON.parse(candidate);
    } catch {
      // The next one.
    }
  }
  return undefined;
}

export interface Question extends Omit<Opening, 'tools' | 'maxTokens'> {
  shape: object;
  maxTokens?: number;
}

// One question with a JSON answer. The answer is not checked against the shape here.
export async function askJson(model: Model, question: Question, { signal, log }: { signal?: AbortSignal; log?: (line: string) => void } = {}): Promise<unknown> {
  const turn = await model.start({ maxTokens: 16_000, ...question }).next(undefined, signal);
  log?.(`answered ${tokensOf(turn)}, ${turn.stop}`);
  if (turn.stop === 'refused') throw new PlanFailed('refused');
  const answer = turn.stop === 'done' ? jsonIn(turn.text) : undefined;
  if (answer === undefined) throw new PlanFailed('failed', 'The answer is not whole JSON.');
  return answer;
}
