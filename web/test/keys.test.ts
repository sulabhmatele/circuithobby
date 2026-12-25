import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';
import { finishSignIn, signInAt } from '../src/keys/openrouter.ts';
import { chooseModel, DAYS, forgetKey, keepKey, ownKey, ownModel, watchKeys } from '../src/keys/own.ts';
import { apiUrl, choicesFor, choicesIn, nameOf, placeOf, providerOf, tryKey, wrongWith } from '../src/keys/providers.ts';

const store = () => {
  const map = new Map<string, string>();
  return { map, getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k) };
};
const [tab, device] = [store(), store()];
const fakeWindow = { addEventListener() {}, location: { search: '', pathname: '/', hash: '' }, history: { state: null, replaceState: (_s: unknown, _t: string, to: string) => void (fakeWindow.location.search = to) } };
for (const [name, value] of Object.entries({ sessionStorage: tab, localStorage: device, window: fakeWindow })) Object.defineProperty(globalThis, name, { value, configurable: true });

beforeEach(() => {
  forgetKey();
  tab.map.clear();
  device.map.clear();
});
const X = 'x'.repeat(40);
const DAY = 24 * 60 * 60 * 1000;

test('a key is kept for the tab, or on the device when asked, and is gone everywhere once removed', () => {
  keepKey({ provider: 'openai', key: 'one' }, false);
  assert.deepEqual([ownKey()?.key, tab.map.size, device.map.size], ['one', 1, 0]);
  keepKey({ provider: 'openrouter', key: 'two' }, true);
  assert.deepEqual([ownKey()?.key, tab.map.size, device.map.size], ['two', 0, 1]);
  forgetKey();
  assert.deepEqual([ownKey(), tab.map.size, device.map.size], [undefined, 0, 0]);
});

test('a key on the device goes after 30 days, and choosing a model does not make it last longer', () => {
  mock.timers.enable({ apis: ['Date'], now: Date.UTC(2027, 0, 1) });
  try {
    keepKey({ provider: 'openrouter', key: 'two' }, true);
    mock.timers.tick((DAYS - 1) * DAY);
    chooseModel('some/model');
    assert.equal(ownKey()?.model, 'some/model');
    mock.timers.tick(DAY);
    assert.equal(ownKey(), undefined);
    assert.equal(device.map.size, 0);
  } finally {
    mock.timers.reset();
  }
});

test('what is no key of ours is dropped, and so is one on the device with no end', () => {
  for (const bad of ['nonsense', '{"provider":"evil","key":"k"}', JSON.stringify({ provider: 'openai', key: 'k' }), JSON.stringify({ provider: 'other', key: 'k', url: 'http://evil.test', model: 'm', until: Date.now() + DAY })]) {
    device.setItem('circuithobby:ai-key', bad);
    assert.equal(ownKey(), undefined, bad);
    assert.equal(device.map.size, 0);
  }
});

test('an Anthropic key kept the old way moves over, now with an end', () => {
  device.setItem('circuithobby:own-key', `sk-ant-api03-${X}`);
  watchKeys();
  assert.deepEqual([ownKey()?.provider, [...device.map.keys()]], ['anthropic', ['circuithobby:ai-key']]);
  assert.ok(ownKey()!.until! <= Date.now() + DAYS * DAY);
});

test('whose key it is shows from how it starts, and what is none is said', () => {
  assert.deepEqual([`sk-ant-api03-${X}`, `sk-or-v1-${X}`, `AIza${X}`, `sk-proj-${X}`, `gsk_${X}`, ''].map(providerOf), ['anthropic', 'openrouter', 'google', 'openai', undefined, undefined]);
  assert.equal(wrongWith({ provider: 'openrouter', key: `sk-or-v1-${X}` }), undefined);
  assert.match(wrongWith({ provider: 'openai', key: `sk-or-v1-${X}` })!, /OpenRouter/);
  // Never a sign-in token, nor an admin key.
  for (const key of [`sk-ant-oat01-${X}`, `sk-ant-admin01-${X}`]) assert.match(wrongWith({ provider: 'anthropic', key })!, /not an API key/);
  assert.match(wrongWith({ provider: 'other', key: '', url: 'http://far.test/v1', model: 'm' })!, /https/);
  assert.equal(wrongWith({ provider: 'other', key: '', url: 'http://localhost:11434/v1', model: 'm' }), undefined);
});

test('a key is sent only to an encrypted address, this computer or its own network', () => {
  assert.equal(apiUrl(' https://api.example.com/v1/ '), 'https://api.example.com/v1');
  assert.equal(apiUrl('https://api.example.com/v1/chat/completions'), 'https://api.example.com/v1');
  assert.equal(apiUrl('http://localhost:11434/v1'), 'http://localhost:11434/v1');
  assert.equal(apiUrl('http://192.168.1.20:1234/v1'), 'http://192.168.1.20:1234/v1');
  for (const bad of ['http://192.168.1.20.evil.test', 'http://172.32.0.1/v1', 'http://10.evil.test', 'http://api.example.com/v1', 'http://localhost.evil.test', 'javascript:alert(1)', 'api.example.com', 'https://a:b@x.test/v1', 'https://x.test/v1?k=1']) assert.equal(apiUrl(bad), undefined, bad);
});

