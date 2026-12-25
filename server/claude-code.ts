// The helper and the reader with Claude Code instead of an API key, for someone who runs this site on
// their own computer and is signed in to Claude Code there. It starts the `claude` program they
// installed, as it is, and that program signs in and talks to Anthropic: the sign-in is never read,
// copied or asked for here.
//
// Only the dev server uses this (dev.ts), and only for a browser on the same computer. The published site
// must not: Anthropic allows people to use their own Claude plan in Claude Code, but not a site to
// offer Claude sign-in to its visitors or to answer them from someone's plan.
// https://code.claude.com/docs/en/legal-and-compliance

import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { READING_PROMPT, TURN_PROMPT } from '../core/src/reading-prompt.ts';
import { askedInWords, isObj, MAX_TURNS, PLAN_MODEL, PLAN_PROMPT, PlanFailed, planTools } from './plan.ts';
import type { Ask } from './help.ts';
import type { PlanOptions } from './plan.ts';
import type { ClaudeCodeState, Look, Plan, PlanError, PlanRequest, ReadAnswer } from './protocol.ts';
import { ANSWER_SHAPE, ASK, looksFrom, TURN_SHAPE } from './read.ts';
import type { ReadEnv } from './read.ts';

// Answers when the plan's own model is busy or not part of someone's Claude plan.
const FALLBACK = 'claude-sonnet-5-6';
const PLAN_TIME = 900_000;
const READ_TIME = 180_000;
const TOOLS_FILE = fileURLToPath(new URL('./plan-tools.ts', import.meta.url));
const SERVER = 'circuit';

// An API key set on the machine would be used, and billed, before the sign-in. And started from a
// terminal inside Claude Code, the program must not think that it is part of that session.
const LEAVE_OUT = ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_BASE_URL', 'CLAUDECODE'];
function surroundings(): NodeJS.ProcessEnv {
  const env = { ...process.env, ENABLE_TOOL_SEARCH: 'false' } as NodeJS.ProcessEnv;
  for (const name of LEAVE_OUT) delete env[name];
  return env;
}

// How to start a program by its name. On Windows, npm installs it as a .cmd file, which only a shell can
// start, and a shell would read what is in the arguments. So the program that file starts is
// looked up in it and started itself.
export function startOf(program: string, { windows = process.platform === 'win32', path = process.env.PATH ?? process.env.Path ?? '', separator = delimiter } = {}): [string, ...string[]] {
  if (!windows || /[\\/]/.test(program)) return [program];
  for (const folder of path.split(separator).filter(Boolean)) {
    const exe = join(folder, `${program}.exe`);
    if (existsSync(exe)) return [exe];
    const cmd = join(folder, `${program}.cmd`);
    if (!existsSync(cmd)) continue;
    const inside = [...readFileSync(cmd, 'utf8').matchAll(/"%(?:~dp0|dp0%)\\?([^"%]+\.(?:exe|[cm]?js))"/gi)].map((m) => m[1]).filter((x) => !/^node\.exe$/i.test(x)).at(-1);
    if (!inside) continue;
    const file = join(folder, ...inside.split('\\'));
    return /js$/i.test(file) ? [process.execPath, file] : [file];
  }
  return [program];
}

// Whether it is installed and signed in. Asks the program itself.
export function claudeCodeState(program = 'claude'): Promise<ClaudeCodeState> {
  return new Promise((resolve) => {
    let said = '';
    const [command, ...first] = startOf(program);
    const child = spawn(command, [...first, 'auth', 'status'], { env: surroundings(), stdio: ['ignore', 'pipe', 'ignore'], timeout: 4000, windowsHide: true });
    child.stdout.on('data', (data) => (said += data));
    child.on('error', () => resolve('missing'));
    child.on('close', () => {
      try {
        resolve(JSON.parse(said).loggedIn === true ? 'ready' : 'signed-out');
      } catch {
        resolve('signed-out');
      }
    });
  });
}

type Event = Record<string, any>;

interface Run {
  program: string;
  args: string[];
  images: string[];
  text: string;
  time: number;
  signal?: AbortSignal;
}

