// The helper behind "Describe it": someone says what they want to make and which parts they have,
// with photos if they like, and a model designs a circuit for it. The model never has the last word on
// a pin or a wire: it looks parts up in the verified catalog, and a circuit it hands over must
// pass the same checks and fit the same breadboard as any other (tools.ts), or it gets it back
// with what was wrong.
//
// It runs in one of two places. With someone's own key it runs in their browser, and the key goes
// to the provider and nowhere else. With the site's key it runs on the server (handlePlan).

import Anthropic from '@anthropic-ai/sdk';
import { cameraGuide } from '../core/src/cameras.ts';
import type { Circuit } from '../core/src/circuit.ts';
import type { Plan, PlanError, PlanLine, PlanRequest, PlanStep, Finding } from './protocol.ts';
import { fromHere } from './read.ts';
import type { ReadEnv } from './read.ts';
import { callTool, readCircuit, TOOLS } from './tools.ts';
import type { Library } from './tools.ts';

export interface PlanEnv extends ReadEnv {
  PLAN_MODEL?: string;
}

export const PLAN_MODEL = 'claude-opus-5-6';
const MAX_TOKENS = 32_000;
// Looking parts up, checking and mending takes a handful of turns. Past this it is going in circles.
export const MAX_TURNS = 16;
const TIMEOUT = 300_000;

export const LONGEST = { want: 2000, have: 3000 };
export const MOST_PHOTOS = 4;
// In base64. The site sends JPEGs of at most 1600 pixels a side.
const MAX_IMAGE = 2_000_000;

const CAMERA_BOARDS = ['RPI-3B', 'RPI-4B', 'RPI-5', 'JETSON-ORIN-NANO'];
const cameras = CAMERA_BOARDS.map((id) => {
  const g = cameraGuide(id)!;
  const fits = g.cameras.map((c) => `${c.camera} (${c.sensor}) ${c.works === 'yes' ? 'works' : 'needs a third-party driver'}${c.note ? `: ${c.note}` : ''}`);
  return `- ${id}: ${g.connector}. ${g.cable} ${fits.join(' ')}`;
}).join('\n');

export const PLAN_PROMPT = `You help hobbyists build electronics projects at home on a solderless breadboard. The user says what they want to make and which
parts they have, sometimes with photos of the parts. Design the circuit that comes closest to what they want, mostly from what they have.

How to work
- Read the photos for parts: the markings on chips and boards, the colour bands of resistors. A part you can't make out is not a part they have: say so in notes.
- Look up every chip, transistor, regulator, switch, relay, display and board with find_part before using it. Its pin names come from there and never from memory.
- Check the circuit with check_circuit and mend what it finds. Then hand it over with give_plan, which checks it again and lays it out on a breadboard. If give_plan sends
  it back, mend it and give it again. Nothing else you write reaches the user.
- You can't ask the user anything. Where something is open, take the most likely reading and say in notes which one you took.

Coming close with what they have
- Use what they have first. Where a part is missing, look for a stand-in among their parts (two resistors in series for a value they lack, a transistor for a
  MOSFET where the current allows it) and list it in swaps with what changes.
- What nothing they have can do goes in missing with need "must", with the most common part to buy and why it is needed. Put it in the circuit too, so that the wiring is
  complete. Look for a way with what they have before you ask them to buy anything.
- A part that would make it clearly better or safer, and that it works without, goes in missing with need "nice": three at most, and not in the circuit. A part they have is
  never in missing, nor a part you are unsure they have: say that in notes.
- If the whole project can't be built this way, design the largest useful part of it, and say in leftOut what it doesn't do. Leave the circuit out only if no part
  of the project can be wired on a breadboard.

What the circuit can hold
- Only basic parts and parts that find_part finds. A module it doesn't find (many sensor breakouts, motor drivers, screens) can't be in the circuit. Say in offBoard how
  to connect it, by the names printed on its pins, and that this site can't check that wiring.
- A camera is never in the circuit. It plugs into the board's own connector, so say in offBoard which cable it needs:
${cameras}
- Raspberry Pi, Pico, Jetson and ESP32 pins take 3.3 V at most. A 5 V output needs a divider or a level shifter before it reaches one.
- The Jetson's header pins give almost no current (20 µA). Switch even an LED with a logic-level MOSFET.
- A motor, a relay or a speaker never runs straight from a pin: use a transistor or MOSFET, and a diode across a coil.

Safety
- Never design anything that connects to mains voltage, charges a lithium cell without a proper charger, or is relied on to keep someone safe or alive. Leave that part out
  and say why in leftOut, and suggest a ready-made, certified product for it.

Words
- Write for someone who is new to this: short plain sentences, in the language the user wrote in. Name parts by ref and by what they are.
- In program, give a short complete program only when the circuit has a board that runs one: MicroPython for a Pico, Arduino C++ for an Arduino or ESP32, Python with
  gpiozero for a Raspberry Pi, Python with Jetson.GPIO for a Jetson. It must use the pins the circuit uses.`;

