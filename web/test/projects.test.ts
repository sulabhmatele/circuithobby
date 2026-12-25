import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createCatalog } from '../../core/src/catalog.ts';
import { notChecked } from '../../core/src/findings.ts';
import { placeCircuit } from '../../core/src/place.ts';
import { allChecks, simulate } from '../../core/src/simulate.ts';
import { supplyIssues, validateCircuit } from '../../core/src/validate.ts';
import { loadCatalogEntries, loadFixture } from '../../core/test/helpers.ts';
import { kindOf, matches, matchOf, onBoard, PARTS, shoppingOf } from '../src/projects/projects.ts';
import type { Project } from '../src/projects/projects.ts';
import { hashOf, routeOf } from '../src/route.ts';

const dir = new URL('../../projects/', import.meta.url);
const projects: Project[] = readdirSync(dir).map((f) => ({ id: f.replace('.json', ''), ...JSON.parse(readFileSync(new URL(f, dir), 'utf8')) }));
const byId = (id: string) => projects.find((p) => p.id === id)!;
const catalog = createCatalog(loadCatalogEntries(), { minReviews: 2 });

test('every ready project passes every check and fits a breadboard, on each of its boards', () => {
  assert.ok(projects.length >= 14);
  for (const p of projects) {
    if (p.boards) assert.ok(p.circuit.parts.some((x) => x.part === p.boards![0]), p.id);
    for (const board of p.boards ?? ['']) {
      const c = onBoard(p, board);
      const at = `${p.id} ${board}`;
      assert.deepEqual([...validateCircuit(c, catalog), ...supplyIssues(c, catalog)], [], at);
      assert.deepEqual(allChecks(c, catalog), [], at);
      assert.deepEqual(notChecked(c, catalog, []), [], at);
      assert.doesNotThrow(() => placeCircuit(c, catalog), at);
    }
  }
});

test('every ready project does what it says when it is tried', () => {
  const lit = (id: string, ref: string, choices = {}) => simulate(byId(id).circuit, catalog, choices)!.parts.find((p) => p.ref === ref)!.lit;
  assert.equal(lit('button-light', 'D1'), 'off');
  assert.equal(lit('button-light', 'D1', { S1: 'closed' }), 'lit');
  assert.equal(lit('night-light', 'D1'), 'off');
  assert.equal(lit('night-light', 'D1', { R2: 'dark' }), 'lit');
  assert.equal(lit('jetson-blink', 'D1', { 'U1.GPIO09': 'high' }), 'lit');
  assert.equal(lit('jetson-blink', 'D1', { 'U1.GPIO09': 'low' }), 'off');
  assert.equal(lit('arduino-relay', 'D2', { 'U1.D7': 'high' }), 'lit');
  assert.equal(lit('arduino-relay', 'D2', { 'U1.D7': 'low' }), 'off');
  // The Jetson reads its button: 3.3 V, and 0 V when it is pressed.
  const read = (s1: string) => simulate(byId('jetson-button-light').circuit, catalog, { S1: s1 })!.wires.find((w) => w.net === 'BUTTON')!.volts!;
  assert.ok(read('open') > 3.2 && read('closed') < 0.1);
});

test('a program uses the pins its circuit is wired to', () => {
  for (const p of projects.filter((x) => x.program)) {
    const code = p.program!.code.join('\n');
    const board = catalog.entry(p.circuit.parts.find((x) => x.ref === 'U1')!.part!)!;
    for (const pin of p.circuit.nets.flatMap((n) => n.pins).filter((x) => x.startsWith('U1.'))) {
      const name = pin.slice(3);
      const entry = board.pins.find((x) => x.name === name)!;
      if (entry.type === 'supply' || entry.type === 'ground') continue;
      const said = p.id.startsWith('jetson') ? String(entry.number) : name.replace(/^(GP|D)(?=\d)/, '');
      assert.match(code, new RegExp(`(?<![\\w.])${said}(?![\\w.])`), `${p.id} ${name}`);
    }
  }
});

test('the parts asked about are those the projects need, and all have a name', () => {
  const examples = ['first-light', 'ne555-blinker', 'two-led-flasher', 'arduino-blink'].map(loadFixture);
  const needed = new Set([...projects.flatMap((p) => (p.boards ?? ['']).flatMap((b) => onBoard(p, b).parts)), ...examples.flatMap((c) => c.parts)].map(kindOf));
  assert.deepEqual([...needed].sort(), Object.keys(PARTS).sort());
});

test('what can be made with the parts at hand comes first, on the board at hand', () => {
  const have = new Set(['RPI-5', 'led', 'resistor', 'B3F-1000']);
  const [first] = matches(projects, have);
  assert.deepEqual(first.missing, []);
  assert.equal(matchOf(byId('pi-button-light'), have).board, 'RPI-5');
  assert.deepEqual(matchOf(byId('jetson-blink'), have).missing, ['JETSON-ORIN-NANO', '2N7000']);
  assert.deepEqual(shoppingOf(byId('pi-traffic-light').circuit).slice(0, 2), ['Raspberry Pi 3B', '3 × resistor 330 Ω']);
});

test('the projects have an address', () => {
  assert.equal(routeOf('#/projects').screen, 'projects');
  assert.equal(hashOf({ screen: 'projects' }), '#/projects');
});
