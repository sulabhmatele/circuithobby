import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { mkdtempSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { TestContext } from 'node:test';
import { PlanFailed } from '../ai.ts';
import { chatGpt, modelsBySize } from '../chatgpt.ts';
import { handleChatGpt } from '../dev.ts';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const part = (x: object) => Buffer.from(JSON.stringify(x)).toString('base64url');
const signed = (claims: object, key = privateKey) => {
  const text = `${part({ alg: 'RS256', kid: 'k' })}.${part(claims)}`;
  return `${text}.${sign('RSA-SHA256', Buffer.from(text), key).toString('base64url')}`;
};
const event = (x: object) => `event: x\r\ndata: ${JSON.stringify(x)}\r\n\r\n`;
const USE = 'openid chatgpt.tokens.use.direct';

// OpenAI, as its pages say it answers.
function openAi() {
  const it = { nonce: '', sub: 'me', scope: USE, lasts: 3600, key: privateKey, refreshed: 0, refuse: '', asked: [] as { url: string; body: string; auth: string | null }[], stream: '' };
  const fetch = (async (url: string, init: RequestInit = {}) => {
    const body = String(init.body ?? '');
    it.asked.push({ url, body, auth: new Headers(init.headers).get('authorization') });
    if (url.endsWith('/jwks.json')) return Response.json({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'k' }] });
    if (url.endsWith('/openid-configuration')) return Response.json({ revocation_endpoint: 'https://auth.openai.com/revoke' });
    if (url.endsWith('/revoke')) return new Response('');
    if (url.endsWith('/oauth/token')) {
      const refresh = new URLSearchParams(body).get('grant_type') === 'refresh_token';
      if (refresh && it.refuse) return Response.json({ error: it.refuse }, { status: 400 });
      if (refresh) it.refreshed++;
      return Response.json({ access_token: `a${it.refreshed}`, refresh_token: `r${it.refreshed}`, expires_in: it.lasts, scope: it.scope, id_token: signed({ iss: 'https://auth.openai.com', aud: 'client-1', sub: it.sub, nonce: it.nonce, exp: Date.now() / 1000 + 60 }, it.key) });
    }
    if (url.endsWith('/models')) return Response.json({ models: [{ slug: 'gpt-9-sol', visibility: 'list' }, { slug: 'gpt-9-luna', visibility: 'list' }, { slug: 'secret', visibility: 'hide' }] });
    // In two pieces, cut in the middle of a line.
    const bytes = new TextEncoder().encode(it.stream);
    return new Response(new ReadableStream({ start: (c) => (c.enqueue(bytes.slice(0, 25)), c.enqueue(bytes.slice(25)), c.close()) }));
  }) as typeof globalThis.fetch;
  return { it, fetch };
}

const place = () => join(mkdtempSync(join(tmpdir(), 'chatgpt-')), 'in', 'chatgpt.json');
type Account = ReturnType<typeof chatGpt>;
// What the browser does: opens the address, says yes, and comes back.
async function signIn(account: Account, it: { nonce: string }, answer: Record<string, string> = { code: 'c', client_id: 'client-1' }) {
  const to = new URL(await account.begin((how) => `http://localhost:5173/?chatgpt=${how}`));
  it.nonce = to.searchParams.get('nonce')!;
  const back = new URL(to.searchParams.get('redirect_uri')!);
  back.search = new URLSearchParams({ state: to.searchParams.get('state')!, ...answer }).toString();
  const response = await fetch(back, { redirect: 'manual' });
  return { to, back, how: response.headers.get('location')?.split('=')[1] };
}
const question = { system: 's', text: 't', size: 'large', effort: 'medium', maxTokens: 10 } as const;

test('a sign-in registers this computer once, is kept for this user only, and is used for questions', async () => {
  const { it, fetch: ask } = openAi();
  const file = place();
  const account = chatGpt({ file, fetch: ask });
  assert.equal(account.state(), 'signed-out');
  const { to, how } = await signIn(account, it);
  assert.equal(how, 'done');
  assert.equal(account.state(), 'ready');
  assert.deepEqual([to.origin, to.searchParams.get('client_id'), to.searchParams.get('agent_name_hint')], ['https://auth.openai.com', 'dynamic_agent_client', 'CircuitHobbyHub']);
  assert.match(to.searchParams.get('redirect_uri')!, /^http:\/\/127\.0\.0\.1:\d+\/auth\/callback$/);
  const host = to.searchParams.get('ext_agent_host_id');
  assert.match(host!, /^urn:uuid:/);
  if (process.platform !== 'win32') assert.equal(statSync(file).mode & 0o777, 0o600);

  it.stream = event({ type: 'response.output_text.delta', delta: 'h' }) + event({ type: 'response.output_item.done', item: { type: 'message', content: [{ type: 'output_text', text: 'hi' }] } }) + event({ type: 'response.completed', response: { status: 'completed', output: [] } });
  assert.equal((await (await account.model()).start(question).next()).text, 'hi');
  const sent = it.asked.at(-1)!;
  const body = JSON.parse(sent.body);
  assert.deepEqual([sent.url, sent.auth, body.model, body.store, body.stream, 'max_output_tokens' in body], ['https://api.openai.com/v1/responses', 'Bearer a0', 'gpt-9-sol', false, true, false]);

  assert.equal(await account.signOut(), true);
  assert.equal(account.state(), 'signed-out');
  assert.doesNotMatch(readFileSync(file, 'utf8'), /"a0"|"r0"/);
  assert.match(it.asked.at(-1)!.body, /token=r0/);
  // The same computer and registration the next time.
  const again = (await signIn(account, it, { code: 'c' })).to.searchParams;
  assert.deepEqual([again.get('client_id'), again.get('ext_agent_host_id'), again.get('agent_name_hint')], ['client-1', host, null]);
});