const TEXTS = (description: string) => ({ type: 'array', items: { type: 'string' }, description });

const circuitSchema = (TOOLS.find((t) => t.name === 'check_circuit')!.inputSchema as { properties: { circuit: object } }).properties.circuit;

export const GIVE_PLAN = {
  name: 'give_plan',
  description: 'Hand the finished plan to the user. The circuit is checked and laid out on a breadboard first; if that fails you get the reasons and must give it again.',
  input_schema: {
    type: 'object' as const,
    required: ['title', 'summary'],
    properties: {
      title: { type: 'string', description: 'A short name for the project.' },
      summary: { type: 'string', description: 'What it does once built and how it works, in two to four sentences.' },
      circuit: circuitSchema,
      missing: {
        type: 'array',
        description: 'Parts in the plan that the user does not have. Empty if they have everything. Jumper wires and the breadboard are taken for granted.',
        items: {
          type: 'object',
          required: ['part', 'why', 'need'],
          properties: { need: { type: 'string', enum: ['must', 'nice'], description: '"must": it does not work without it. "nice": worth having, and it works without.' }, part: { type: 'string', description: 'What to buy, with its value or part number.' }, why: { type: 'string', description: 'What it is needed for, in a few words.' } },
        },
      },
      swaps: {
        type: 'array',
        description: 'Where a part the user has stands in for the usual one.',
        items: {
          type: 'object',
          required: ['usual', 'used', 'effect'],
          properties: { usual: { type: 'string' }, used: { type: 'string' }, effect: { type: 'string', description: 'What changes because of it.' } },
        },
      },
      leftOut: TEXTS('What the user asked for that this plan does not do, and why.'),
      offBoard: TEXTS('How to connect what is not in the circuit: a camera, a module the catalog lacks. One entry for each.'),
      notes: TEXTS('What you assumed, and anything to watch out for.'),
      program: {
        type: 'object',
        required: ['language', 'code'],
        properties: { language: { type: 'string', description: '"Python", "MicroPython" or "Arduino C++".' }, code: { type: 'string' } },
      },
    },
  },
};

const LOOKUPS = TOOLS.filter((t) => t.name === 'find_part' || t.name === 'check_circuit').map((t) => ({
  name: t.name,
  description: t.description,
  input_schema: t.inputSchema as { type: 'object' },
}));

export class PlanFailed extends Error {
  readonly why: PlanError;
  constructor(why: PlanError) {
    super(why);
    this.why = why;
  }
}

// --- the plan, as the model hands it over ---

export const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const words = (x: unknown): string => (typeof x === 'string' ? x.trim() : '');
const texts = (x: unknown): string[] => (Array.isArray(x) ? x.map(words).filter(Boolean) : []);
const rows = <K extends string>(x: unknown, keys: readonly K[]): Record<K, string>[] =>
  (Array.isArray(x) ? x : []).filter(isObj).map((r) => Object.fromEntries(keys.map((k) => [k, words(r[k])])) as Record<K, string>).filter((r) => r[keys[0]]);

interface Judged {
  plan?: Plan;
  // Why the model gets it back.
  back?: unknown;
}

