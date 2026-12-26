// The helper and the reader with someone's own ChatGPT plan instead of an API key, on a site they run on
// their own computer. OpenAI offers this to open-source apps: they sign in at OpenAI in their browser, and
// this computer gets a token of its own that may use their plan. No client ID has to be asked for: the
// first sign-in registers the app for that person.
// https://developers.openai.com/siwc/token-sharing-open-source
//
// Only the dev server uses this (dev.ts), and only for a browser on the same computer. The published site
// must not: OpenAI's terms want the token kept, and the requests made, where only that person is in control.
// https://openai.com/policies/sign-in-with-chatgpt-terms/

import { createHash, createPublicKey, randomBytes, randomUUID, verify } from 'node:crypto';
import type { JsonWebKey } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { isObj, PlanFailed } from './ai.ts';
import type { Model, Size } from './ai.ts';
import { responses } from './ai-open.ts';
import type { ChatGptState } from './protocol.ts';

const ISSUER = 'https://auth.openai.com';
const AUTHORIZE = `${ISSUER}/api/accounts/authorize`;
const TOKEN = `${ISSUER}/api/accounts/oauth/token`;
const DISCOVERY = `${ISSUER}/.well-known/openid-configuration`;
const KEYS = `${ISSUER}/.well-known/jwks.json`;
const API = 'https://api.openai.com/v1';
const NEW_CLIENT = 'dynamic_agent_client';
const NAME = 'CircuitHobbyHub';
// Without the last one a sign-in says who they are, and may not use their plan.
const USE = 'chatgpt.tokens.use.direct';
const SCOPE = `openid profile email offline_access resource.invoke ${USE}`;
const PATH = '/auth/callback';
const MINUTE = 60_000;

interface Tokens {
  access: string;
  refresh?: string;
  // In ms.
  until: number;
  notBefore: number;
}
interface Saved {
  // This computer, for OpenAI. Made up here once; it says nothing about the computer.
  host: string;
  // What the first sign-in registered, and for whom.
  client?: string;
  who?: string;
  tokens?: Tokens;
}

// declined: they said no, or not to the use of their plan.
export type SignedIn = 'done' | 'declined' | 'failed';

export interface Options {
  // Where the sign-in is kept, readable by this user only.
  file?: string;
  fetch?: typeof fetch;
}

const base64url = (bytes: Buffer) => bytes.toString('base64url');
const fromPart = (part: string): unknown => JSON.parse(Buffer.from(part, 'base64url').toString());

