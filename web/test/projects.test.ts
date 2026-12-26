import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createCatalog } from '../../core/src/catalog.ts';
import { notChecked } from '../../core/src/findings.ts';
import { placeCircuit } from '../../core/src/place.ts';
import { allChecks, simulate } from '../../core/src/simulate.ts';
import { supplyIssues, validateCircuit } from '../../core/src/validate.ts';
import { loadCatalogEntries, loadFixture } from '../../core/test/helpers.ts';
import { kindOf, matches, matchOf, onBoard, PARTS } from '../src/projects/projects.ts';
import type { Project } from '../src/projects/projects.ts';
import { twoWires } from '../../core/src/boards.ts';
import { KITS } from '../src/projects/kits.ts';
import { linesOf } from '../src/list/items.ts';
import { hashOf, routeOf } from '../src/route.ts';

const dir = new URL('../../projects/', import.meta.url);
const projects: Project[] = readdirSync(dir).map((f) => ({ id: f.replace('.json', ''), ...JSON.parse(readFileSync(new URL(f, dir), 'utf8')) }));
const byId = (id: string) => projects.find((p) => p.id === id)!;
const catalog = createCatalog(loadCatalogEntries(), { minReviews: 2 });

test('every ready project passes every check and fits a breadboard, on each of its boards', () => {
  assert.ok(projects.length >= 35);
  for (const p of projects) {
    if (p.boards) assert.ok(p.circuit.parts.some((x) => x.part === p.boards![0]), p.id);
    for (const board of p.boards ?? ['']) {
      const c = onBoard(p, board);
      const at = `${p.id} ${board}`;
      assert.deepEqual([...validateCircuit(c, catalog), ...supplyIssues(c, catalog)], [], at);
      // A motor held still draws more than its small driver is made for. The robot says so in its notes.
      const known = p.id === 'camera-robot' ? ['MOTOR_STALL'] : [];
      assert.deepEqual(allChecks(c, catalog).map((r) => r.code), known, at);
      assert.deepEqual(notChecked(c, catalog, []), [], at);
      assert.doesNotThrow(() => placeCircuit(c, catalog), at);
    }
  }
});

test('every ready project does what it says when it is tried', () => {
  const lit = (id: string, ref: string, choices = {}) => simulate(byId(id).circuit, catalog, choices)!.parts.find((p) => p.ref === ref)!.lit;
  assert.equal(lit('goodnight-light', 'D1'), 'off');
  assert.equal(lit('goodnight-light', 'D1', { S1: 'closed' }), 'lit');
  assert.equal(lit('night-light', 'D1'), 'off');
  assert.equal(lit('night-light', 'D1', { R2: 'dark' }), 'lit');
  assert.equal(lit('jetson-blink', 'D1', { 'U1.GPIO09': 'high' }), 'lit');
  assert.equal(lit('jetson-blink', 'D1', { 'U1.GPIO09': 'low' }), 'off');
  assert.equal(lit('auto-off-switch', 'D2', { 'U1.D7': 'high' }), 'lit');
  assert.equal(lit('auto-off-switch', 'D2', { 'U1.D7': 'low' }), 'off');
  for (const [pin, led] of [['GPIO09', 'D1'], ['GPIO12', 'D2'], ['GPIO11', 'D3']]) assert.equal(lit('jetson-heat-light', led, { [`U1.${pin}`]: 'high' }), 'lit');
  // There is no model of a buzzer, so a resistor that takes about as much stands in for the alarm's: it gets
  // nearly all of the 6 V in the light, and next to nothing in the dark.
  const { circuit: alarm } = byId('cookie-jar-alarm');
  const loaded = {
    ...alarm,
    parts: alarm.parts.map((p) => (p.ref === 'BZ1' ? { ref: 'BZ1', kind: 'resistor' as const, value: '180' } : p)),
    nets: alarm.nets.map((n) => ({ ...n, pins: n.pins.map((x) => (x === 'BZ1.+' ? 'BZ1.1' : x === 'BZ1.-' ? 'BZ1.2' : x)) })),
  };
  const sounds = (r1: string) => 6 - simulate(loaded, catalog, { R1: r1 })!.wires.find((w) => w.net === 'BUZZ')!.volts!;
  assert.ok(sounds('bright') > 5 && sounds('dark') < 0.5);
});