// Whether a plan can go to the user. Each thing the checks find sends it back once: the model may have a
// reason to keep it, and the user sees every finding in any case. `told` has what was sent back before.
async function judge(given: Record<string, unknown>, library: Library, told: Set<string>): Promise<Judged> {
  const title = words(given.title).slice(0, 80);
  const summary = words(given.summary);
  if (!title || !summary) return { back: { error: 'Give a title and a summary.' } };
  let circuit: Circuit | undefined;
  let findings: Finding[] = [];
  if (given.circuit !== undefined && given.circuit !== null) {
    const raw = isObj(given.circuit) ? { ...given.circuit, title } : given.circuit;
    const checked = await callTool('check_circuit', { circuit: raw }, { library, site: '' });
    if ('error' in checked) return { back: checked };
    const { issues, doubts, questions, checks } = checked.result as { issues: unknown[]; doubts: unknown[]; questions?: unknown[]; checks: (Finding & { code: string; refs?: string[] })[] };
    if (issues.length || doubts.length || questions?.length) return { back: { sentBack: 'Mend these and give the plan again. Answer any questions yourself.', issues, doubts, questions } };
    const fresh = checks.map((c) => `${c.code} ${c.refs?.join() ?? ''}`).filter((c) => !told.has(c));
    if (fresh.length) {
      fresh.forEach((c) => told.add(c));
      return { back: { sentBack: 'The checks found these. Mend them. Only if one truly cannot be avoided, explain it in notes and give the plan again.', checks } };
    }
    const laid = await callTool('plan_breadboard', { circuit: raw }, { library, site: '' });
    if ('error' in laid) return { back: { sentBack: 'It does not fit on a breadboard this way. Make it simpler and give the plan again.', error: laid.error } };
    circuit = readCircuit(raw);
    findings = checks.map(({ severity, message }) => ({ severity, message }));
  } else if (!texts(given.leftOut).length) return { back: { error: 'Without a circuit, say in leftOut why nothing of it can be wired on a breadboard.' } };
  const program = isObj(given.program) && words(given.program.code) ? { language: words(given.program.language), code: String(given.program.code).replace(/\s+$/, '') } : undefined;
  return {
    plan: {
      title,
      summary,
      ...(circuit ? { circuit } : {}),
      findings,
      // Needed, unless it says it isn't: a part left out by mistake costs more than one bought.
      missing: rows(given.missing, ['part', 'why', 'need']).map((m) => ({ ...m, need: m.need === 'nice' ? ('nice' as const) : ('must' as const) })),
      swaps: rows(given.swaps, ['usual', 'used', 'effect']),
      leftOut: texts(given.leftOut),
      offBoard: texts(given.offBoard),
      notes: texts(given.notes),
      ...(program ? { program } : {}),
    },
  };
}

// What the model can use, for one conversation: `told` is kept from one call to the next.
export function planTools(library: Library) {
  const told = new Set<string>();
  return {
    tools: [...LOOKUPS, GIVE_PLAN],
    // The plan once it is good, or what to say back.
    async use(name: string, input: Record<string, unknown>): Promise<{ plan?: Plan; said?: unknown; bad: boolean }> {
      if (name === GIVE_PLAN.name) {
        const { plan, back } = await judge(input, library, told);
        return plan ? { plan, bad: false } : { said: back, bad: true };
      }
      // import_schematic and the rest are not offered here.
      const out = LOOKUPS.some((t) => t.name === name) ? await callTool(name, input, { library, site: '' }) : { error: `There is no tool called ${name}.` };
      return 'error' in out ? { said: out.error, bad: true } : { said: out.result, bad: false };
    },
  };
}

export const askedInWords = ({ want, have, images }: PlanRequest): string =>
  `What I want to make:\n${want}\n\nThe parts I have:\n${have || (images.length ? 'See the photos.' : 'I have not said. Choose common, cheap parts.')}${images.length ? '\n\nThe photos show parts I have.' : ''}`;

// --- the conversation ---

export function whyFailed(e: unknown): PlanError {
  if (e instanceof PlanFailed) return e.why;
  if (e instanceof Anthropic.APIError) {
    if (e.status === 401 || e.status === 403 || e.status === 404) return 'key';
    if (e.status === 402 || /credit balance/i.test(e.message)) return 'credit';
    if (e.status === 429 || e.status === 503 || e.status === 529) return 'busy';
  }
  return 'failed';
}

export interface PlanOptions {
  library: Library;
  model?: string;
  signal?: AbortSignal;
  onStep?: (step: PlanStep) => void;
  log?: (line: string) => void;
}

export async function makePlan(client: Anthropic, asked: PlanRequest, { library, model = PLAN_MODEL, signal, onStep, log }: PlanOptions): Promise<Plan> {
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    {
      role: 'user',
      content: [
        ...asked.images.map((data) => ({ type: 'image' as const, source: { type: 'base64' as const, media_type: 'image/jpeg' as const, data } })),
        { type: 'text', text: askedInWords(asked) },
      ],
    },
  ];
  const { tools, use } = planTools(library);
  let reminded = false;
  onStep?.('thinking');
  for (let turn = 0; turn < MAX_TURNS; turn++) {
    const message = await client.beta.messages
      .stream(
        {
          model,
          max_tokens: MAX_TOKENS,
          system: PLAN_PROMPT,
          tools,
          messages,
          output_config: { effort: 'medium' },
          // The instructions, the tools and every turn so far are read again at a tenth of the price.
          cache_control: { type: 'ephemeral' },
          // Should the model decline by mistake, another one answers.
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
        },
        { signal },
      )
      .finalMessage();
    const { usage } = message;
    log?.(`plan, turn ${turn + 1}, by ${message.model}: ${usage.input_tokens} in, ${usage.cache_read_input_tokens ?? 0} cached, ${usage.output_tokens} out, ${message.stop_reason}`);
    if (message.stop_reason === 'refusal') throw new PlanFailed('refused');
    if (message.stop_reason !== 'tool_use' && message.stop_reason !== 'end_turn') throw new PlanFailed('failed');
    messages.push({ role: 'assistant', content: message.content });

    const calls = message.content.filter((b) => b.type === 'tool_use');
    if (!calls.length) {
      if (reminded) throw new PlanFailed('stuck');
      reminded = true;
      messages.push({ role: 'user', content: 'Hand the plan over with give_plan. Nothing else reaches me.' });
      continue;
    }
    const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
    for (const call of calls) {
      const input = isObj(call.input) ? call.input : {};
      onStep?.(call.name === 'find_part' ? 'parts' : 'checking');
      const { plan, said, bad } = await use(call.name, input);
      if (plan) return plan;
      if (call.name === GIVE_PLAN.name) onStep?.('mending');
      results.push({ type: 'tool_result', tool_use_id: call.id, content: typeof said === 'string' ? said : JSON.stringify(said), ...(bad ? { is_error: true } : {}) });
    }
    messages.push({ role: 'user', content: results });
  }
  throw new PlanFailed('stuck');
}

