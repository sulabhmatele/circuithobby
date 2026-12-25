import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PlanLine } from '../../server/protocol.ts';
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
