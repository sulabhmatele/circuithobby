import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

// The comments in wrangler.jsonc are whole lines.
const config = JSON.parse(readFileSync(new URL('../../wrangler.jsonc', import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, ''));

test('the site asks Cloudflare for nothing outside its free plan', () => {
  // R2 needs a paid subscription, and a CPU limit of one's own needs Workers Paid.
  assert.equal(config.r2_buckets, undefined);
  assert.equal(config.limits, undefined);
  // The free plan has Durable Objects with SQLite storage only.
  for (const [name, made] of Object.entries<{ storage: string }>(config.exports)) assert.equal(made.storage, 'sqlite', name);
});

test('every Durable Object that is bound is made by the worker', () => {
  const worker = readFileSync(new URL('../worker.ts', import.meta.url), 'utf8');
  for (const { class_name: name } of config.durable_objects.bindings) {
    assert.ok(config.exports[name], name);
    assert.match(worker, new RegExp(`export class ${name} extends DurableObject`));
  }
});

test("a pull request's trial copy has the same Durable Objects and not the site's database", () => {
  // Without this block, Cloudflare's build of a pull request fails.
  assert.deepEqual(config.previews.durable_objects, config.durable_objects);
  assert.equal(config.previews.d1_databases, undefined);
});