test('a program uses the pins its circuit is wired to', () => {
  for (const p of projects.filter((x) => x.program)) {
    const code = p.program!.code.join('\n');
    const board = catalog.entry(p.circuit.parts.find((x) => x.ref === 'U1')!.part!)!;
    for (const pin of p.circuit.nets.flatMap((n) => n.pins).filter((x) => x.startsWith('U1.'))) {
      const name = pin.slice(3);
      const entry = board.pins.find((x) => x.name === name)!;
      if (entry.type === 'supply' || entry.type === 'ground') continue;
      // The Wire library uses the board's own two.
      const own = twoWires(board);
      if (own && [...own.data, ...own.clock].includes(name) && code.includes('<Wire.h>')) continue;
      const said = p.id.startsWith('jetson') ? String(entry.number) : p.boards || !name.startsWith('D') ? name.replace(/^(GPIO|GP|D)(?=\d)/, '') : name;
      assert.match(code, new RegExp(`(?<![\\w.])${said.replace(/^P(?=\d+$)/, 'pin')}(?!\\w|\\.\\d)`), `${p.id} ${name}`);
    }
  }
});

test('the parts asked about are those the projects need, and all have a name', () => {
  const examples = [loadFixture('first-light')];
  const needed = new Set([...projects.flatMap((p) => (p.boards ?? ['']).flatMap((b) => onBoard(p, b).parts)), ...examples.flatMap((c) => c.parts)].map(kindOf));
  assert.deepEqual([...needed].sort(), Object.keys(PARTS).sort());
});

test('what can be made with the parts at hand comes first, on the board at hand', () => {
  const have = new Set(['RPI-5', 'led', 'resistor', 'B3F-1000']);
  const [first] = matches(projects, have);
  assert.deepEqual(first.missing, []);
  assert.equal(matchOf(byId('pi-reaction-game'), have).board, 'RPI-5');
  assert.deepEqual(matchOf(byId('jetson-blink'), have).missing, ['JETSON-ORIN-NANO', '2N7000']);
});

test('a shopping list has each part once, the board first, and what every build needs last', () => {
  const list = (id: string) => linesOf(byId(id).circuit, catalog).map((l) => `${l.count} ${l.name}`);
  const pi = list('pi-traffic-light');
  assert.equal(pi[0], '1 Raspberry Pi 3B');
  assert.ok(pi.includes('3 220 Ω resistor'), pi.join());
  assert.deepEqual(pi.slice(-2), ['1 Breadboard', '1 Jumper wires']);
  // A board brings its own power; a circuit without one needs a battery.
  assert.ok(!pi.some((x) => /battery/.test(x)));
  assert.ok(list('night-light').includes('1 9 V battery or power supply'));
});

test('a kit has parts that are asked about, and what is ready with it uses the resistors it has', () => {
  for (const kit of KITS) {
    for (const id of kit.parts) assert.ok(id in PARTS, `${kit.id} ${id}`);
    // A kit without a board, or with nothing but one, needs the rest of what is asked about.
    const more = kit.boardOnly ? ['resistor', 'led', 'B3F-1000', '2N7000', 'HC-SR501', 'CAMERA'].filter((id) => id in PARTS) : kit.parts.some((id) => /^(RPI-\d|ARDUINO)/.test(id)) ? [] : ['RPI-4B'];
    const ready = matches(projects, new Set([...kit.parts, ...more])).filter((m) => !m.missing.length);
    if (kit.boardOnly) assert.ok(!matches(projects, new Set(kit.parts)).some((m) => !m.missing.length), kit.id);
    assert.ok(ready.length >= 3, kit.id);
    if (!kit.resistors) continue;
    for (const { project } of ready) {
      const needs = project.circuit.parts.filter((p) => p.kind === 'resistor').map((p) => p.value!);
      for (const value of needs) assert.ok(needs.filter((v) => v === value).length <= (kit.resistors[value] ?? 0), `${kit.id} ${project.id} ${value}`);
    }
  }
});

test('the projects have an address', () => {
  assert.equal(routeOf('#/projects').screen, 'projects');
  assert.equal(hashOf({ screen: 'projects' }), '#/projects');
  assert.equal(routeOf('#/list').screen, 'list');
});
