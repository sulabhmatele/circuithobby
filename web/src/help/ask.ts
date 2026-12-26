// Asks one of the short questions (server/help.ts): with the visitor's own key straight from this
// browser, or else at the site's server.

import type { FaultAnswer, FoundPart, HelpAnswer, HelpLine, HelpRequest, Idea, PlanError } from '../../../server/protocol.ts';
import { ownKey, ownModel } from '../keys/own.ts';
import { asBase64 } from '../read/reader.ts';
import { prepareImage } from '../read/image.ts';
import type { PreparedImage } from '../read/image.ts';

export const MOST_PHOTOS = 4;

export class NoHelp extends Error {
  readonly why: PlanError;
  constructor(why: PlanError) {
    super(why);
    this.why = why;
  }
}

const WHY: Record<PlanError, string> = {
  off: 'This needs AI. Connect one here first, it takes a minute.',
  limit: "Today's free questions are used up. Add your own API key, or come back tomorrow.",
  'bad-request': "That couldn't be sent. Try fewer photos or fewer words.",
  busy: 'The AI is busy. Try again in a minute.',
  key: "Your AI provider didn't accept the key. Remove it and add it again.",
  credit: 'The account of your API key has no credit left.',
  refused: "The AI won't help with this one. Try saying it another way.",
  stuck: 'No answer came out of it. Try again.',
  'signed-out': 'Your sign-in on this computer is over. Sign in again.',
  'plan-limit': 'Your AI plan has reached its limit for now. Try again later, or use an API key.',
  'no-plan': "Your ChatGPT plan can't be used here: it may not include this, or your country or workspace may not allow it. Use a key instead.",
  model: "The AI model you chose can't do this: it has to see pictures. Choose another one.",
  unreachable: "Your AI provider couldn't be reached. Check your connection. Some providers don't take requests from a web page.",
  failed: 'Something went wrong. Check your connection and try again.',
};
export const whyNot = (e: unknown): PlanError => (e instanceof NoHelp ? e.why : 'failed');
export const whyText = (why: PlanError): string => WHY[why];

const stopped = () => new DOMException('Cancelled.', 'AbortError');

async function withOwnKey(asked: HelpRequest, signal: AbortSignal): Promise<HelpAnswer> {
  const [{ askOf, help }, { PlanFailed }, { catalog, basics }, model] = await Promise.all([import('../../../server/help.ts'), import('../../../server/ai.ts'), import('../data.ts'), ownModel()]);
  if (!model) throw new NoHelp('off');
  try {
    return await help(askOf(model), asked, { catalog, basics }, { signal });
  } catch (e) {
    throw new NoHelp(e instanceof PlanFailed ? e.why : 'failed');
  }
}

async function fromSite(asked: HelpRequest, signal: AbortSignal): Promise<HelpAnswer> {
  let line: HelpLine;
  try {
    const response = await fetch('/api/help', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(asked), signal });
    line = (await response.json()) as HelpLine;
  } catch {
    // No server here, or cut off.
    throw new NoHelp('failed');
  }
  if ('error' in line) throw new NoHelp(line.error);
  return line;
}

async function askHelp(asked: HelpRequest, signal: AbortSignal): Promise<HelpAnswer> {
  try {
    return await (ownKey() ? withOwnKey(asked, signal) : fromSite(asked, signal));
  } catch (e) {
    throw signal.aborted ? stopped() : e;
  }
}

const inBase64 = (photos: PreparedImage[]) => Promise.all(photos.map((p) => asBase64(p.blob)));

export async function partsIn(photos: PreparedImage[], signal: AbortSignal): Promise<{ parts: FoundPart[]; unclear: string[] }> {
  const said = await askHelp({ about: 'parts', images: await inBase64(photos) }, signal);
  if (!('parts' in said)) throw new NoHelp('failed');
  return said;
}

export async function ideasFor(have: string[], signal: AbortSignal): Promise<Idea[]> {
  const said = await askHelp({ about: 'ideas', have: have.join('\n').slice(0, 3000) }, signal);
  if (!('ideas' in said)) throw new NoHelp('failed');
  return said.ideas;
}

export async function faultOf(asked: Omit<Extract<HelpRequest, { about: 'fault' }>, 'about' | 'images'>, photos: PreparedImage[], signal: AbortSignal): Promise<FaultAnswer> {
  const said = await askHelp({ about: 'fault', ...asked, images: await inBase64(photos) }, signal);
  if (!('fault' in said)) throw new NoHelp('failed');
  return said.fault;
}

// As many of these files as there is room for, ready to send. The first that can't be opened stops it.
export async function preparedFrom(files: File[], room: number): Promise<PreparedImage[]> {
  const out: PreparedImage[] = [];
  try {
    for (const file of files.slice(0, room)) out.push(await prepareImage(file));
  } catch (e) {
    letGo(out);
    throw e;
  }
  return out;
}
export const letGo = (photos: PreparedImage[]) => photos.forEach((p) => URL.revokeObjectURL(p.url));