export function chatGpt({ file = join(homedir(), '.circuithobbyhub', 'chatgpt.json'), fetch: ask = fetch }: Options = {}) {
  const read = (): Saved => {
    try {
      const saved: unknown = JSON.parse(readFileSync(file, 'utf8'));
      if (isObj(saved) && typeof saved.host === 'string') return saved as unknown as Saved;
    } catch {
      // None yet.
    }
    return { host: `urn:uuid:${randomUUID()}` };
  };
  // Whole or not at all: a refresh token that is half written is lost for good.
  const write = (saved: Saved): void => {
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
    writeFileSync(`${file}.new`, JSON.stringify(saved, null, 2), { mode: 0o600 });
    renameSync(`${file}.new`, file);
  };

  const form = (url: string, fields: Record<string, string>) =>
    ask(url, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(fields).toString(), signal: AbortSignal.timeout(20_000) });

  const tokensIn = (said: Record<string, unknown>, before?: Tokens): Tokens => {
    if (typeof said.access_token !== 'string' || !said.access_token) throw new Error('no access token');
    return {
      access: said.access_token,
      refresh: typeof said.refresh_token === 'string' ? said.refresh_token : before?.refresh,
      until: Date.now() + (Number(said.expires_in) || 3600) * 1000,
      // Seconds since 1970, or a date.
      notBefore: typeof said.earliest_refresh_at === 'number' ? said.earliest_refresh_at * 1000 : Date.parse(String(said.earliest_refresh_at)) || 0,
    };
  };

  // Who signed in, once it is certain that OpenAI says so, to this app and in this attempt.
  const whoIn = async (idToken: unknown, client: string, nonce: string): Promise<string> => {
    const [head, body, signature] = String(idToken).split('.');
    const { alg, kid } = fromPart(head) as { alg?: string; kid?: string };
    const { keys } = (await (await ask(KEYS, { signal: AbortSignal.timeout(20_000) })).json()) as { keys: (JsonWebKey & { kid?: string })[] };
    const key = keys.find((k) => k.kid === kid);
    if (alg !== 'RS256' || !key || !verify('RSA-SHA256', Buffer.from(`${head}.${body}`), createPublicKey({ key, format: 'jwk' }), Buffer.from(signature, 'base64url'))) throw new Error('the ID token is not signed by OpenAI');
    const said = fromPart(body) as Record<string, unknown>;
    if (said.iss !== ISSUER || ![said.aud].flat().includes(client) || !(Number(said.exp) * 1000 > Date.now()) || said.nonce !== nonce || typeof said.sub !== 'string') throw new Error('the ID token is not for this sign-in');
    return said.sub;
  };

  // Tells OpenAI that the sign-in is over. False when that isn't certain.
  const revoke = async (refresh: string | undefined, client: string | undefined): Promise<boolean> => {
    if (!refresh || !client) return false;
    try {
      const { revocation_endpoint } = (await (await ask(DISCOVERY, { signal: AbortSignal.timeout(10_000) })).json()) as { revocation_endpoint?: unknown };
      const url = new URL(String(revocation_endpoint));
      return url.origin === ISSUER && (await form(url.href, { token: refresh, token_type_hint: 'refresh_token', client_id: client })).ok;
    } catch {
      return false;
    }
  };

  let waiting: Server | undefined;

  // Begins a sign-in and gives the address at OpenAI to open. They come back to a server on this computer
  // that is there for this one sign-in, and it sends them on to `back`.
  async function begin(back: (how: SignedIn) => string, log?: (line: string) => void): Promise<string> {
    waiting?.close();
    const saved = read();
    // Before the first sign-in, so that this computer stays the same one.
    write(saved);
    const [state, nonce, secret] = [0, 1, 2].map(() => base64url(randomBytes(32)));
    const server = createServer();
    waiting = server;
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    // By number: OpenAI doesn't take "localhost". Only the port may differ from one time to the next.
    const redirect = `http://127.0.0.1:${(server.address() as AddressInfo).port}${PATH}`;
    const end = setTimeout(() => server.close(), 15 * MINUTE);
    end.unref();
    server.on('close', () => clearTimeout(end));

    const finish = async (query: URLSearchParams): Promise<SignedIn> => {
      if (query.get('error')) {
        if (query.get('error') === 'access_denied') return 'declined';
        // What was registered may be gone: the next try registers anew.
        write({ host: saved.host });
        throw new Error(`OpenAI said ${query.get('error')}`);
      }
      const given = query.get('client_id');
      if (saved.client && given && given !== saved.client) throw new Error('another client came back');
      const client = saved.client ?? given;
      const code = query.get('code');
      if (!client || client === NEW_CLIENT || !code) throw new Error('no client or no code came back');
      const response = await form(TOKEN, { grant_type: 'authorization_code', client_id: client, code, code_verifier: secret, redirect_uri: redirect, resource: API });
      const said = (await response.json().catch(() => ({}))) as Record<string, unknown>;
      if (!response.ok) throw new Error(`the token was refused: ${response.status} ${typeof said.error === 'string' ? said.error : ''}`);
      const who = await whoIn(said.id_token, client, nonce);
      if (saved.who && saved.who !== who) {
        write({ host: saved.host });
        throw new Error('another account signed in than before; the next try registers it');
      }
      const tokens = tokensIn(said);
      if (!String(said.scope ?? '').split(' ').includes(USE)) {
        write({ host: saved.host, client, who });
        await revoke(tokens.refresh, client);
        return 'declined';
      }
      models = undefined;
      write({ host: saved.host, client, who, tokens });
      return 'done';
    };

    server.on('request', async (req, res) => {
      const url = new URL(req.url ?? '/', redirect);
      // Any page can send a browser here. Only the one who began this knows the state.
      if (url.pathname !== PATH || url.searchParams.get('state') !== state) {
        res.writeHead(404).end();
        return;
      }
      server.close();
      let how: SignedIn = 'failed';
      try {
        how = await finish(url.searchParams);
      } catch (e) {
        log?.(`ChatGPT sign-in failed: ${e instanceof Error ? e.message : 'unknown'}`);
      }
      res.writeHead(302, { location: back(how), 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', connection: 'close' }).end();
    });

    const to = new URL(AUTHORIZE);
    to.search = new URLSearchParams({
      client_id: saved.client ?? NEW_CLIENT,
      ...(saved.client ? {} : { agent_name_hint: NAME }),
      ext_agent_host_id: saved.host,
      response_type: 'code',
      redirect_uri: redirect,
      scope: SCOPE,
      resource: API,
      state,
      nonce,
      code_challenge_method: 'S256',
      code_challenge: base64url(createHash('sha256').update(secret).digest()),
    }).toString();
    return to.href;
  }

  const state = (): ChatGptState => (read().tokens ? 'ready' : 'signed-out');

  // Forgets the sign-in here in any case. False when OpenAI may still count it as signed in.
  async function signOut(): Promise<boolean> {
    const { tokens, ...rest } = read();
    models = undefined;
    write(rest);
    return revoke(tokens?.refresh, rest.client);
  }

  // One at a time: each refresh token works once.
  let refreshing: Promise<string> | undefined;
  async function refresh(): Promise<string> {
    const saved = read();
    const { client, tokens } = saved;
    if (!tokens || !client) throw new PlanFailed('signed-out');
    const left = tokens.until - Date.now();
    // Enough for the longest plan.
    if (left > 15 * MINUTE || (left > MINUTE && Date.now() < tokens.notBefore)) return tokens.access;
    let status = 0;
    let said: Record<string, unknown> = {};
    try {
      if (tokens.refresh) {
        const response = await form(TOKEN, { grant_type: 'refresh_token', client_id: client, refresh_token: tokens.refresh, resource: API });
        status = response.status;
        said = (await response.json().catch(() => ({}))) as Record<string, unknown>;
        if (response.ok) {
          const next = tokensIn(said, tokens);
          write({ ...saved, tokens: next });
          return next.access;
        }
      }
    } catch {
      // No connection. The sign-in stays.
    }
    const code = isObj(said.error) ? said.error.code : said.error;
    if (!tokens.refresh || /^(invalid_grant|invalid_refresh_token|token_expired|refresh_token_\w+)$/.test(String(code))) {
      if (left > MINUTE) return tokens.access;
      write({ ...saved, tokens: undefined });
      throw new PlanFailed('signed-out');
    }
    if (left > MINUTE) return tokens.access;
    throw new PlanFailed('busy', `The sign-in couldn't be renewed: ${status} ${String(code ?? '')}`);
  }
  const token = (): Promise<string> => (refreshing ??= refresh().finally(() => (refreshing = undefined)));

  // Which models their plan has, asked once in a while.
  let models: { at: number; by: Record<Size, string> } | undefined;
  async function modelsFor(access: string): Promise<Record<Size, string>> {
    if (models && Date.now() - models.at < 60 * MINUTE) return models.by;
    let response: Response;
    try {
      response = await ask(`${API}/models`, { headers: { authorization: `Bearer ${access}` }, signal: AbortSignal.timeout(20_000) });
    } catch (e) {
      throw new PlanFailed('unreachable', e instanceof Error ? e.message : undefined);
    }
    if (!response.ok) throw new PlanFailed(response.status === 401 ? 'signed-out' : response.status === 403 ? 'no-plan' : 'busy', `models: ${response.status}`);
    const by = modelsBySize(await response.json().catch(() => undefined));
    if (!by) throw new PlanFailed('no-plan', 'The plan lists no model.');
    models = { at: Date.now(), by };
    return by;
  }

  async function model(): Promise<Model> {
    const access = await token();
    return onPlan(responses({ url: API, key: access, models: await modelsFor(access), plan: true, fetch: ask }));
  }

  return { state, begin, signOut, model };
}
export type ChatGpt = ReturnType<typeof chatGpt>;

// The best model there is for each kind of work, from the list as OpenAI orders it for this person.
export function modelsBySize(said: unknown): Record<Size, string> | undefined {
  const list = isObj(said) && Array.isArray(said.models) ? said.models : [];
  const slugs = list.filter((m) => isObj(m) && m.visibility === 'list' && typeof m.slug === 'string').map((m) => m.slug as string);
  if (!slugs.length) return undefined;
  const named = (name: string) => slugs.find((s) => s.includes(name));
  const large = named('-sol') ?? slugs[0];
  const medium = named('-terra') ?? large;
  return { large, medium, small: named('-luna') ?? medium };
}

// What a key's trouble means where there is no key.
function onPlan(model: Model): Model {
  return {
    start(opening) {
      const chat = model.start(opening);
      return {
        next: (reply, signal) =>
          chat.next(reply, signal).catch((e) => {
            if (e instanceof PlanFailed && (e.why === 'key' || e.why === 'credit')) throw new PlanFailed(e.message.startsWith('401') ? 'signed-out' : 'no-plan', e.message);
            throw e;
          }),
      };
    },
  };
}
