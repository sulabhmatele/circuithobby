import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PlanFailed } from '../ai.ts';
import type { Question } from '../ai.ts';
import { readCatalogFiles } from '../catalog-files.ts';
import { findFault, handleHelp, helpRequest, ideasFrom, nameParts } from '../help.ts';
import type { HandleHelp } from '../help.ts';
import type { HelpLine } from '../protocol.ts';
import { libraryFrom, readCircuit } from '../tools.ts';

const library = libraryFrom(readCatalogFiles());
const JPEG = '/9j/4AAQSkZJRg==';
const circuit = {
  title: 'Blink',
  parts: [{ ref: 'U1', kind: 'ic', part: 'RPI-3B' }, { ref: 'D1', kind: 'led', value: 'red' }, { ref: 'R1', kind: 'resistor', value: '330' }],
  nets: [{ name: 'PIN', pins: ['U1.GP17', 'R1.1'] }, { name: 'LED', pins: ['R1.2', 'D1.A'] }, { name: 'GND', pins: ['D1.K', 'U1.GND'] }],
  supplies: [{ net: 'GND', volts: 0 }],
};
// Answers with this, and remembers what it was asked.
function answers(said: unknown) {
  const asked: Question[] = [];
  return { asked, ask: async (q: Question) => (asked.push(q), said) };
}
const part = (more: object) => ({ name: 'Part', marking: '', bands: '', value: '', count: 1, sure: true, note: '', or: [], ...more });
const failsWith = (why: string) => (e: unknown) => e instanceof PlanFailed && e.why === why;

test('several parts in one photo are named, bands are worked out here, and a marking finds its part', async () => {
  const { ask, asked } = answers({
    parts: [
      part({ name: 'Resistor', bands: 'orange, orange, brown, gold', count: 5 }),
      part({ name: 'Resistor', bands: 'orange, orange, brown, gold', count: 2 }),
      part({ name: 'Timer chip', marking: 'NE555P' }),
      part({ name: 'Resistor', bands: 'pink, stripe, brown' }),
      part({ name: 'Part with three legs', sure: false, note: 'Read what is printed on the flat side.', or: ['Transistor', 'Temperature sensor'] }),
      part({ name: '' }),
      'nonsense',
    ],
    unclear: ['Something blue, top left', 3],
  });
  const { parts, unclear } = await nameParts(ask, [JPEG], library);
  assert.deepEqual(asked[0].images, [JPEG]);
  assert.deepEqual(parts.map((p) => [p.name, p.count, p.sure]), [['Resistor 330 Ω', 7, true], ['Timer chip NE555P', 1, true], ['Resistor', 1, false], ['Part with three legs', 1, false]]);
  assert.equal(parts[1].id, 'NE555P');
  assert.match(parts[2].note!, /colour bands/);
  assert.deepEqual(parts[3].or, ['Transistor', 'Temperature sensor']);
  assert.deepEqual(unclear, ['Something blue, top left']);
  await assert.rejects(nameParts(answers('no').ask, [JPEG], library), failsWith('failed'));
});

test('ideas come with what they still need, and none is a failure', async () => {
  const { ask, asked } = answers({ ideas: [{ title: 'Night light', about: 'It comes on in the dark.', needs: ['LDR'], level: 'odd' }, { about: 'No name' }] });
  assert.deepEqual(await ideasFrom(ask, 'LEDs'), [{ title: 'Night light', about: 'It comes on in the dark.', needs: ['LDR'], level: 'easy' }]);
  assert.match(asked[0].text, /LEDs/);
  await assert.rejects(ideasFrom(answers({ ideas: [] }).ask, 'LEDs'), failsWith('failed'));
});

test('the fault finder is told the right voltages, the pins and what was measured, and points only at parts that are there', async () => {
  const { ask, asked } = answers({ summary: 'The LED is backwards.', causes: [{ title: 'LED backwards', why: 'x', check: 'Look.', fix: 'Turn it.', refs: ['D1', 'D9'] }, { title: 'Empty', check: '', fix: '' }], program: null, ask: '' });
  const answer = await findFault(ask, { about: 'fault', circuit: readCircuit(circuit), wrong: 'It stays dark', tried: ['R1: 3 V, should be 1.8 V'], program: { language: 'Python', code: 'print(1)' }, before: [{ wrong: 'Dark', answer: 'Check the wire' }] }, library);
  assert.deepEqual(answer, { summary: 'The LED is backwards.', causes: [{ title: 'LED backwards', why: 'x', check: 'Look.', fix: 'Turn it.', refs: ['D1'] }] });
  for (const has of [/D1 anode \+ R1: 1\.8 V with U1 GP17 on, 0 V with U1 GP17 off/, /GP17 \(pin 11\) to LED D1/, /should be 1\.8 V/, /print\(1\)/, /Check the wire/, /It stays dark/, /IMX708/]) assert.match(asked[0].text, has);
  await assert.rejects(findFault(answers({ summary: 'Hm', causes: [] }).ask, { about: 'fault', circuit: readCircuit(circuit), wrong: 'Dark' }, library), failsWith('failed'));
});

test('only these three questions can be asked', () => {
  assert.ok(helpRequest({ about: 'parts', images: [JPEG] }));
  assert.ok(helpRequest({ about: 'fault', circuit, wrong: 'It stays dark' }));
  for (const no of [null, { about: 'poem' }, { about: 'parts' }, { about: 'parts', images: ['iVBOR'] }, { about: 'parts', images: Array(5).fill(JPEG) }, { about: 'ideas', have: '' }, { about: 'ideas', have: 'x'.repeat(3001) }, { about: 'fault', circuit: 'x', wrong: 'It stays dark' }, { about: 'fault', circuit, wrong: '' }])
    assert.equal(helpRequest(no), undefined, JSON.stringify(no)?.slice(0, 60));
});

const post = (body: unknown, headers: Record<string, string> = {}) => new Request('https://site.test/api/help', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://site.test', ...headers }, body: JSON.stringify(body) });
const handled = async (request: Request, more: Partial<HandleHelp> = {}) => {
  const response = await handleHelp(request, { library: async () => library, take: async () => true, ask: answers({ ideas: [{ title: 'Lamp', about: '', needs: [], level: 'easy' }] }).ask, ...more });
  return [response.status, (await response.json()) as HelpLine] as const;
};

test('the server answers its own site, within the limit, and says why not', async () => {
  const good = { about: 'ideas', have: 'LEDs' };
  assert.deepEqual(await handled(post(good)), [200, { ideas: [{ title: 'Lamp', about: '', needs: [], level: 'easy' }] }]);
  assert.deepEqual(await handled(post(good), { ask: undefined }), [503, { error: 'off' }]);
  assert.deepEqual(await handled(post(good), { take: async () => false }), [429, { error: 'limit' }]);
  assert.deepEqual(await handled(post({ about: 'poem' })), [400, { error: 'bad-request' }]);
  assert.equal((await handled(post(good, { origin: 'https://other.test' })))[0], 403);
  const broken = async () => {
    throw new PlanFailed('key');
  };
  // The site's key is not the visitor's to mend; a sign-in of their own is.
  assert.deepEqual((await handled(post(good), { ask: broken }))[1], { error: 'off' });
  assert.deepEqual((await handled(post(good), { ask: broken, own: true }))[1], { error: 'key' });
});