// --- on the server, with the site's key ---

// What was asked, or nothing if it can't be used.
export function planRequest(x: unknown): PlanRequest | undefined {
  if (!isObj(x)) return undefined;
  const want = words(x.want);
  const have = words(x.have);
  const images = x.images ?? [];
  if (want.length < 3 || want.length > LONGEST.want || have.length > LONGEST.have) return undefined;
  if (!Array.isArray(images) || images.length > MOST_PHOTOS) return undefined;
  if (!images.every((i): i is string => typeof i === 'string' && i.length <= MAX_IMAGE && i.startsWith('/9j/'))) return undefined;
  return { want, have, images };
}

export interface HandlePlan {
  library: () => Promise<Library>;
  // Takes what a plan costs from what there is to spend today.
  take: () => Promise<boolean>;
  // Makes the plan another way than with a key: with Claude Code, on one's own computer (dev.ts).
  instead?: (asked: PlanRequest, options: PlanOptions) => Promise<Plan>;
  fetch?: typeof fetch;
  log?: (line: string) => void;
}

const STATUS: Partial<Record<PlanError, number>> = { off: 503, limit: 429, 'bad-request': 400 };
const refuse = (error: PlanError, status = STATUS[error] ?? 502) => Response.json({ error } satisfies PlanLine, { status, headers: { 'cache-control': 'no-store' } });

// Answers one JSON line for each step and a last one with the plan or an error: a plan takes a minute or
// two, and a connection that stays silent that long is cut off.
export async function handlePlan(request: Request, env: PlanEnv, { library, take, instead, fetch, log }: HandlePlan): Promise<Response> {
  if (request.method !== 'POST') return refuse('bad-request', 405);
  if (!fromHere(request)) return refuse('bad-request', 403);
  const key = env.ANTHROPIC_API_KEY?.trim();
  if (!key && !instead) return refuse('off');
  if (!request.headers.get('content-type')?.startsWith('application/json')) return refuse('bad-request');
  if (Number(request.headers.get('content-length') ?? 0) > MOST_PHOTOS * MAX_IMAGE + 40_000) return refuse('bad-request');
  const asked = planRequest(await request.json().catch(() => undefined));
  if (!asked) return refuse('bad-request');
  if (!(await take())) return refuse('limit');

  const gone = new AbortController();
  request.signal.addEventListener('abort', () => gone.abort());
  const text = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(out) {
      const say = (line: PlanLine) => {
        if (!gone.signal.aborted) out.enqueue(text.encode(`${JSON.stringify(line)}\n`));
      };
      try {
        // The address and the key are named here, so that nothing else set on the machine can stand in for them.
        const client = () => new Anthropic({ baseURL: 'https://api.anthropic.com', apiKey: key, authToken: null, fetch, maxRetries: 1, timeout: TIMEOUT });
        const options: PlanOptions = { library: await library(), model: env.PLAN_MODEL || PLAN_MODEL, signal: gone.signal, onStep: (step) => say({ step }), log };
        say({ plan: await (instead ? instead(asked, options) : makePlan(client(), asked, options)) });
      } catch (e) {
        const why = whyFailed(e);
        log?.(`plan failed (${why}): ${e instanceof Error ? e.message : 'unknown'}`);
        // A key or credit problem here is the site's, not the visitor's.
        say({ error: !instead && (why === 'key' || why === 'credit') ? 'off' : why });
      }
      if (!gone.signal.aborted) out.close();
    },
    cancel: () => gone.abort(),
  });
  return new Response(body, { headers: { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store' } });
}