// Runs it once and gives each line it says. It has none of its own tools (no files, no commands), none
// of the user's settings, instructions or other servers, and keeps no record of the conversation.
async function* run({ program, args, images, text, time, signal }: Run): AsyncGenerator<Event> {
  let child: ChildProcess | undefined;
  try {
    const [command, ...first] = startOf(program);
    child = spawn(
      command,
      [...first, '-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--tools', '', '--setting-sources', '', '--strict-mcp-config', '--disable-slash-commands', '--no-session-persistence', ...args],
      { cwd: tmpdir(), env: surroundings(), stdio: ['pipe', 'pipe', 'ignore'], signal: AbortSignal.any([AbortSignal.timeout(time), ...(signal ? [signal] : [])]), windowsHide: true },
    );
    let missing = false;
    child.on('error', (e) => (missing = (e as NodeJS.ErrnoException).code === 'ENOENT'));
    // It may be gone before it has read everything.
    child.stdin!.on('error', () => {});
    const content = [...images.map((data) => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } })), { type: 'text', text }];
    child.stdin!.end(`${JSON.stringify({ type: 'user', message: { role: 'user', content }, parent_tool_use_id: null })}\n`);
    for await (const line of createInterface({ input: child.stdout!, crlfDelay: Infinity })) {
      let event: unknown;
      try {
        event = JSON.parse(line);
      } catch {
        continue;
      }
      if (!isObj(event)) continue;
      // It would go on trying for minutes with a sign-in that has ended.
      if (event.subtype === 'api_retry' && (event.error === 'authentication_failed' || event.error === 'billing_error')) throw new PlanFailed(whyNot(event.error, ''));
      yield event;
    }
    if (missing) throw new PlanFailed('signed-out');
  } finally {
    child?.kill();
  }
}

// What went wrong, from the kind it names or else from its words.
function whyNot(kind: unknown, text: unknown): PlanError {
  const said = `${String(kind ?? '')} ${String(text ?? '')}`;
  if (/authentication_failed|oauth_org_not_allowed|not logged in|\/login/i.test(said)) return 'signed-out';
  if (/billing_error|credit balance/i.test(said)) return 'credit';
  if (/usage limit|(session|weekly|opus|sonnet) limit|hit your .*limit/i.test(said)) return 'plan-limit';
  if (/rate_limit|overloaded/i.test(said)) return 'busy';
  return 'failed';
}

export interface ClaudeCode {
  program?: string;
}

export async function planWithClaudeCode(asked: PlanRequest, { library, model = PLAN_MODEL, signal, onStep, log }: PlanOptions, { program = 'claude' }: ClaudeCode = {}): Promise<Plan> {
  const servers = { mcpServers: { [SERVER]: { type: 'stdio', command: process.execPath, args: [TOOLS_FILE] } } };
  const args = [
    ...['--model', model, '--effort', 'medium'],
    ...(model === FALLBACK ? [] : ['--fallback-model', FALLBACK]),
    ...['--system-prompt', PLAN_PROMPT],
    ...['--mcp-config', JSON.stringify(servers), '--allowedTools', `mcp__${SERVER}`],
  ];
  const given = new Map<string, Record<string, unknown>>();
  const turns = new Set<string>();
  let kind: unknown;
  onStep?.('thinking');
  for await (const event of run({ program, args, images: asked.images, text: askedInWords(asked), time: PLAN_TIME, signal })) {
    if (event.type === 'assistant') {
      kind = event.error ?? kind;
      if (event.message?.id) turns.add(event.message.id);
      if (turns.size > MAX_TURNS) throw new PlanFailed('stuck');
      if (event.message?.stop_reason === 'refusal') throw new PlanFailed('refused');
      for (const block of event.message?.content ?? []) {
        if (block.type !== 'tool_use') continue;
        onStep?.(block.name.endsWith('__find_part') ? 'parts' : 'checking');
        if (block.name.endsWith('__give_plan') && isObj(block.input)) given.set(block.id, block.input);
      }
    }
    if (event.type === 'user') {
      for (const block of Array.isArray(event.message?.content) ? event.message.content : []) {
        const input = block.type === 'tool_result' ? given.get(block.tool_use_id) : undefined;
        if (!input) continue;
        if (block.is_error) {
          onStep?.('mending');
          continue;
        }
        // Taken by the tools it was given to. Judged once more here, so that nothing but these checks decides:
        // the first time tells the findings that it chose to keep, the second gives the plan.
        const tools = planTools(library);
        const { plan } = await tools.use('give_plan', input);
        const kept = plan ?? (await tools.use('give_plan', input)).plan;
        if (!kept) throw new PlanFailed('failed');
        log?.(`plan by Claude Code, ${turns.size} turns`);
        return kept;
      }
    }
    if (event.type === 'result') {
      if (event.is_error || event.subtype !== 'success') {
        log?.(`Claude Code: ${String(event.result ?? event.subtype).slice(0, 300)}`);
        throw new PlanFailed(event.stop_reason === 'refusal' ? 'refused' : whyNot(kind, event.result));
      }
      throw new PlanFailed(event.stop_reason === 'refusal' ? 'refused' : 'stuck');
    }
  }
  throw new PlanFailed('failed');
}

