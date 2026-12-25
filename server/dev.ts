// The reader on your own computer, while developing: /api/read on the Vite server. The key is read
// from .env.local in the repository root, each time, so a change there needs no restart. The MCP
// server at /mcp, with the catalog read from its files. And short links, the community and the
// usage counts, kept in memory until the dev server stops.
//
// Someone signed in here with their ChatGPT plan uses that (chatgpt.ts). Without that and without a key,
// someone signed in to Claude Code on this computer can use that (claude-code.ts).

import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { parseEnv } from 'node:util';
import type { Plugin } from 'vite';
import { readCatalogFiles } from './catalog-files.ts';
import { askJson, PlanFailed } from './ai.ts';
import { chatGpt } from './chatgpt.ts';
import { askWithClaudeCode, claudeCodeState, lookWithClaudeCode, planWithClaudeCode } from './claude-code.ts';
import { handleHelp, siteAsk } from './help.ts';
import { capsFrom, HELP_PRICE, PLAN_PRICE, PRICE, spend } from './limits.ts';
import { handleCommunity, handleLink, handleMark, openLink } from './links.ts';
import { handleMcp, MCP_CAPS } from './mcp.ts';
import { handlePlan, makePlan } from './plan.ts';
import { fromHere, handleRead, lookAt } from './read.ts';
import { d1On } from './sqlite.ts';
import { handleUsage } from './usage.ts';
import type { Ask } from './help.ts';
import type { HandlePlan, PlanEnv } from './plan.ts';
import type { ChatGptState, ClaudeCodeState } from './protocol.ts';
import type { ReadOptions } from './read.ts';
import { libraryFrom } from './tools.ts';
import type { Library } from './tools.ts';

// Only this file, never what the machine has set: it must be plain whose credit is spent.
interface Settings extends PlanEnv {
  CLAUDE_CODE?: string;
}

function settings(): Settings {
  try {
    return parseEnv(readFileSync(new URL('../.env.local', import.meta.url), 'utf8').replace(/^﻿/, '')) as Settings;
  } catch {
    return {};
  }
}

async function asRequest(req: IncomingMessage, path: string, signal: AbortSignal): Promise<Request> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) if (typeof value === 'string' && !name.startsWith(':')) headers.set(name, value);
  const withBody = req.method !== 'GET' && req.method !== 'HEAD';
  return new Request(`http://${req.headers.host}${path}`, { method: req.method, headers, body: withBody ? Buffer.concat(chunks) : undefined, signal });
}

async function answer(res: ServerResponse, response: Response): Promise<void> {
  res.statusCode = response.status;
  response.headers.forEach((value, name) => res.setHeader(name, value));
  // As it comes: a plan says how far it is.
  for await (const piece of response.body ?? []) res.write(piece);
  res.end();
}

// Whether the browser is on this computer. Another one on the network must not be answered from the
// plan of whoever is signed in here.
export function onThisComputer(address: string | undefined, host: string | undefined): boolean {
  if (!/^(127\.\d+\.\d+\.\d+|::1|::ffff:127\.\d+\.\d+\.\d+)$/.test(address ?? '')) return false;
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host ?? '');
}

// How Claude Code stands, or nothing when it has no part in this: a key is set, it is turned off in
// .env.local, or the browser is on another computer.
async function claudeCodeFor(req: IncomingMessage, env: Settings): Promise<ClaudeCodeState | undefined> {
  if (env.ANTHROPIC_API_KEY?.trim() || env.CLAUDE_CODE?.trim() === 'off') return undefined;
  return onThisComputer(req.socket.remoteAddress, req.headers.host) ? claudeCodeState() : undefined;
}

const gpt = chatGpt();

// Someone's own AI plan, used from this computer. It costs the site nothing, so no daily limit counts.
interface OwnPlan {
  look: NonNullable<ReadOptions['instead']>;
  plan: NonNullable<HandlePlan['instead']>;
  ask: Ask;
}
const byChatGpt: OwnPlan = {
  look: async (picture, how) => {
    try {
      return await lookAt(await gpt.model(), picture, how);
    } catch (e) {
      how.log?.(`ChatGPT plan: ${e instanceof Error ? e.message : 'unknown'}`);
      return { error: e instanceof PlanFailed && e.why === 'busy' ? 'busy' : 'off' };
    }
  },
  plan: async (asked, options) => makePlan(await gpt.model(), asked, options),
  ask: async (question, options) => askJson(await gpt.model(), question, options),
};
const byClaudeCode: OwnPlan = { look: lookWithClaudeCode, plan: planWithClaudeCode, ask: askWithClaudeCode() };

