import assert from 'node:assert/strict';
import { test } from 'node:test';
import { askJson, jsonIn, PlanFailed } from '../ai.ts';
import { chatCompletions, responses, whyNot } from '../ai-open.ts';
import { readCatalogFiles } from '../catalog-files.ts';
import { makePlan } from '../plan.ts';
import { lookAt } from '../read.ts';
import { libraryFrom } from '../tools.ts';

const models = { small: 's', medium: 'm', large: 'l' };
const library = libraryFrom(readCatalogFiles());
const ASKED = { want: 'A light', have: 'Pi 3B, LED, 330 ohm', images: ['/9j/AAAA'] };
const CIRCUIT = {
  parts: [{ ref: 'U1', kind: 'ic', part: 'RPI-3B' }, { ref: 'D1', kind: 'led', value: 'red' }, { ref: 'R1', kind: 'resistor', value: '330' }],
  nets: [{ name: 'LED', pins: ['U1.GP17', 'R1.1'] }, { name: 'A', pins: ['R1.2', 'D1.A'] }, { name: 'GND', pins: ['D1.K', 'U1.GND'] }],
  supplies: [{ net: 'GND', volts: 0 }],
};
const PLAN = JSON.stringify({ title: 'Light', summary: 'It lights.', circuit: CIRCUIT });

// A provider that gives these answers in turn, the last one again and again.
function provider(...answers: (object | [number, unknown] | Error)[]) {
  const sent: { url: string; headers: Headers; body: any }[] = [];
  const fake = (async (url: unknown, init: RequestInit) => {
    sent.push({ url: String(url), headers: new Headers(init.headers), body: JSON.parse(String(init.body)) });
    const a = answers[Math.min(sent.length, answers.length) - 1];
    if (a instanceof Error) throw a;
    return Array.isArray(a) ? Response.json(a[1], { status: a[0] }) : Response.json(a);
  }) as typeof fetch;
  return { sent, options: { url: 'https://ai.test/v1', key: 'k', models, fetch: fake, wait: 1 } };
}
const says = (message: object, finish_reason = 'stop') => ({ model: 'x', choices: [{ message: { role: 'assistant', ...message }, finish_reason }], usage: { prompt_tokens: 9, completion_tokens: 2 } });
const call = (name: string, args: string, extra = {}) => ({ content: null, tool_calls: [{ id: `c-${name}`, type: 'function', function: { name, arguments: args }, ...extra }] });

test('a plan is made through Chat Completions, and signed thinking goes back as it came', async () => {
  const signed = { extra_content: { google: { thought_signature: 'sig' } } };
  const { sent, options } = provider(says({ ...call('find_part', '{"query":"Raspberry Pi 3"}', signed), reasoning_details: [{ type: 'x' }] }, 'tool_calls'), says(call('give_plan', PLAN), 'stop'));
  const plan = await makePlan(chatCompletions({ ...options, think: 'openrouter', shapes: true }), ASKED, { library });
  assert.equal(plan.circuit?.parts.length, 3);
  const [first, second] = sent;
  assert.deepEqual([first.url, first.headers.get('authorization'), first.body.model, first.body.reasoning], ['https://ai.test/v1/chat/completions', 'Bearer k', 'l', { effort: 'medium' }]);
  assert.equal(first.body.messages[1].content[0].image_url.url, 'data:image/jpeg;base64,/9j/AAAA');
  assert.deepEqual(first.body.tools.map((t: any) => t.function.name), ['find_part', 'check_circuit', 'give_plan']);
  const [, , assistant, tool] = second.body.messages;
  assert.equal(assistant.tool_calls[0].extra_content.google.thought_signature, 'sig');
  assert.deepEqual(assistant.reasoning_details, [{ type: 'x' }]);
  assert.deepEqual([tool.role, tool.tool_call_id], ['tool', 'c-find_part']);
  assert.match(tool.content, /RPI-3B/);
});

test('a plan is made through the Responses API, with nothing kept there', async () => {
  const thought = { type: 'reasoning', id: 'r', encrypted_content: 'e' };
  const { sent, options } = provider(
    { status: 'completed', output: [thought, { type: 'function_call', call_id: 'a', name: 'find_part', arguments: '{"query":"Raspberry Pi 3"}' }] },
    { status: 'completed', output: [{ type: 'function_call', call_id: 'b', name: 'give_plan', arguments: PLAN }] },
  );
  const plan = await makePlan(responses(options), ASKED, { library });
  assert.equal(plan.title, 'Light');
  assert.equal(sent[0].url, 'https://ai.test/v1/responses');
  assert.equal(sent[0].body.store, false);
  assert.deepEqual(sent[1].body.input[1], thought);
  assert.deepEqual([sent[1].body.input[3].type, sent[1].body.input[3].call_id], ['function_call_output', 'a']);
});

