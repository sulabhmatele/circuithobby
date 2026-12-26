// The example on the start page tells of a real build: its parts and holes are those of the project.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createCatalog } from '../../core/src/catalog.ts';
import { prepareWith } from '../src/build/prepare.ts';
import { linesOf } from '../src/list/items.ts';
import { DEMO_PROJECT, pictureOf, SCENES, typedBy } from '../src/start/demo.ts';

const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const parts = new URL('../../catalog/parts/', import.meta.url);
const catalog = createCatalog(readdirSync(parts).map((f) => read(`../../catalog/parts/${f}`)), { minReviews: 2 });
const { circuit, steps } = prepareWith(catalog, read(`../../fixtures/circuits/${DEMO_PROJECT}.json`));

test('each step of the example names the holes of that step, and has its picture', () => {
  // The holes of the steps up to each one, so that a scene may show two wires at once.
  let from = 1;
  for (const scene of SCENES) {
    if (scene.kind !== 'build') continue;
    assert.ok(existsSync(new URL(`../public${pictureOf(scene.step)}`, import.meta.url)), pictureOf(scene.step));
    const step = steps[scene.step];
    if (step.finish) continue;
    const holes = steps.slice(from, scene.step + 1).flatMap((s) => s.at.filter((a) => /^[a-j]\d+$/.test(a)));
    assert.deepEqual((scene.text.match(/\b[a-j]\d+\b/g) ?? []).sort(), holes.sort(), scene.title);
    from = scene.step + 1;
  }
});

test('the shopping list of the example is the one of the project', () => {
  const list = SCENES.find((s) => s.kind === 'list');
  assert.ok(list?.kind === 'list');
  assert.deepEqual(list.items.map((i) => i.name).sort(), linesOf(circuit, catalog).map((l) => l.name).sort());
});

test('the LED turned round, as the example explains it, is the way its legs go', () => {
  const led = steps.find((s) => s.title.startsWith('Place D1'))!;
  const help = SCENES.find((s) => s.kind === 'help');
  assert.ok(help?.kind === 'help' && help.answer.includes(`long leg is in ${led.at[0]}`) && led.notes.some((n) => n.includes(`(anode) in ${led.at[0]}`)));
});

test('text is typed a letter at a time', () => {
  assert.equal(typedBy('LED', -10), '');
  assert.equal(typedBy('LED', 130), 'LE');
  assert.equal(typedBy('LED', 9000), 'LED');
});
