// What the site and the reader say to each other at /api/read.
//
// GET asks if the reader is on. POST sends a picture and gets a reading, which the site then
// checks against the catalog like any other answer.

import type { Circuit } from '../core/src/circuit.ts';

export interface ReadStatus {
  ready: boolean;
  // Someone without a key can ask for a sketch of their idea (/api/taste).
  taste?: true;
  // Only on a site that someone runs on their own computer, and only for them: whether the Claude Code
  // there can be used. With 'ready' it is used, and no key is.
  claudeCode?: ClaudeCodeState;
  // There too: whether they are signed in with their ChatGPT plan. With 'ready' that goes first.
  chatgpt?: ChatGptState;
}

export type ClaudeCodeState = 'ready' | 'signed-out' | 'missing';
export type ChatGptState = 'ready' | 'signed-out';

export interface ReadRequest {
  // A JPEG, in base64.
  image: string;
  look: Look;
}

// 0 is a quick look at which way the page lies, made first. 1 and 2 are the two cheap looks made at
// once. 3 is the closer look when those two differ.
export type Look = 0 | 1 | 2 | 3;

// off: no key, or the provider won't take it (no credit left, say). limit: today's money is spent.
// busy: the provider is too busy. unreadable: it looked, and gave no reading. key: the visitor's own provider
// won't take their key, their credit or the model they chose.
export type ReadError = 'off' | 'key' | 'limit' | 'busy' | 'unreadable' | 'bad-request' | 'failed';

export type ReadAnswer = { reading: unknown } | { error: ReadError };

// And at /api/plan: what someone wants to make and the parts they have, which gets a plan (plan.ts).
export interface PlanRequest {
  want: string;
  have: string;
  // Photos of the parts, as JPEGs in base64.
  images: string[];
}

export type PlanStep = 'thinking' | 'parts' | 'checking' | 'mending';

// key, credit: the provider won't take the key, or it has no credit left. refused: the model declined.
// stuck: it found no circuit that passes the checks. signed-out, plan-limit, no-plan: on one's own
// computer, the sign-in to someone's AI plan is over, the plan is used up for now, or it can't be used here. model: the visitor's provider has no such model, or it
// can't look at pictures or use tools. unreachable: the provider couldn't be reached from the browser.
export type PlanError = 'off' | 'limit' | 'bad-request' | 'busy' | 'key' | 'credit' | 'refused' | 'stuck' | 'signed-out' | 'plan-limit' | 'no-plan' | 'model' | 'unreachable' | 'failed';

export interface Finding {
  severity: string;
  message: string;
}

export interface Plan {
  title: string;
  summary: string;
  // None when nothing of it can be wired on a breadboard: leftOut says why.
  circuit?: Circuit;
  // What the checks still say about the circuit.
  findings: Finding[];
  // Must: it doesn't work without it. Nice: it makes it better, and can be left out.
  missing: { part: string; why: string; need: 'must' | 'nice' }[];
  swaps: { usual: string; used: string; effect: string }[];
  leftOut: string[];
  offBoard: string[];
  notes: string[];
  program?: { language: string; code: string };
}

// The answer is one of these on each line; the last one has the plan or the error.
export type PlanLine = { step: PlanStep } | { plan: Plan } | { error: PlanError };

// And at /api/help: three short questions (help.ts). Which parts are in these photos, what can be made
// with these parts, and why does this finished build not work.
export type HelpRequest =
  | { about: 'parts'; images: string[] }
  | { about: 'ideas'; have: string }
  | {
      about: 'fault';
      circuit: Circuit;
      // What it does or doesn't do, in their words.
      wrong: string;
      program?: { language: string; code: string };
      // What they measured or tried, a line each.
      tried?: string[];
      // What was said before this, oldest first.
      before?: { wrong: string; answer: string }[];
      // Photos of the build.
      images?: string[];
    };

