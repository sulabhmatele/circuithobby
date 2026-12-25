import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readCatalogFiles } from '../catalog-files.ts';
import { askWithClaudeCode, claudeCodeState, lookWithClaudeCode, planWithClaudeCode, startOf } from '../claude-code.ts';
import { onThisComputer } from '../dev.ts';
import { handlePlan, PlanFailed } from '../plan.ts';
import type { PlanStep } from '../protocol.ts';
import { handleRead } from '../read.ts';
import { libraryFrom } from '../tools.ts';

const JPEG = '/9j/4AAQSkZJRg==';
const ASKED = { want: 'A blinking light', have: 'Raspberry Pi 3B', images: [JPEG] };
const library = libraryFrom(readCatalogFiles());
const dir = mkdtempSync(join(tmpdir(), 'claude-code-test-'));
after(() => rmSync(dir, { recursive: true, force: true }));

// Stands in for the `claude` program: says these lines, and writes down how it was started.
let made = 0;
function claude(lines: unknown[], { hang = false } = {}) {
  const program = join(dir, `claude-${++made}`);
  const wrote = `${program}.json`;
  writeFileSync(
    program,
    `#!${process.execPath}
const { readFileSync, writeFileSync } = require('node:fs');
const input = process.argv[2] === 'auth' ? '' : readFileSync(0, 'utf8');
writeFileSync(${JSON.stringify(wrote)}, JSON.stringify({ args: process.argv.slice(2), input, env: Object.keys(process.env) }));
for (const line of ${JSON.stringify(lines)}) console.log(typeof line === 'string' ? line : JSON.stringify(line));
${hang ? 'setInterval(() => {}, 1000);' : ''}`,
  );
  chmodSync(program, 0o755);
  return { program, started: () => JSON.parse(readFileSync(wrote, 'utf8')) as { args: string[]; input: string; env: string[] } };
}

const piLed = (resistor: boolean) => ({
  parts: [{ ref: 'U1', kind: 'ic', part: 'RPI-3B' }, { ref: 'D1', kind: 'led', value: 'red' }, ...(resistor ? [{ ref: 'R1', kind: 'resistor', value: '330' }] : [])],
  nets: resistor
    ? [{ name: 'LED', pins: ['U1.GP17', 'R1.1'] }, { name: 'A', pins: ['R1.2', 'D1.A'] }, { name: 'GND', pins: ['D1.K', 'U1.GND'] }]
    : [{ name: 'LED', pins: ['U1.GP17', 'D1.A'] }, { name: 'GND', pins: ['D1.K', 'U1.GND'] }],
  supplies: [{ net: 'GND', volts: 0 }],
});
const planOf = (circuit: unknown) => ({ title: 'Blinking light', summary: 'A Pi blinks an LED.', circuit });
const uses = (id: string, name: string, input: unknown) => ({ type: 'assistant', message: { id: `msg_${id}`, content: [{ type: 'tool_use', id, name: `mcp__circuit__${name}`, input }] } });
const result = (id: string, bad = false) => ({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, is_error: bad, content: 'x' }] } });
const ended = (more: object = {}) => ({ type: 'result', subtype: 'success', is_error: false, result: '', ...more });
const why = (expected: string) => (e: unknown) => {
  assert.ok(e instanceof PlanFailed);
  assert.equal(e.why, expected);
  return true;
};

test('it says whether Claude Code is there and signed in', async () => {
  assert.equal(await claudeCodeState(claude([{ loggedIn: true }]).program), 'ready');
  assert.equal(await claudeCodeState(claude([{ loggedIn: false }]).program), 'signed-out');
  assert.equal(await claudeCodeState(claude(['what?']).program), 'signed-out');
  assert.equal(await claudeCodeState(join(dir, 'not-there')), 'missing');
});

