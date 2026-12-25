// Gets a plan for what someone wants to make: with their own key straight from this browser, or from
// the site's server where the site has a key.

import type { Plan, PlanError, PlanLine, PlanRequest, PlanStep } from '../../../server/protocol.ts';
import type { Model } from '../../../server/ai.ts';
import { ownModel } from '../keys/own.ts';

export class NoPlan extends Error {
  readonly why: PlanError;
  constructor(why: PlanError) {
    super(why);
    this.why = why;
  }
}

const stopped = () => new DOMException('Planning was cancelled.', 'AbortError');

async function withOwnKey(ai: Model, asked: PlanRequest, signal: AbortSignal, onStep: (step: PlanStep) => void): Promise<Plan> {
  const [{ makePlan, whyFailed }, { catalog, basics }] = await Promise.all([import('../../../server/plan.ts'), import('../data.ts')]);
  try {
    return await makePlan(ai, asked, { library: { catalog, basics }, signal, onStep });
  } catch (e) {
    if (signal.aborted) throw stopped();
    throw new NoPlan(whyFailed(e));
  }
}

// The lines of an answer as they come in, whatever pieces they come in.
export async function* linesOf(body: ReadableStream<Uint8Array>): AsyncGenerator<PlanLine> {
  const reader = body.getReader();
  const text = new TextDecoder();
  let rest = '';
  for (;;) {
    const { done, value } = await reader.read();
    rest += done ? text.decode() : text.decode(value, { stream: true });
    const lines = rest.split('\n');
    rest = done ? '' : lines.pop()!;
    for (const line of lines) if (line.trim()) yield JSON.parse(line) as PlanLine;
    if (done) return;
  }
}

async function fromSite(asked: PlanRequest, signal: AbortSignal, onStep: (step: PlanStep) => void): Promise<Plan> {
  try {
    const response = await fetch('/api/plan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(asked), signal });
    if (response.body) {
      for await (const line of linesOf(response.body)) {
        if ('plan' in line) return line.plan;
        if ('error' in line) throw new NoPlan(line.error);
        onStep(line.step);
      }
    }
  } catch (e) {
    if (signal.aborted) throw stopped();
    if (e instanceof NoPlan) throw e;
  }
  // Cut off before the plan came.
  throw new NoPlan('failed');
}

export async function plan(asked: PlanRequest, signal: AbortSignal, onStep: (step: PlanStep) => void): Promise<Plan> {
  const ai = await ownModel();
  return ai ? withOwnKey(ai, asked, signal, onStep) : fromSite(asked, signal, onStep);
}