test('arguments that are not JSON are answered like any wrong call', async () => {
  const { options, sent } = provider(says(call('give_plan', '{"title":')), says(call('give_plan', PLAN)));
  assert.equal((await makePlan(chatCompletions(options), ASKED, { library })).title, 'Light');
  assert.match(sent[1].body.messages.at(-1).content, /^Error: .*title/);
});

test('a picture is read by any provider, held to the shape where it can be', async () => {
  const reading = { parts: [], nets: [], supplies: [] };
  for (const shapes of [true, false]) {
    const { sent, options } = provider(says({ content: `Here it is:\n\`\`\`json\n${JSON.stringify(reading)}\n\`\`\`` }));
    assert.deepEqual(await lookAt(chatCompletions({ ...options, shapes }), { image: '/9j/', look: 3 }), { reading });
    assert.equal(sent[0].body.model, 'm');
    assert.equal('response_format' in sent[0].body, shapes);
    assert.match(sent[0].body.messages[0].content, /JSON schema/);
  }
  const { options } = provider(says({ content: '{"parts": [' }, 'length'));
  assert.deepEqual(await lookAt(chatCompletions(options), { image: '/9j/', look: 1 }), { error: 'unreadable' });
});

test('JSON is found in what is said around it', () => {
  for (const text of ['{"a":1}', '```json\n{"a":1}\n```', '```\n{"a":1}\n```\nDone.', 'Sure! {"a":1} Bye.']) assert.deepEqual(jsonIn(text), { a: 1 }, text);
  for (const text of ['', 'no', '{"a":']) assert.equal(jsonIn(text), undefined, text);
});

test('one question gets one answer, or the reason there is none', async () => {
  const ask = (answer: object) => askJson(chatCompletions(provider(answer).options), { system: 's', text: 't', shape: { type: 'object' }, size: 'small', effort: 'low' });
  assert.deepEqual(await ask(says({ content: '{"a":1}' })), { a: 1 });
  await assert.rejects(ask(says({ content: null, refusal: 'no' })), (e) => e instanceof PlanFailed && e.why === 'refused');
  await assert.rejects(ask(says({ content: 'words' })), (e) => e instanceof PlanFailed && e.why === 'failed');
});

test('what providers complain about becomes something one can act on', () => {
  for (const [status, said, why] of [
    [401, 'No auth credentials found', 'key'],
    [400, 'INVALID_ARGUMENT API key not valid. Please pass a valid API key.', 'key'],
    [400, 'INVALID_ARGUMENT Please pass a valid API key', 'key'],
    [402, 'This request requires more credits, or fewer max_tokens.', 'credit'],
    [403, 'Key limit exceeded (total limit).', 'credit'],
    [429, 'insufficient_quota You exceeded your current quota', 'credit'],
    [429, '429 RESOURCE_EXHAUSTED You exceeded your current quota, please check your plan and billing details.', 'busy'],
    [429, 'Rate limit exceeded: free-models-per-min.', 'busy'],
    [404, 'No endpoints found that support image input', 'model'],
    [400, 'x/y is not a valid model ID', 'model'],
    [400, 'Image inputs are not supported by this model', 'model'],
    [503, 'overloaded', 'busy'],
    [500, 'oops', 'failed'],
  ] as const) assert.equal(whyNot(status, said), why, said);
});

test('it tries once more when that can help, and never with a wrong key', async () => {
  const opening = { system: 's', text: 't', size: 'small', effort: 'low', maxTokens: 9 } as const;
  const run = async (...answers: Parameters<typeof provider>) => {
    const { sent, options } = provider(...answers);
    const got = await chatCompletions(options).start(opening).next().then((t) => t.text, (e: PlanFailed) => e.why);
    return [got, sent.length];
  };
  assert.deepEqual(await run([503, {}], says({ content: 'ok' })), ['ok', 2]);
  assert.deepEqual(await run(new TypeError('Failed to fetch')), ['unreachable', 2]);
  assert.deepEqual(await run([401, { error: { message: 'no' } }]), ['key', 1]);
  // An error that comes with a 200.
  assert.deepEqual(await run({ error: { code: 402, message: 'x' } }), ['credit', 1]);
});

test('stopping it stops it', async () => {
  const { options, sent } = provider(new TypeError('x'));
  const stop = new AbortController();
  stop.abort();
  await assert.rejects(chatCompletions(options).start({ system: 's', text: 't', size: 'small', effort: 'low', maxTokens: 9 }).next(undefined, stop.signal));
  assert.equal(sent.length, 1);
});
