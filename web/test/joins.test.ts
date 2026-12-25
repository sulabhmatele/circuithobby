// What the circuit diagram beside the board lights up for each step.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCatalog } from '../../core/src/catalog.ts';
import { placeCircuit } from '../../core/src/place.ts';
import { buildSteps } from '../../core/src/steps.ts';
import { loadCatalogEntries, loadFixture } from '../../core/test/helpers.ts';
import { joinsOf } from '../src/build/joins.ts';

const catalog = createCatalog(loadCatalogEntries(), { minReviews: 2 });

test('every part and wire that goes in lights up what it is joined to', () => {
  for (const name of ['first-light', 'ne555-blinker', 'two-led-flasher', 'arduino-blink']) {
    const circuit = loadFixture(name);
    const placement = placeCircuit(circuit, catalog);
    for (const step of buildSteps(circuit, catalog, placement).filter((s) => s.item)) {
      const { ref, nets, says } = joinsOf(circuit, placement, step);
      const at = `${name}: ${step.title}`;
      if (step.item!.type === 'jumper') {
        const jumper = placement.jumpers.find((j) => j.id === step.item!.id)!;
        assert.deepEqual([...nets], [jumper.net], at);
      } else {
        assert.equal(ref, step.item!.id, at);
        for (const n of circuit.nets) assert.equal(nets.has(n.name), n.pins.some((p) => p.startsWith(`${ref}.`)), `${at} ${n.name}`);
      }
      assert.ok(says, at);
    }
  }
});

test('it says a supply by its voltage and a chip by its pin', () => {
  const circuit = loadFixture('first-light');
  const placement = placeCircuit(circuit, catalog);
  const said = buildSteps(circuit, catalog, placement).flatMap((s) => (s.item ? (joinsOf(circuit, placement, s).says ?? []) : []));
  assert.ok(said.some((x) => /^This wire carries ground to /.test(x)), said.join('\n'));
  assert.ok(said.some((x) => /^This wire carries \+5 V to /.test(x)), said.join('\n'));
});