// One look at a schematic, as lookAt() in read.ts does it with a key.
export async function lookWithClaudeCode(
  { image, look }: { image: string; look: Look },
  { env = {}, signal, log }: { env?: ReadEnv; signal?: AbortSignal; log?: (line: string) => void } = {},
  { program = 'claude' }: ClaudeCode = {},
): Promise<ReadAnswer> {
  const { model, effort } = looksFrom(env)[look];
  const quick = look === 0;
  const args = ['--model', model, '--effort', effort, '--system-prompt', quick ? TURN_PROMPT : READING_PROMPT, '--json-schema', JSON.stringify(quick ? TURN_SHAPE : ANSWER_SHAPE)];
  const text = quick ? ASK[0] : `${ASK[look]} If the picture is not a schematic, give empty lists.`;
  let kind: unknown;
  try {
    for await (const event of run({ program, args, images: [image], text, time: READ_TIME, signal })) {
      if (event.type === 'assistant') kind = event.error ?? kind;
      if (event.type !== 'result') continue;
      if (event.structured_output !== undefined && !event.is_error) return { reading: event.structured_output };
      log?.(`Claude Code: ${String(event.result ?? event.subtype).slice(0, 300)}`);
      if (!event.is_error) return { error: 'unreadable' };
      const why = whyNot(kind, event.result);
      return { error: why === 'signed-out' || why === 'credit' ? 'off' : why === 'plan-limit' || why === 'busy' ? 'busy' : 'failed' };
    }
  } catch (e) {
    log?.(`Claude Code: ${e instanceof Error ? e.message : 'unknown'}`);
    if (e instanceof PlanFailed && e.why !== 'failed') return { error: 'off' };
  }
  return { error: 'failed' };
}

// One short question (help.ts), as askJson() in ai.ts asks it with a key.
const HELP_TIME = 300_000;
const HELP_MODELS = { small: 'haiku', medium: 'sonnet', large: 'opus' };
export const askWithClaudeCode =
  ({ program = 'claude' }: ClaudeCode = {}): Ask =>
  async ({ system, text, images, shape, size, effort }, { signal, log } = {}) => {
    const args = ['--model', HELP_MODELS[size], '--effort', effort, '--system-prompt', system, '--json-schema', JSON.stringify(shape)];
    let kind: unknown;
    for await (const event of run({ program, args, images: images ?? [], text, time: HELP_TIME, signal })) {
      if (event.type === 'assistant') kind = event.error ?? kind;
      if (event.type !== 'result') continue;
      if (event.structured_output !== undefined && !event.is_error) return event.structured_output;
      log?.(`Claude Code: ${String(event.result ?? event.subtype).slice(0, 300)}`);
      throw new PlanFailed(event.stop_reason === 'refusal' ? 'refused' : event.is_error ? whyNot(kind, event.result) : 'failed');
    }
    throw new PlanFailed('failed');
  };
