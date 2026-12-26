import { test } from 'node:test';
import assert from 'node:assert/strict';
import Anthropic from '@anthropic-ai/sdk';
import { claude } from '../ai-claude.ts';
import { readCatalogFiles } from '../catalog-files.ts';
import { GIVE_PLAN, handlePlan, makePlan, MAX_TURNS, PLAN_MODEL, PLAN_PROMPT, PlanFailed, planRequest, whyFailed } from '../plan.ts';
import type { PlanLine, PlanStep } from '../protocol.ts';
import { libraryFrom } from '../tools.ts';

const KEY = 'test-key-not-real';
const JPEG = '/9j/4AAQSkZJRg==';
const library = libraryFrom(readCatalogFiles());

type Block = { type: 'text'; text: string } | { type: 'tool_use'; name: string; input: unknown };
type Turn = Block[] | { status: number; message: string } | { stop: string };

// One answer of the provider, as the stream of events it sends.
function streamed(blocks: Block[], stop: string): Response {
  const events: object[] = [
    { type: 'message_start', message: { id: 'msg_1', type: 'message', role: 'assistant', model: PLAN_MODEL, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 1 } } },
  ];
  blocks.forEach((b, index) => {
    if (b.type === 'text') {
      events.push({ type: 'content_block_start', index, content_block: { type: 'text', text: '' } }, { type: 'content_block_delta', index, delta: { type: 'text_delta', text: b.text } });
    } else {
      events.push(
        { type: 'content_block_start', index, content_block: { type: 'tool_use', id: `toolu_${index}`, name: b.name, input: {} } },
        { type: 'content_block_delta', index, delta: { type: 'input_json_delta', partial_json: JSON.stringify(b.input) } },
      );
    }
    events.push({ type: 'content_block_stop', index });
  });
  events.push({ type: 'message_delta', delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 5 } }, { type: 'message_stop' });
  const body = events.map((e) => `event: ${(e as { type: string }).type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
  return new Response(body, { headers: { 'content-type': 'text/event-stream' } });
}

// A provider that plays these turns, the last one again and again, and remembers what it was asked.
function provider(...turns: Turn[]) {
  const sent: { headers: Headers; body: any }[] = [];
  const fake = (async (_url: unknown, init?: RequestInit) => {
    sent.push({ headers: new Headers(init?.headers), body: JSON.parse(String(init?.body)) });
    const turn = turns[Math.min(sent.length, turns.length) - 1];
    if ('status' in turn) return Response.json({ type: 'error', error: { type: 'error', message: turn.message } }, { status: turn.status });
    if ('stop' in turn) return streamed([], turn.stop);
    return streamed(turn, turn.some((b) => b.type === 'tool_use') ? 'tool_use' : 'end_turn');
  }) as typeof fetch;
  return { sent, fake, client: claude(new Anthropic({ apiKey: KEY, fetch: fake, maxRetries: 0 }), { small: 'small', medium: 'medium', large: PLAN_MODEL }) };
}

const use = (name: string, input: unknown): Block => ({ type: 'tool_use', name, input });
const give = (circuit: unknown, more = {}) => use('give_plan', { title: 'Blinking light', summary: 'A Pi blinks an LED.', circuit, ...more });
const lastResult = (body: any) => body.messages.at(-1).content[0];

// An LED on a Raspberry Pi 3B, with and without its resistor.
const piLed = (resistor: boolean) => ({
  parts: [{ ref: 'U1', kind: 'ic', part: 'RPI-3B' }, { ref: 'D1', kind: 'led', value: 'red' }, ...(resistor ? [{ ref: 'R1', kind: 'resistor', value: '330' }] : [])],
  nets: resistor
    ? [{ name: 'LED', pins: ['U1.GP17', 'R1.1'] }, { name: 'A', pins: ['R1.2', 'D1.A'] }, { name: 'GND', pins: ['D1.K', 'U1.GND'] }]
    : [{ name: 'LED', pins: ['U1.GP17', 'D1.A'] }, { name: 'GND', pins: ['D1.K', 'U1.GND'] }],
  supplies: [{ net: 'GND', volts: 0 }],
});
const ASKED = { want: 'A blinking light', have: 'Raspberry Pi 3B, red LED, 330 ohm resistor', images: [] };

test('a sound circuit becomes a plan, with everything said about it', async () => {
  const { client, sent } = provider(
    [use('find_part', { query: 'Raspberry Pi 3' })],
    [give(piLed(true), { missing: [{ part: 'Breadboard', why: 'to build on' }], swaps: [], notes: ['I took GPIO 17.', ' '], program: { language: 'Python', code: 'print(1)\n\n' } })],
  );
  const steps: PlanStep[] = [];
  const plan = await makePlan(client, { ...ASKED, images: [JPEG] }, { library, onStep: (s) => steps.push(s) });
  assert.equal(plan.circuit?.title, 'Blinking light');
  assert.equal(plan.circuit?.parts.length, 3);
  assert.deepEqual(plan.missing, [{ part: 'Breadboard', why: 'to build on', need: 'must' }]);
  assert.deepEqual(plan.notes, ['I took GPIO 17.']);
  assert.deepEqual(plan.program, { language: 'Python', code: 'print(1)' });
  assert.deepEqual(steps, ['thinking', 'parts', 'checking']);
  const { body } = sent[0];
  assert.equal(body.model, PLAN_MODEL);
  assert.equal(body.messages[0].content[0].source.data, JPEG);
  assert.match(body.messages[0].content[1].text, /A blinking light[\s\S]*330 ohm/);
  assert.deepEqual(body.tools.map((t: any) => t.name), ['find_part', 'check_circuit', 'give_plan']);
  // The part it looked up came from the catalog.
  assert.match(lastResult(sent[1].body).content, /RPI-3B/);
});

test('a circuit the checks find something in goes back with the reason, and the mended one is taken', async () => {
  const { client, sent } = provider([give(piLed(false))], [give(piLed(true))]);
  const steps: PlanStep[] = [];
  const plan = await makePlan(client, ASKED, { library, onStep: (s) => steps.push(s) });
  assert.equal(plan.circuit?.parts.length, 3);
  assert.deepEqual(steps, ['thinking', 'checking', 'mending', 'checking']);
  const back = lastResult(sent[1].body);
  assert.equal(back.is_error, true);
  assert.match(back.content, /LED_NO_RESISTOR/);
});

test('a finding the model keeps is taken the second time, and still told', async () => {
  const { client, sent } = provider([give(piLed(false))]);
  const plan = await makePlan(client, ASKED, { library });
  assert.equal(sent.length, 2);
  assert.ok(plan.findings.some((f) => /no resistor/.test(f.message)));
});

test('a circuit with a made-up part or pin never becomes a plan', async () => {
  const wrong = piLed(true);
  wrong.nets[0].pins[0] = 'U1.GP99';
  for (const circuit of [wrong, { ...piLed(true), parts: [{ ref: 'U1', kind: 'ic', part: 'MADE-UP' }] }, 'nonsense', { parts: [] }]) {
    const { client, sent } = provider([give(circuit)]);
    await assert.rejects(makePlan(client, ASKED, { library }), (e) => e instanceof PlanFailed && e.why === 'stuck');
    assert.equal(sent.length, MAX_TURNS);
    assert.equal(lastResult(sent[1].body).is_error, true);
  }
});

test('nothing to wire is a plan only when it says why', async () => {
  const { client, sent } = provider([use('give_plan', { title: 'Heater', summary: 'Not this way.' })], [use('give_plan', { title: 'Heater', summary: 'Not this way.', leftOut: ['It runs on mains voltage.'] })]);
  const plan = await makePlan(client, ASKED, { library });
  assert.equal(sent.length, 2);
  assert.equal(plan.circuit, undefined);
  assert.deepEqual(plan.leftOut, ['It runs on mains voltage.']);
});

test('words without a plan are answered once, and tools it was not given do nothing', async () => {
  const chatty = provider([{ type: 'text', text: 'Which LED?' }]);
  await assert.rejects(makePlan(chatty.client, ASKED, { library }), (e) => whyFailed(e) === 'stuck');
  assert.equal(chatty.sent.length, 2);
  const curious = provider([use('import_schematic', {})], [give(piLed(true))]);
  await makePlan(curious.client, ASKED, { library });
  assert.match(lastResult(curious.sent[1].body).content, /no tool called/);
});

test('why it failed is said in a way the visitor can act on', async () => {
  for (const [turn, why] of [
    [{ status: 401, message: 'invalid x-api-key' }, 'key'],
    [{ status: 400, message: 'Your credit balance is too low' }, 'credit'],
    [{ status: 429, message: 'slow down' }, 'busy'],
    [{ status: 529, message: 'overloaded' }, 'busy'],
    [{ status: 500, message: 'oops' }, 'failed'],
    [{ stop: 'refusal' }, 'refused'],
    [{ stop: 'max_tokens' }, 'failed'],
  ] as const) {
    const { client } = provider(turn);
    await assert.rejects(makePlan(client, ASKED, { library }), (e) => {
      assert.equal(whyFailed(e), why);
      return true;
    });
  }
});

test('only what can be used is taken as a request', () => {
  assert.deepEqual(planRequest({ want: ' A lamp ', more: 1 }), { want: 'A lamp', have: '', images: [] });
  for (const bad of [null, {}, { want: 'x' }, { want: 'a'.repeat(2001) }, { want: 'A lamp', have: 'a'.repeat(3001) }, { want: 'A lamp', images: 'x' }, { want: 'A lamp', images: ['iVBOR'] }, { want: 'A lamp', images: Array(5).fill(JPEG) }]) {
    assert.equal(planRequest(bad), undefined);
  }
});

const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request('https://example.test/api/plan', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });

test("the server answers a line for each step, with the site's key, and never says the key", async () => {
  const { fake, sent } = provider([give(piLed(true))]);
  const log: string[] = [];
  const response = await handlePlan(post(ASKED), { ANTHROPIC_API_KEY: KEY }, { library: async () => library, take: async () => true, fetch: fake, log: (l) => log.push(l) });
  const text = await response.text();
  const lines = text.trim().split('\n').map((l) => JSON.parse(l) as PlanLine);
  assert.deepEqual(lines.slice(0, -1), [{ step: 'thinking' }, { step: 'checking' }]);
  assert.ok('plan' in lines.at(-1)!);
  assert.equal(sent.length, 1);
  assert.doesNotMatch(text + log.join(), new RegExp(KEY));
  assert.doesNotMatch(log.join(), /blinking/i);
});

test('the server spends nothing on a request it refuses', async () => {
  let taken = 0;
  const { fake, sent } = provider([give(piLed(true))]);
  const ask = async (request: Request, env = { ANTHROPIC_API_KEY: KEY } as object, left = true) => {
    const r = await handlePlan(request, env, { library: async () => library, take: async () => (taken++, left), fetch: fake });
    return [r.status, ((await r.json()) as { error: string }).error];
  };
  assert.deepEqual(await ask(new Request('https://example.test/api/plan')), [405, 'bad-request']);
  assert.deepEqual(await ask(post(ASKED, { origin: 'https://other.test' })), [403, 'bad-request']);
  assert.deepEqual(await ask(post(ASKED), {}), [503, 'off']);
  assert.deepEqual(await ask(post({ want: '' })), [400, 'bad-request']);
  assert.equal(taken, 0);
  assert.deepEqual(await ask(post(ASKED), undefined, false), [429, 'limit']);
  assert.equal(sent.length, 0);
});

test("a problem with the site's key is not the visitor's", async () => {
  const { fake } = provider({ status: 401, message: 'invalid x-api-key' });
  const r = await handlePlan(post(ASKED), { ANTHROPIC_API_KEY: KEY }, { library: async () => library, take: async () => true, fetch: fake });
  assert.deepEqual(JSON.parse((await r.text()).trim().split('\n').at(-1)!), { error: 'off' });
});

test('the instructions name the cable of every camera board, and the plan has the circuit format of the tools', () => {
  for (const id of ['RPI-2B', 'RPI-3B', 'RPI-4B', 'RPI-5', 'RPI-ZERO-2W', 'JETSON-ORIN-NANO', 'JETSON-NANO']) assert.match(PLAN_PROMPT, new RegExp(`- ${id}: `));
  assert.ok('parts' in (GIVE_PLAN.input_schema.properties.circuit as { properties: object }).properties);
});
