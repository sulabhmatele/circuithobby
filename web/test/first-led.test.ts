// The LED project on the start page is drawn and worded by hand. It must give the same holes as the
// build guide does for the same circuit, and the current it speaks of must be right.

import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { createCatalog } from '../../core/src/catalog.ts';
import { placeCircuit } from '../../core/src/place.ts';
import { buildSteps } from '../../core/src/steps.ts';
import { loadCatalogEntries, loadFixture } from '../../core/test/helpers.ts';
import { LED_STEPS } from '../src/start/first-led.ts';

test('the LED project names the holes the build guide names', () => {
  const catalog = createCatalog(loadCatalogEntries(), { minReviews: 2 });
  const circuit = loadFixture('first-light');
  const placed = buildSteps(circuit, catalog, placeCircuit(circuit, catalog)).filter((s) => s.item);
  const said = LED_STEPS.slice(1, 5).map((s) => s.at?.split(' and ').map((x) => x.replace(/^the /, '')));
  assert.deepEqual(said, placed.map((s) => s.at.map((x) => x.replace(/^top (\w+ rail).*$/, '$1'))));
  assert.match(LED_STEPS[2].why, /long leg goes in e5/);
  assert.match(placed[1].notes.join(), /Long leg \(anode\) in e5/);
  // 5 V, less the 2.1 V of a green LED, over 330 ohms.
  assert.ok(LED_STEPS[1].why.includes(`about ${Math.round(((5 - 2.1) / 330) * 1000)} mA`));
});
