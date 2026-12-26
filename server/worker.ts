// The site on Cloudflare: the built pages, the reader at /api/read, the helper at /api/plan, the free
// sketch at /api/taste, short links at /api/links and /s/, the MCP server for AI clients at /mcp, and the day's counts of what is
// used at /api/usage (usage.ts). The app's own files are answered here too, so that only one that was
// found is kept by browsers (assets.ts).
//
// It is made to run on Cloudflare's free plan, where a request to the worker gets 10 ms of computing.
// Reading the parts catalog or laying out a board takes longer, so those requests are answered in
// a Durable Object (Heavy), which Cloudflare gives 30 seconds.

import { DurableObject } from 'cloudflare:workers';
import { keptIfFound } from './assets.ts';
import { handleHelp, siteAsk } from './help.ts';
import { capsFrom, giveBack, HELP_PRICE, nameFor, PLAN_PRICE, PRICE, spend } from './limits.ts';
import { handleLink, LINK_CAPS, openLink } from './links.ts';
import type { Database } from './links.ts';
import type { Caps } from './limits.ts';
import { handleMcp, MCP_CAPS } from './mcp.ts';
import { handlePlan } from './plan.ts';
import type { PlanEnv } from './plan.ts';
import { fromHere, handleRead } from './read.ts';
import { handleTaste, READY_FILE, TASTE_CAPS } from './taste.ts';
import type { CloudflareAi, Ready } from './taste.ts';
import { CATALOG_FILE, libraryFrom } from './tools.ts';
import type { CatalogFiles, Library } from './tools.ts';
import { count, countryOf, eventsOf, handleUsage, USAGE_CAPS } from './usage.ts';
import type { UsageEvent } from './usage.ts';

interface Env extends PlanEnv {
  ASSETS: { fetch(request: Request): Promise<Response> };
  READS: {
    getByName(name: string): {
      take(network: string, caps: Caps, cents: number): Promise<boolean>;
      giveBack(network: string, cents: number): Promise<boolean>;
      seen(network: string, caps: Caps): Promise<'first' | 'again' | 'no'>;
      secret(): Promise<string>;
    };
  };
  HEAVY: { getByName(name: string): { fetch(request: Request): Promise<Response> } };
  // Cloudflare's own models, for a sketch without a key. Without it there are none.
  AI?: CloudflareAi;
  // Without it, the site shares long links only.
  LINKS?: Database;
}

const DAY = 24 * 60 * 60 * 1000;

// What needs the parts catalog, or passes pictures on.
const HEAVY = ['/api/links', '/api/plan', '/api/help', '/mcp'];
const isHeavy = (request: Request, pathname: string) => HEAVY.includes(pathname) || (pathname === '/api/read' && request.method === 'POST');
// Where the request came from, told to the Durable Object. The worker always writes it itself.
const COUNTRY = 'x-from-country';

// The day's secret for the names of networks (limits.ts), asked for once a day by each copy of the worker.
let secret: { day: string; is: Promise<string> } | undefined;
function secretOf(env: Env, day: string): Promise<string> {
  if (secret?.day !== day) {
    const is = env.READS.getByName(`secret ${day}`).secret();
    secret = { day, is };
    // The next request tries again.
    is.catch(() => (secret = undefined));
  }
  return secret.is;
}

// The parts catalog for the MCP server, fetched from the built site once by each copy of the worker.
let library: Promise<Library> | undefined;
function libraryOf(env: Env, url: string): Promise<Library> {
  if (!library) {
    library = env.ASSETS.fetch(new Request(new URL(`/${CATALOG_FILE}`, url))).then(async (r) => {
      if (!r.ok) throw new Error(`The catalog file answered ${r.status}`);
      return libraryFrom((await r.json()) as CatalogFiles);
    });
    // The next request tries again.
    library.catch(() => (library = undefined));
  }
  return library;
}

// The ready projects, for the free sketch, kept in the same way.
let ready: Promise<Ready[]> | undefined;
function readyOf(env: Env, url: string): Promise<Ready[]> {
  if (!ready) {
    ready = env.ASSETS.fetch(new Request(new URL(`/${READY_FILE}`, url))).then((r) => {
      if (!r.ok) throw new Error(`The file of ready projects answered ${r.status}`);
      return r.json() as Promise<Ready[]>;
    });
    ready.catch(() => (ready = undefined));
  }
  return ready;
}

// What was spent in one day. It is all in one place, so two reads at once can't both take the last of it.
export class Reads extends DurableObject<Env> {
  async take(network: string, caps: Caps, cents: number): Promise<boolean> {
    const { storage } = this.ctx;
    if ((await storage.get('all')) === undefined) await storage.setAlarm(Date.now() + DAY);
    return spend({ get: (k) => storage.get<number>(k), put: (k, n) => storage.put(k, n) }, network, caps, cents);
  }

  // Something taken by mistake, such as a report.
  async giveBack(network: string, cents: number): Promise<boolean> {
    const { storage } = this.ctx;
    return giveBack({ get: (k) => storage.get<number>(k), put: (k, n) => storage.put(k, n) }, network, cents);
  }

  // One more thing a network did today: 'first' if it is its first, 'no' past the limit.
  async seen(network: string, caps: Caps): Promise<'first' | 'again' | 'no'> {
    const { storage } = this.ctx;
    if ((await storage.get('all')) === undefined) await storage.setAlarm(Date.now() + DAY);
    const first = (await storage.get(`n:${network}`)) === undefined;
    if (!(await spend({ get: (k) => storage.get<number>(k), put: (k, n) => storage.put(k, n) }, network, caps, 1))) return 'no';
    return first ? 'first' : 'again';
  }