test('on Windows it is found where npm or its installer puts it, and started without a shell', () => {
  const [npm, own, none] = ['npm', 'own', 'none'].map((name) => join(dir, name));
  for (const folder of [npm, own, none]) mkdirSync(folder);
  const on = (...folders: string[]) => startOf('claude', { windows: true, path: folders.join(';'), separator: ';' });
  // As npm writes them, for a script and for a program.
  writeFileSync(join(npm, 'claude.cmd'), '@ECHO off\r\nIF EXIST "%dp0%\\node.exe" (\r\n  SET "_prog=%dp0%\\node.exe"\r\n)\r\nendLocal & "%_prog%"  "%dp0%\\node_modules\\@anthropic-ai\\claude-code\\cli.js" %*\r\n');
  assert.deepEqual(on(none, npm), [process.execPath, join(npm, 'node_modules', '@anthropic-ai', 'claude-code', 'cli.js')]);
  writeFileSync(join(npm, 'claude.cmd'), '@ECHO off\r\n"%dp0%\\node_modules\\@anthropic-ai\\claude-code\\bin\\claude.exe"   %*\r\n');
  assert.deepEqual(on(npm), [join(npm, 'node_modules', '@anthropic-ai', 'claude-code', 'bin', 'claude.exe')]);
  writeFileSync(join(own, 'claude.exe'), '');
  assert.deepEqual(on(own, npm), [join(own, 'claude.exe')]);
  assert.deepEqual(on(none), ['claude']);
  assert.deepEqual(startOf('claude', { windows: false }), ['claude']);
});

test('the plan that its tools took reaches the user, and the program is stopped', async () => {
  const cc = claude(
    ['not json', uses('a', 'find_part', { query: 'pi' }), result('a'), uses('b', 'give_plan', planOf(piLed(false))), result('b', true), uses('c', 'give_plan', planOf(piLed(true))), result('c')],
    { hang: true },
  );
  const steps: PlanStep[] = [];
  const plan = await planWithClaudeCode(ASKED, { library, onStep: (s) => steps.push(s) }, cc);
  assert.equal(plan.circuit?.parts.length, 3);
  assert.deepEqual(steps, ['thinking', 'parts', 'checking', 'mending', 'checking']);
});

test('what someone typed goes in as input, never as an argument, with no tools of its own and no API key', async () => {
  const before = process.env.ANTHROPIC_API_KEY;
  process.env.ANTHROPIC_API_KEY = 'not-real';
  const cc = claude([uses('c', 'give_plan', planOf(piLed(true))), result('c')]);
  try {
    await planWithClaudeCode({ ...ASKED, want: '--dangerous $(whoami)' }, { library }, cc);
  } finally {
    if (before === undefined) delete process.env.ANTHROPIC_API_KEY;
    else process.env.ANTHROPIC_API_KEY = before;
  }
  const { args, input, env } = cc.started();
  assert.doesNotMatch(args.join(' '), /whoami/);
  const { content } = JSON.parse(input).message;
  assert.equal(content[0].source.data, JPEG);
  assert.match(content[1].text, /whoami/);
  assert.equal(args[args.indexOf('--tools') + 1], '');
  assert.equal(args[args.indexOf('--setting-sources') + 1], '');
  assert.ok(args.includes('--strict-mcp-config'));
  assert.equal(args[args.indexOf('--allowedTools') + 1], 'mcp__circuit');
  assert.ok(!env.includes('ANTHROPIC_API_KEY'));
});

test('a finding it chose to keep is still told, and a circuit that is not sound is never taken', async () => {
  const kept = await planWithClaudeCode(ASKED, { library }, claude([uses('c', 'give_plan', planOf(piLed(false))), result('c')]));
  assert.ok(kept.findings.some((f) => /no resistor/.test(f.message)));
  const wrong = piLed(true);
  wrong.nets[0].pins[0] = 'U1.GP99';
  await assert.rejects(planWithClaudeCode(ASKED, { library }, claude([uses('c', 'give_plan', planOf(wrong)), result('c')])), why('failed'));
});

test('why it failed is said in a way the user can act on', async () => {
  const cases: [unknown[], string][] = [
    [[ended({ is_error: true, result: 'Not logged in · Please run /login' })], 'signed-out'],
    [[{ type: 'system', subtype: 'api_retry', error: 'authentication_failed' }], 'signed-out'],
    [[ended({ is_error: true, result: "You've hit your session limit · resets 3pm" })], 'plan-limit'],
    [[{ type: 'assistant', error: 'rate_limit', message: { id: '1', content: [] } }, ended({ is_error: true, result: 'Try later' })], 'busy'],
    [[ended({ is_error: true, result: 'oops' })], 'failed'],
    [[ended({ result: 'Which LED?' })], 'stuck'],
    [[ended({ stop_reason: 'refusal' })], 'refused'],
    [Array.from({ length: 17 }, (_, i) => uses(String(i), 'find_part', {})), 'stuck'],
    [[], 'failed'],
  ];
  for (const [lines, expected] of cases) await assert.rejects(planWithClaudeCode(ASKED, { library }, claude(lines)), why(expected));
  await assert.rejects(planWithClaudeCode(ASKED, { library }, { program: join(dir, 'not-there') }), why('signed-out'));
});

