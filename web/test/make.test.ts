import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PlanLine } from '../../server/protocol.ts';
import { forgetKey, keepKey, looksLikeKey, ownKey } from '../src/key.ts';
import { linesOf } from '../src/make/planner.ts';
import { hashOf, routeOf } from '../src/route.ts';

test('the Describe screen has an address', () => {
  assert.equal(routeOf('#/make').screen, 'make');
  assert.equal(hashOf({ screen: 'make' }), '#/make');
});

test('an answer is read line by line, however it is cut up, and its last line needs no end', async () => {
  const text = '{"step":"thinking"}\n{"step":"checking"}\n\n{"error":"stuck"}';
  for (const size of [1, 7, 1000]) {
    const bytes = new TextEncoder().encode(text);
    const body = new ReadableStream<Uint8Array>({
      start(out) {
        for (let i = 0; i < bytes.length; i += size) out.enqueue(bytes.slice(i, i + size));
        out.close();
      },
    });
    const lines: PlanLine[] = [];
    for await (const line of linesOf(body)) lines.push(line);
    assert.deepEqual(lines, [{ step: 'thinking' }, { step: 'checking' }, { error: 'stuck' }]);
  }
});

test('only an Anthropic API key is taken for one', () => {
  assert.ok(looksLikeKey(`sk-ant-api03-${'x'.repeat(30)}`));
  for (const no of ['', 'sk-ant-', `sk-proj-${'x'.repeat(30)}`, `sk-ant-admin01-${'x'.repeat(30)}`, `sk-ant-api03-${'x'.repeat(30)} y`]) assert.equal(looksLikeKey(no), false, no);
});

test('a key is kept for the tab, or on the device when asked, and is gone everywhere once removed', () => {
  const store = () => {
    const map = new Map<string, string>();
    return { map, getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k) };
  };
  const [tab, device] = [store(), store()];
  Object.assign(globalThis, { sessionStorage: tab });
  Object.defineProperty(globalThis, 'localStorage', { value: device, configurable: true });
  keepKey('one', false);
  assert.deepEqual([ownKey(), tab.map.size, device.map.size], ['one', 1, 0]);
  keepKey('two', true);
  assert.deepEqual([ownKey(), tab.map.size, device.map.size], ['two', 0, 1]);
  forgetKey();
  assert.deepEqual([ownKey(), tab.map.size, device.map.size], ['', 0, 0]);
});