test('nothing is connected without a yes to the plan, or by a sign-in that is not certain', async (t: TestContext) => {
  const other = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
  for (const [name, change, answer, how] of [
    ['said no', {}, { error: 'access_denied' }, 'declined'],
    ['no plan in what was granted', { scope: 'openid' }, undefined, 'declined'],
    ['signed by someone else', { key: other }, undefined, 'failed'],
    ['no client came back', {}, { code: 'c' }, 'failed'],
  ] as const) {
    await t.test(name, async () => {
      const { it, fetch: ask } = openAi();
      Object.assign(it, change);
      const account = chatGpt({ file: place(), fetch: ask });
      assert.equal((await signIn(account, it, answer)).how, how);
      assert.equal(account.state(), 'signed-out');
    });
  }
});

test('a page that does not know the state gets nothing, and the sign-in goes on', async () => {
  const { it, fetch: ask } = openAi();
  const account = chatGpt({ file: place(), fetch: ask });
  const to = new URL(await account.begin(() => 'http://localhost:5173/'));
  const back = to.searchParams.get('redirect_uri')!;
  assert.equal((await fetch(`${back}?state=guess&code=c&client_id=client-1`)).status, 404);
  it.nonce = to.searchParams.get('nonce')!;
  assert.equal((await fetch(`${back}?state=${to.searchParams.get('state')}&code=c&client_id=client-1`, { redirect: 'manual' })).status, 302);
  assert.equal(account.state(), 'ready');
});

test('access is renewed once for two questions at a time, and one that is over is forgotten', async () => {
  const { it, fetch: ask } = openAi();
  it.lasts = 30;
  const account = chatGpt({ file: place(), fetch: ask });
  await signIn(account, it);
  it.lasts = 3600;
  await Promise.all([account.model(), account.model()]);
  assert.equal(it.refreshed, 1);

  it.lasts = 30;
  await signIn(account, it, { code: 'c' });
  it.refuse = 'temporarily_unavailable';
  await assert.rejects(account.model(), (e) => e instanceof PlanFailed && e.why === 'busy');
  assert.equal(account.state(), 'ready');
  it.refuse = 'invalid_grant';
  await assert.rejects(account.model(), (e) => e instanceof PlanFailed && e.why === 'signed-out');
  assert.equal(account.state(), 'signed-out');
});

test('a plan that is used up or not allowed is told as that, and not asked again', async () => {
  const { it, fetch: ask } = openAi();
  const account = chatGpt({ file: place(), fetch: ask });
  await signIn(account, it);
  for (const [code, why] of [['subscription_sharing_usage_limit_exceeded', 'plan-limit'], ['subscription_sharing_user_not_eligible', 'no-plan']]) {
    it.stream = event({ type: 'response.failed', response: { error: { code, message: 'No.' } } });
    const before = it.asked.length;
    const model = await account.model();
    await assert.rejects(model.start(question).next(), (e) => e instanceof PlanFailed && e.why === why);
    assert.equal(it.asked.filter((a, i) => i >= before && a.url.endsWith('/responses')).length, 1);
  }
});

test('models are chosen by size from what the plan has', () => {
  const list = (...slugs: string[]) => ({ models: slugs.map((slug) => ({ slug, visibility: 'list' })) });
  assert.deepEqual(modelsBySize(list('new', 'gpt-9-terra', 'gpt-9-luna', 'gpt-9-sol')), { large: 'gpt-9-sol', medium: 'gpt-9-terra', small: 'gpt-9-luna' });
  assert.deepEqual(modelsBySize(list('one', 'two')), { large: 'one', medium: 'one', small: 'one' });
  assert.equal(modelsBySize({ models: [] }), undefined);
});

test('only the site itself can begin a sign-in, and it comes back to a screen of the site', async () => {
  let back = '';
  const account = { begin: async (to: (how: 'done') => string) => ((back = to('done')), 'https://auth.openai.com/x'), signOut: async () => true };
  const ask = (body: object, headers: Record<string, string> = {}) =>
    handleChatGpt(new Request('http://localhost:5173/api/chatgpt', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }), account);
  assert.equal((await ask({ do: 'sign-in', hash: '#/make' })).status, 200);
  assert.equal(back, 'http://localhost:5173/?chatgpt=done#/make');
  await ask({ do: 'sign-in', hash: '#//x"><script>' });
  assert.equal(back, 'http://localhost:5173/?chatgpt=done');
  for (const headers of [{ origin: 'https://evil.test' }, { 'sec-fetch-site': 'cross-site' }, { 'content-type': 'text/plain' }]) assert.equal((await ask({ do: 'sign-out' }, headers as Record<string, string>)).status, 400);
});