export interface FoundPart {
  // As it is put in the list of parts: "LED, red", "Resistor 330 Ω".
  name: string;
  count: number;
  // It can't be told for certain: they are asked.
  sure: boolean;
  // Why not, or how to tell.
  note?: string;
  // What else it may be.
  or: string[];
  // Its id in the catalog, where it is there.
  id?: string;
}

export interface Idea {
  title: string;
  about: string;
  // Must-have parts that are not in their list.
  needs: string[];
  level: 'easy' | 'medium' | 'hard';
}

export interface Cause {
  title: string;
  why: string;
  // How to find out if it is this, and what to do then.
  check: string;
  fix: string;
  // The parts of the circuit it is about.
  refs: string[];
}

export interface FaultAnswer {
  summary: string;
  // The likeliest first.
  causes: Cause[];
  // A small program that tells more.
  program?: { language: string; code: string; see: string };
  // What they should answer to get further.
  ask?: string;
}

export type HelpAnswer = { parts: FoundPart[]; unclear: string[] } | { ideas: Idea[] } | { fault: FaultAnswer };
export type HelpLine = HelpAnswer | { error: PlanError };

// And at /api/taste, without a key: what someone wants to make, in a few words, which gets a short sketch
// of it (taste.ts). ready: the ready project that comes closest.
export interface Taste {
  title: string;
  how: string;
  parts: string[];
  ready?: string;
}
// limit: today's free answers are used up. not-this: it isn't something to build with electronics.
export type TasteError = 'off' | 'limit' | 'busy' | 'bad-request' | 'not-this' | 'failed';
export type TasteAnswer = { taste: Taste } | { error: TasteError };

// And at /api/links: a share code, which gets a short name. The short link is /s/ and that name.
// With `post`, the circuit is shown on the community page too, under that title.
export interface LinkRequest {
  code: string;
  post?: { title: string; topics: Topic[] };
}

// `posted` answers a post: false when the circuit was taken off the community page before.
export type LinkAnswer = { name: string; posted?: boolean } | { error: 'broken' | 'too-big' | 'limit' | 'off' | 'bad-request' | 'title' };

// What a circuit on the community page can be about, besides its parts. At most MAX_TOPICS each.
export const TOPICS = ['LED', 'Timer', 'Logic', 'Counter', 'Amplifier', 'Sensor', 'Motor', 'Sound', 'Power', 'Microcontroller', 'Lab sheet'] as const;
export type Topic = (typeof TOPICS)[number];
export const MAX_TOPICS = 3;
export const TITLE_LENGTH = { min: 3, max: 80 };

// A title as it is shown: one line, no links in it. Undefined when it can't be shown. The page
// names a posted circuit by it too, so the two always agree.
export function titleOf(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const title = raw.normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim();
  if ([...title].length < TITLE_LENGTH.min || [...title].length > TITLE_LENGTH.max) return undefined;
  if (/https?:|www\.|\.(com|net|org|io|ly|me|xyz|ru|tk)\b|@/i.test(title)) return undefined;
  return title;
}

// GET /api/community?topic=&q=&sort=&from=: the newest circuits first, or the most built, a page
// at a time.
export interface Posted {
  name: string;
  title: string;
  topics: Topic[];
  // When it was posted, as an ISO time.
  posted: string;
  code: string;
  // How many said it works once they built it.
  built: number;
}
const SORTS = ['new', 'built'] as const;
export type Sort = (typeof SORTS)[number];

// POST /api/community/mark: a circuit someone built and found working, or one that should not be
// on the community page. Unknown when it is not on the page.
// With undo, takes back the one this network made today: not-marked when it made none.
export interface MarkRequest {
  code: string;
  mark: 'built' | 'report';
  undo?: boolean;
}
export type MarkAnswer = { built: number } | { reported: true } | { undone: true } | { error: 'unknown' | 'broken' | 'limit' | 'not-marked' | 'off' | 'bad-request' };
// The first page also says how many circuits are on the page in all, and about each topic.
export interface Counts {
  all: number;
  topics: Record<Topic, number>;
}
export type CommunityAnswer = { circuits: Posted[]; more: boolean; counts?: Counts } | { error: 'off' };