  // Made at random when the day's first request needs it, and gone with the day.
  async secret(): Promise<string> {
    const { storage } = this.ctx;
    const kept = await storage.get<string>('secret');
    if (kept) return kept;
    const made = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('');
    await storage.put('secret', made);
    await storage.setAlarm(Date.now() + DAY);
    return made;
  }

  // The day is over.
  async alarm(): Promise<void> {
    await this.ctx.storage.deleteAll();
  }
}

interface Context {
  waitUntil(promise: Promise<unknown>): void;
}

// Answers what takes more computing than the worker itself gets. It keeps nothing.
export class Heavy extends DurableObject<Env> {
  async fetch(request: Request): Promise<Response> {
    return serve(request, this.env, this.ctx, request.headers.get(COUNTRY) ?? 'XX');
  }
}

export default {
  async fetch(request: Request, env: Env, ctx: Context): Promise<Response> {
    const country = countryOf(request);
    if (!isHeavy(request, new URL(request.url).pathname)) return serve(request, env, ctx, country);
    const passed = new Request(request);
    passed.headers.set(COUNTRY, country);
    // One for each network, so that nobody waits for someone else's board. The address is in the
    // name only as the day's hash of it.
    const address = request.headers.get('cf-connecting-ip') ?? '';
    const day = new Date().toISOString().slice(0, 10);
    return env.HEAVY.getByName(await nameFor(address, day, await secretOf(env, day))).fetch(passed);
  },
};

async function serve(request: Request, env: Env, ctx: Context, country: string): Promise<Response> {
  const url = new URL(request.url);
  const { pathname } = url;
  const day = new Date().toISOString().slice(0, 10);
  // Counted once the answer has gone: a count that fails is lost, and nothing else is.
  const used = (...events: UsageEvent[]) => ctx.waitUntil(Promise.all(events.map((e) => count(env.LINKS, day, e, country))).catch(() => {}));
  const usedBy = (response: Response): Response => {
    if (response.ok) ctx.waitUntil(response.clone().json().then((a) => Promise.all(eventsOf(a).map((e) => count(env.LINKS, day, e, country)))).catch(() => {}));
    return response;
  };
  if (pathname.startsWith('/assets/')) return keptIfFound(await env.ASSETS.fetch(request));
  if (pathname.startsWith('/s/')) {
    const opened = await openLink(pathname.slice(3), env.LINKS);
    if (opened.headers.get('location') !== '/#/c/') used('open');
    return opened;
  }
  if (!['/api/read', '/api/plan', '/api/help', '/api/taste', '/api/links', '/api/usage', '/mcp'].includes(pathname)) return env.ASSETS.fetch(request);
  // No count, no read: when the counts can't be reached, nothing is spent.
  const networkName = async () => {
    const address = request.headers.get('cf-connecting-ip');
    return address ? nameFor(address, day, await secretOf(env, day)) : undefined;
  };
  const take = async (counts: string, caps: Caps, amount: number) => {
    const network = await networkName();
    if (!network) return false;
    return env.READS.getByName(counts).take(network, caps, amount);
  };
  // Takes as `take` does, and counts `event` when it could.
  const takeAndCount = async (event: UsageEvent, counts: string, caps: Caps, amount: number) => {
    const taken = await take(counts, caps, amount);
    if (taken) used(event);
    return taken;
  };
  if (pathname === '/api/usage') {
    if (!fromHere(request)) return new Response(null, { status: 403 });
    return handleUsage(request, {
      db: env.LINKS,
      day,
      country,
      take: async () => {
        const network = await networkName();
        return network ? env.READS.getByName(`usage ${day}`).seen(network, USAGE_CAPS) : 'no';
      },
    });
  }
  if (pathname === '/mcp') {
    return handleMcp(request, { library: () => libraryOf(env, request.url), take: () => takeAndCount('mcp', `mcp ${day}`, MCP_CAPS, 1), log: (line) => console.log(line) });
  }
  if (pathname === '/api/links') {
    if (!fromHere(request)) return Response.json({ error: 'bad-request' }, { status: 403 });
    return usedBy(
      await handleLink(request, {
        db: env.LINKS,
        catalog: async () => (await libraryOf(env, request.url)).catalog,
        take: () => take(`links ${day}`, LINK_CAPS, 1),
      }),
    );
  }
  if (pathname === '/api/taste') {
    const counts = `taste ${day}`;
    return handleTaste(request, {
      ai: env.AI,
      ready: () => readyOf(env, request.url),
      take: (neurons) => takeAndCount('taste', counts, TASTE_CAPS, neurons),
      giveBack: async (neurons) => {
        const network = await networkName();
        if (network) await env.READS.getByName(counts).giveBack(network, neurons);
      },
      log: (line) => console.log(line),
    });
  }
  if (pathname === '/api/help') {
    return handleHelp(request, {
      library: () => libraryOf(env, request.url),
      ask: siteAsk(env),
      take: (about) => take(day, capsFrom(env), HELP_PRICE[about]),
      log: (line) => console.log(line),
    });
  }
  if (pathname === '/api/plan') {
    return handlePlan(request, env, {
      library: () => libraryOf(env, request.url),
      take: () => takeAndCount('plan', day, capsFrom(env), PLAN_PRICE),
      log: (line) => console.log(line),
    });
  }
  return handleRead(request, env, {
    taste: !!env.AI,
    // The first look is one photo read; the closer look is the costly one.
    take: async (look) => {
      const taken = await take(day, capsFrom(env), PRICE[look]);
      if (taken && look === 1) used('read');
      if (taken && look === 3) used('closer');
      return taken;
    },
    log: (line) => console.log(line),
  });
}