test('stopping it stops the program', async () => {
  const stop = new AbortController();
  setTimeout(() => stop.abort(), 300);
  await assert.rejects(planWithClaudeCode(ASKED, { library, signal: stop.signal }, claude([], { hang: true })));
});

test('it reads a schematic too', async () => {
  const cc = claude([ended({ structured_output: { turn: 0 } })]);
  assert.deepEqual(await lookWithClaudeCode({ image: JPEG, look: 0 }, {}, cc), { reading: { turn: 0 } });
  assert.ok(JSON.parse(cc.started().args[cc.started().args.indexOf('--json-schema') + 1]));
  assert.deepEqual(await lookWithClaudeCode({ image: JPEG, look: 1 }, {}, claude([ended()])), { error: 'unreadable' });
  assert.deepEqual(await lookWithClaudeCode({ image: JPEG, look: 1 }, {}, claude([ended({ is_error: true, result: 'Not logged in' })])), { error: 'off' });
  assert.deepEqual(await lookWithClaudeCode({ image: JPEG, look: 1 }, {}, claude([ended({ is_error: true, result: 'Usage limit reached' })])), { error: 'busy' });
});

test('its tools take a sound plan and send back one with a finding', async () => {
  const child = spawn(process.execPath, [fileURLToPath(new URL('../plan-tools.ts', import.meta.url))], { stdio: ['pipe', 'pipe', 'inherit'] });
  const call = (id: number, circuit: unknown) => ({ jsonrpc: '2.0', id, method: 'tools/call', params: { name: 'give_plan', arguments: planOf(circuit) } });
  child.stdin.end([{ jsonrpc: '2.0', id: 1, method: 'tools/list' }, call(2, piLed(false)), call(3, piLed(true))].map((m) => JSON.stringify(m)).join('\n'));
  let out = '';
  for await (const data of child.stdout) out += data;
  const [list, first, second] = out.trim().split('\n').map((l) => JSON.parse(l).result);
  assert.deepEqual(list.tools.map((t: { name: string }) => t.name), ['find_part', 'check_circuit', 'give_plan']);
  assert.equal(first.isError, true);
  assert.match(first.content[0].text, /LED_NO_RESISTOR/);
  assert.equal(second.isError, undefined);
});

test('only a browser on the same computer may use it', () => {
  for (const address of ['127.0.0.1', '::1', '::ffff:127.0.0.1']) assert.ok(onThisComputer(address, 'localhost:5173'));
  assert.ok(onThisComputer('::1', '[::1]:5173'));
  assert.ok(!onThisComputer('192.168.1.20', 'localhost:5173'));
  assert.ok(!onThisComputer('127.0.0.1', 'evil.test'));
  assert.ok(!onThisComputer('127.0.0.1', undefined));
  assert.ok(!onThisComputer(undefined, 'localhost'));
});

test('a site without it is as it was, and the published one never has it', async () => {
  const status = async (options: object) => (await handleRead(new Request('http://localhost/api/read'), {}, { take: async () => true, ...options })).json();
  assert.deepEqual(await status({}), { ready: false });
  assert.deepEqual(await status({ claudeCode: 'signed-out' }), { ready: false, claudeCode: 'signed-out' });
  assert.deepEqual(await status({ claudeCode: 'ready', instead: lookWithClaudeCode }), { ready: true, claudeCode: 'ready' });
  assert.doesNotMatch(readFileSync(new URL('../worker.ts', import.meta.url), 'utf8'), /claude-?code|instead/i);
  const request = new Request('http://localhost/api/plan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(ASKED) });
  const answer = await handlePlan(request, {}, { library: async () => library, take: async () => true, instead: async () => Promise.reject(new PlanFailed('signed-out')) });
  assert.match(await answer.text(), /"error":"signed-out"/);
});

test('a short question is answered in its shape, with the photo and no tools', async () => {
  const question = { system: 'Name the parts.', text: 'Which parts?', images: [JPEG], shape: { type: 'object' }, size: 'medium' as const, effort: 'low' as const };
  const cc = claude([ended({ structured_output: { parts: [] } })]);
  assert.deepEqual(await askWithClaudeCode(cc)(question), { parts: [] });
  const { args, input } = cc.started();
  assert.equal(args[args.indexOf('--tools') + 1], '');
  assert.ok(!args.includes('Which parts?'));
  assert.match(input, /Which parts\?/);
  assert.match(input, /\/9j\//);
  await assert.rejects(askWithClaudeCode(claude([ended({ is_error: true, result: 'Not logged in' })]))(question), why('signed-out'));
});