// Which plan answers this browser, if any, and what it can be told about them. The one signed in to on the
// site itself was chosen here, so it goes first.
async function ownPlanFor(req: IncomingMessage, env: Settings): Promise<{ by?: OwnPlan; chatgpt?: ChatGptState; claudeCode?: ClaudeCodeState }> {
  if (!onThisComputer(req.socket.remoteAddress, req.headers.host)) return {};
  const chatgpt = gpt.state();
  if (chatgpt === 'ready') return { by: byChatGpt, chatgpt };
  const claudeCode = await claudeCodeFor(req, env);
  return { chatgpt, claudeCode, ...(claudeCode === 'ready' ? { by: byClaudeCode } : {}) };
}

// Signs in with a ChatGPT plan, and out again. Only for the site's own page in a browser on this computer.
export async function handleChatGpt(request: Request, account: Pick<typeof gpt, 'begin' | 'signOut'>, log?: (line: string) => void): Promise<Response> {
  const say = (body: object, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
  if (request.method !== 'POST' || !fromHere(request) || !request.headers.get('content-type')?.startsWith('application/json')) return say({ error: 'bad-request' }, 400);
  const asked = (await request.json().catch(() => undefined)) as { do?: unknown; hash?: unknown } | undefined;
  if (asked?.do === 'sign-out') return say({ told: await account.signOut() });
  if (asked?.do !== 'sign-in') return say({ error: 'bad-request' }, 400);
  // Back to the screen they left from.
  const hash = typeof asked.hash === 'string' && /^#[\w/-]{0,60}$/.test(asked.hash) ? asked.hash : '';
  return say({ url: await account.begin((how) => `${new URL(request.url).origin}/?chatgpt=${how}${hash}`, log) });
}

type Middlewares = { use: (path: string, f: (req: IncomingMessage, res: ServerResponse, next: () => void) => void) => unknown };

// Nothing is returned: Vite would take a returned function for one to call later. Only the path
// itself is served, as on Cloudflare: /mcp, and not /mcp/anything.
function mount(middlewares: Middlewares, path: string, serve: (req: IncomingMessage, res: ServerResponse) => Promise<void>): void {
  middlewares.use(path, (req, res, next) => {
    if (!/^\/?(\?.*)?$/.test(req.url ?? '')) return next();
    serve(req, res).catch(() => {
      res.statusCode = 500;
      res.end();
    });
  });
}

export function readerInDev(): Plugin {
  const counts = new Map<string, number>();
  const serve = async (req: IncomingMessage, res: ServerResponse) => {
    const gone = new AbortController();
    res.on('close', () => !res.writableEnded && gone.abort());
    const env = settings();
    const day = new Date().toISOString().slice(0, 10);
    const { by, chatgpt, claudeCode } = await ownPlanFor(req, env);
    const response = await handleRead(await asRequest(req, '/api/read', gone.signal), env, {
      claudeCode,
      chatgpt,
      ...(by ? { instead: by.look } : {}),
      // The caps are on what a key spends.
      take: async (look) => !!by || spend({ get: (k) => counts.get(day + k), put: (k, n) => void counts.set(day + k, n) }, 'here', { ...capsFrom(env), network: Infinity }, PRICE[look]),
      log: (line) => console.log(line),
    });
    await answer(res, response);
  };
  let library: Library | undefined;
  const plan = async (req: IncomingMessage, res: ServerResponse) => {
    const gone = new AbortController();
    res.on('close', () => !res.writableEnded && gone.abort());
    const env = settings();
    const day = new Date().toISOString().slice(0, 10);
    const { by } = await ownPlanFor(req, env);
    const response = await handlePlan(await asRequest(req, '/api/plan', gone.signal), env, {
      library: async () => (library ??= libraryFrom(readCatalogFiles())),
      ...(by ? { instead: by.plan } : {}),
      take: async () => !!by || spend({ get: (k) => counts.get(day + k), put: (k, n) => void counts.set(day + k, n) }, 'here', { ...capsFrom(env), network: Infinity }, PLAN_PRICE),
      log: (line) => console.log(line),
    });
    await answer(res, response);
  };
  const help = async (req: IncomingMessage, res: ServerResponse) => {
    const gone = new AbortController();
    res.on('close', () => !res.writableEnded && gone.abort());
    const env = settings();
    const day = new Date().toISOString().slice(0, 10);
    const { by } = await ownPlanFor(req, env);
    const response = await handleHelp(await asRequest(req, '/api/help', gone.signal), {
      library: async () => (library ??= libraryFrom(readCatalogFiles())),
      ask: by ? by.ask : siteAsk(env),
      own: !!by,
      take: async (about) => !!by || spend({ get: (k) => counts.get(day + k), put: (k, n) => void counts.set(day + k, n) }, 'here', { ...capsFrom(env), network: Infinity }, HELP_PRICE[about]),
      log: (line) => console.log(line),
    });
    await answer(res, response);
  };
  const use = (middlewares: Middlewares) => {
    mount(middlewares, '/api/read', serve);
    mount(middlewares, '/api/help', help);
    mount(middlewares, '/api/plan', plan);
    mount(middlewares, '/api/chatgpt', async (req, res) => {
      if (!onThisComputer(req.socket.remoteAddress, req.headers.host)) {
        res.statusCode = 404;
        res.end();
        return;
      }
      await answer(res, await handleChatGpt(await asRequest(req, '/api/chatgpt', new AbortController().signal), gpt, (line) => console.log(line)));
    });
  };
  return {
    name: 'circuithobbyhub-reader',
    configureServer: (server) => use(server.middlewares),
    configurePreviewServer: (server) => use(server.middlewares),
  };
}

export function mcpInDev(): Plugin {
  const counts = new Map<string, number>();
  // Read once: a change to a part's file needs a restart of the dev server.
  let library: Library | undefined;
  const serve = async (req: IncomingMessage, res: ServerResponse) => {
    const gone = new AbortController();
    res.on('close', () => !res.writableEnded && gone.abort());
    const day = new Date().toISOString().slice(0, 10);
    const response = await handleMcp(await asRequest(req, '/mcp', gone.signal), {
      library: async () => (library ??= libraryFrom(readCatalogFiles())),
      take: () => spend({ get: (k) => counts.get(day + k), put: (k, n) => void counts.set(day + k, n) }, 'here', { ...MCP_CAPS, network: Infinity }, 1),
      log: (line) => console.log(line),
    });
    await answer(res, response);
  };
  return {
    name: 'circuithobbyhub-mcp',
    configureServer: (server) => mount(server.middlewares, '/mcp', serve),
    configurePreviewServer: (server) => mount(server.middlewares, '/mcp', serve),
  };
}

export function linksInDev(): Plugin {
  const db = d1On(new DatabaseSync(':memory:'));
  let library: Library | undefined;
  const catalog = async () => (library ??= libraryFrom(readCatalogFiles())).catalog;
  const use = (middlewares: Middlewares) => {
    mount(middlewares, '/api/links', async (req, res) => {
      const gone = new AbortController();
      await answer(res, await handleLink(await asRequest(req, '/api/links', gone.signal), { db, catalog, take: async () => true }));
    });
    mount(middlewares, '/api/community/mark', async (req, res) => {
      const gone = new AbortController();
      await answer(res, await handleMark(await asRequest(req, '/api/community/mark', gone.signal), { db, catalog, take: async () => true, giveBack: async () => true }));
    });
    mount(middlewares, '/api/usage', async (req, res) => {
      const gone = new AbortController();
      const day = new Date().toISOString().slice(0, 10);
      await answer(res, await handleUsage(await asRequest(req, '/api/usage', gone.signal), { db, day, country: 'XX', take: async () => 'again' }));
    });
    mount(middlewares, '/api/community', async (req, res) => answer(res, await handleCommunity(new URL(`http://${req.headers.host}/api/community${req.url ?? ''}`), db)));
    middlewares.use('/s', (req, res, next) => {
      const name = /^\/([^/?]*)$/.exec(req.url ?? '')?.[1];
      if (name === undefined) return next();
      openLink(name, db).then((r) => answer(res, r), next);
    });
  };
  return {
    name: 'circuithobbyhub-links',
    configureServer: (server) => use(server.middlewares),
    configurePreviewServer: (server) => use(server.middlewares),
  };
}
