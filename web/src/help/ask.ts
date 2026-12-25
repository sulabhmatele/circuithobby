// Asks one of the short questions (server/help.ts): with the visitor's own key straight from this
// browser, or else at the site's server.

import type { FaultAnswer, FoundPart, HelpAnswer, HelpLine, HelpRequest, Idea, PlanError } from '../../../server/protocol.ts';
import { ownClient, ownKey } from '../key.ts';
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
  off: 'This needs AI, and none is set up yet. Add your API key first.',
  limit: "Today's free questions are used up. Add your own API key, or come back tomorrow.",
  'bad-request': "That couldn't be sent. Try fewer photos or fewer words.",
  busy: 'The AI is busy. Try again in a minute.',
  key: "Your API key wasn't accepted. Check it in the AI settings.",
  credit: 'The account of your API key has no credit left.',
  refused: "The AI won't help with this one. Try saying it another way.",
  stuck: 'No answer came out of it. Try again.',
  'signed-out': "The AI program on this computer isn't signed in any more. Sign in again in a terminal.",
  'plan-limit': 'Your plan has reached its limit for now. Try again later, or use an API key.',
  failed: 'Something went wrong. Check your connection and try again.',
};
export const whyNot = (e: unknown): string => WHY[e instanceof NoHelp ? e.why : 'failed'];

const stopped = () => new DOMException('Cancelled.', 'AbortError');

async function withOwnKey(key: string, asked: HelpRequest, signal: AbortSignal): Promise<HelpAnswer> {
  const [{ help }, { askModel }, { PlanFailed }, { catalog, basics }, client] = await Promise.all([import('../../../server/help.ts'), import('../../../server/ask.ts'), import('../../../server/plan.ts'), import('../data.ts'), ownClient(key, 300_000)]);
  try {
    return await help(askModel(client), asked, { catalog, basics }, { signal });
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
    const key = ownKey();
    return await (key ? withOwnKey(key, asked, signal) : fromSite(asked, signal));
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
