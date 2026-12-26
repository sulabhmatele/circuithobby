import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spend, giveBack } from '../limits.ts';
import { readReady } from '../taste-files.ts';
import { FREE_SHARE, handleTaste, LONGEST_WISH, mostNeurons, sketchIn, TASTE_CAPS, tastePrompt, whyNoTaste } from '../taste.ts';
import type { TasteOptions } from '../taste.ts';

const ready = readReady();
const SKETCH = { title: 'Night lamp', how: 'It feels the dark. Then the LED comes on.', parts: ['Light sensor', 'LED', 'Resistor'], ready: 'night-light' };
// As the model says it.
const SAID = { title: SKETCH.title, how: SKETCH.how, parts: SKETCH.parts, project: SKETCH.ready };
const said = (content: unknown, neurons?: number) => ({ choices: [{ message: { content: typeof content === 'string' ? content : JSON.stringify(content) } }], usage: { neurons } });
const ask = (want: unknown, headers: Record<string, string> = {}) => new Request('https://site.test/api/taste', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify({ want }) });

function site(run: () => Promise<unknown>, more: Partial<TasteOptions> = {}) {
  const counts = new Map<string, number>();
  const store = { get: (k: string) => counts.get(k), put: (k: string, n: number) => void counts.set(k, n) };
  const calls: object[] = [];
  const options: TasteOptions = {
    ai: { run: (_, input) => (calls.push(input), run()) },
    ready: async () => ready,
    take: (n) => spend(store, 'here', TASTE_CAPS, n),
    giveBack: (n) => giveBack(store, 'here', n),
    ...more,
  };
  return { counts, calls, send: async (r: Request) => { const a = await handleTaste(r, options); return { status: a.status, body: await a.json() }; } };
}

test('an idea gets its sketch, and only what it used stays counted', async () => {
  const s = site(async () => said(SAID, 8.2));
  assert.deepEqual(await s.send(ask('A lamp for the night')), { status: 200, body: { taste: SKETCH } });
  assert.equal(s.counts.get('all'), 9);
});

test('a day of answers stays under the free share of Cloudflare, whatever each one costs', async () => {
  assert.ok(TASTE_CAPS.everyone < FREE_SHARE);
  const s = site(async () => said(SAID));
  let answers = 0;
  while ((await s.send(ask('x'.repeat(LONGEST_WISH)))).status === 200) answers++;
  // One network can't take it all.
  assert.ok(answers >= 3 && s.calls.length === answers && s.counts.get('all')! <= TASTE_CAPS.network, String(answers));
});

test('an answer that fails keeps what was taken for it and is not asked again', async () => {
  const s = site(async () => { throw new Error('3040: Capacity temporarily exceeded'); });
  assert.deepEqual((await s.send(ask('A lamp'))).body, { error: 'busy' });
  assert.equal(s.calls.length, 1);
  assert.equal(s.counts.get('all'), mostNeurons(tastePrompt(ready), 'A lamp'));
});

test('an answer that takes too long is given up', async () => {
  const s = site(() => new Promise(() => {}), { timeout: 5 });
  assert.deepEqual((await s.send(ask('A lamp'))).body, { error: 'busy' });
});

test('the share that is used up is told apart from other trouble', () => {
  assert.equal(whyNoTaste('3036: You have used up your daily free allocation of 10,000 neurons.'), 'limit');
  assert.equal(whyNoTaste('5007: No such model'), 'failed');
});

test('nothing is asked for what is no idea, comes from another site, or without a model', async () => {
  const s = site(async () => said(SAID));
  for (const want of ['', 'ab', 5, 'x'.repeat(LONGEST_WISH + 1)]) assert.equal((await s.send(ask(want))).status, 400);
  assert.equal((await s.send(ask('A lamp', { 'sec-fetch-site': 'cross-site' }))).status, 403);
  assert.equal(s.calls.length, 0);
  assert.deepEqual((await site(async () => said(SAID), { ai: undefined }).send(ask('A lamp'))).body, { error: 'off' });
});

test('only a sketch comes through, with a project that is there', () => {
  assert.deepEqual(sketchIn('```json\n' + JSON.stringify(SAID) + '\n```', ready), SKETCH);
  assert.equal((sketchIn(JSON.stringify({ ...SAID, project: 'moon-rocket' }), ready) as { ready?: string }).ready, undefined);
  assert.equal(sketchIn('{"title": ""}', ready), 'none');
  assert.equal(sketchIn('Here is a poem.', ready), undefined);
});