test('a key is tried at its own provider only', async (t) => {
  const asked: string[] = [];
  let status = 200;
  t.mock.method(globalThis, 'fetch', async (url: string) => (asked.push(url), new Response('{}', { status })));
  const own = { provider: 'openrouter', key: 'k' } as const;
  assert.equal(await tryKey(own), 'yes');
  status = 401;
  assert.equal(await tryKey(own), 'no');
  status = 403;
  assert.equal(await tryKey(own), 'unsure');
  status = 400;
  assert.equal(await tryKey({ provider: 'google', key: 'k' }), 'no');
  assert.deepEqual([...new Set(asked.map((u) => new URL(u).host))], ['openrouter.ai', 'generativelanguage.googleapis.com']);
});

test('only models that can do the work are offered, the free ones first', () => {
  const m = (id: string, tools = true, image = true) => ({ id, name: id, supported_parameters: tools ? ['tools'] : [], architecture: { input_modalities: image ? ['text', 'image'] : ['text'] } });
  assert.deepEqual(choicesIn('openrouter', { data: [m('b/two'), m('a/one:batch'), m('~a/latest'), m('c/blind', true, false), m('d/words', false), m('z/three:free')] }).map((c) => c.id), ['z/three:free', 'b/two']);
  assert.deepEqual(choicesIn('google', { data: [{ id: 'models/gemini-3.8-flash' }, { id: 'models/gemini-embedding-2' }, { id: 'models/veo' }] }).map((c) => c.id), ['gemini-3.8-flash']);
  assert.deepEqual(choicesIn('openai', { data: [{ id: 'gpt-6-luna' }, { id: 'gpt-image-2.6' }, { id: 'whisper-1' }] }).map((c) => c.id), ['gpt-6-luna']);
  assert.deepEqual(choicesIn('openai', null), []);
});

test('coming back from OpenRouter gives a key only to the browser that asked', async (t) => {
  const sent: any[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => (sent.push([url, JSON.parse(String(init.body))]), Response.json({ key: `sk-or-v1-${X}` })));
  const begun = () => tab.setItem('circuithobby:openrouter', JSON.stringify({ secret: 's3', state: 'st', days: false, hash: '#/make' }));
  // Nothing was begun here: a link someone sent.
  fakeWindow.location.search = '?code=c&state=st';
  await finishSignIn();
  assert.deepEqual([sent.length, ownKey()], [0, undefined]);
  begun();
  fakeWindow.location.search = '?code=c&state=other';
  await finishSignIn();
  assert.deepEqual([sent.length, signInAt()], [0, 'failed']);
  begun();
  fakeWindow.location.search = '?debug=1&code=c&state=st';
  await finishSignIn();
  assert.deepEqual(sent, [['https://openrouter.ai/api/v1/auth/keys', { code: 'c', code_verifier: 's3', code_challenge_method: 'S256' }]]);
  assert.deepEqual([ownKey()?.provider, signInAt(), fakeWindow.location.search], ['openrouter', 'done', '/?debug=1#/make']);
  assert.equal(tab.map.has('circuithobby:openrouter'), false);
});

test('with an own key the request goes to that provider and nowhere else', async (t) => {
  const asked: { url: string; auth: string | null; body: any }[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    asked.push({ url: String(url), auth: new Headers(init.headers).get('authorization'), body: JSON.parse(String(init.body)) });
    return Response.json({ choices: [{ message: { role: 'assistant', content: 'hi' }, finish_reason: 'stop' }] });
  });
  assert.equal(await ownModel(), undefined);
  keepKey({ provider: 'openrouter', key: 'k1' }, false);
  chooseModel('some/model');
  await (await ownModel())!.start({ system: 's', text: 't', size: 'large', effort: 'medium', maxTokens: 10 }).next();
  assert.deepEqual([asked.length, asked[0].url, asked[0].auth, asked[0].body.model], [1, 'https://openrouter.ai/api/v1/chat/completions', 'Bearer k1', 'some/model']);
});

test('a model on their own computer is asked there, with the address space a browser wants named', async (t) => {
  const asked: { url: string; init: any }[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    asked.push({ url: String(url), init });
    return Response.json(String(url).endsWith('/models') ? { data: [{ id: 'nomic-embed-text' }, { id: 'eyes:8b' }] } : { choices: [{ message: { role: 'assistant', content: 'hi' }, finish_reason: 'stop' }] });
  });
  const url = 'http://localhost:11434/v1';
  assert.deepEqual((await choicesFor({ provider: 'ollama', key: '', url })).map((c) => c.id), ['eyes:8b']);
  keepKey({ provider: 'ollama', key: '', url, model: 'eyes:8b' }, true);
  assert.equal(nameOf(ownKey()!), 'Ollama on this device');
  await (await ownModel())!.start({ system: 's', text: 't', size: 'large', effort: 'medium', maxTokens: 10 }).next();
  const { url: to, init } = asked.at(-1)!;
  const body = JSON.parse(init.body);
  assert.deepEqual([to, init.targetAddressSpace, init.headers.authorization, body.model, 'max_tokens' in body], [`${url}/chat/completions`, 'loopback', undefined, 'eyes:8b', false]);
  assert.deepEqual(['http://127.0.0.1:1', 'http://192.168.0.2', 'http://pc.local:1234', 'https://api.example.com'].map(placeOf), ['loopback', 'local', 'local', 'public']);
});
