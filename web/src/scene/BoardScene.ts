// The 3D breadboard. Built from a placement, one group per placed item, so a step can
// show what is already in, what goes in now (with rings on its holes) and
// hide what comes later. Renders only when something changes: idle means no GPU work.
//
// Units: one hole pitch (2.54 mm) = 1. x runs along the columns, z down the rows
// (row a at z = 0, row j at z = 11), y up from the board surface.

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { ALL_ROWS, DEFAULT_RAIL_ORDER, FULL_830, pointKey, printedHole, printedRow, railHalf, railY, rowY } from '../../../core/src/board.ts';
import type { BoardProfile, Hole, Lettering, Point, RailOrder } from '../../../core/src/board.ts';
import { boxOf, femaleHeaders, malePins, outlineOf, ringsOn } from '../../../core/src/beside.ts';
import { BATTERY } from '../../../core/src/table.ts';
import type { Box } from '../../../core/src/beside.ts';
import type { LedBehaviour } from '../../../core/src/expect.ts';
import { isDevice } from '../../../core/src/packages.ts';
import type { Placement, PlacedBoard, PlacedDirect, PlacedIc, PlacedPart } from '../../../core/src/place.ts';
import type { BuildStep } from '../../../core/src/steps.ts';
import { afterRef, pinLabelled } from '../../../core/src/catalog.ts';
import { formatHenries, parseValue } from '../../../core/src/values.ts';
import { buildAdapter } from './adapter.ts';
import { drawMark } from '../mark.ts';
import { buildChip } from './chip.ts';
import { compact, relight } from './compact.ts';
import type { Piece } from './compact.ts';
import { buildDevice } from './device.ts';
import { ModelKit } from './kit.ts';
import { supplyLead, usbPlug } from './lead.ts';
import { plainLegs } from './legs.ts';
import { arch, collar, springPath, wire } from './metal.ts';
import { BOARD_BOTTOM, BOARD_LEFT, BOARD_TOP, buildBreadboard } from './breadboard.ts';
import type { Breadboard } from './breadboard.ts';
import { bench, BenchCamera, LENS_AWAY, throughLens } from './bench.ts';
import type { Stage } from './bench.ts';
import { CERAMIC, SLEEVE } from './look.ts';
import { buildPart, capacitanceText, LED_HEX } from './part.ts';
import { keepPage, shadersMade } from './shaders.ts';
import { buildEsp32, ESP32_HEADER } from './esp32.ts';
import { buildHeader40 } from './header40.ts';
import { buildModule, LABELS_ABOVE, moduleLift, moduleTop } from './module.ts';
import { leadColour, TONE } from './module-colours.ts';
import { holderCells, plugBody, SERVO_PLUG, servoPlug } from './robotics.ts';
import { crocodileClip } from './clip.ts';
import { buildMicrobit, MICROBIT_TOP } from './microbit.ts';
import { buildArduino, UNO_TOP } from './uno.ts';
import { along, BESIDE_Y, END_TOP, endBend, LIMP_RADIUS, onItsSide, TABLE, WIRE_BEND, WIRE_END, WIRE_RADIUS, WIRE_TIP, routesOf, wiresOf } from './wires.ts';
import type { PinAt, WireRoutes, WireShape } from './wires.ts';
import { FINISH_MS } from './finish.ts';
import { nearSpan } from './follow.ts';
import type { Span } from './follow.ts';
import { Glide, slideTime } from './motion.ts';

export type ViewMode = 'top' | 'tilted' | 'free';

const ACCENT = 0x5b3fc4;
// A hole's name beside its ring, in screen pixels.
const TAG_HEIGHT = 22;
// The red and the blue of the rails, for plus and minus.
const PLUS = 0xe5383b;
const MINUS = 0x2563eb;
// A black wire.
const BLACK = 0x2b2f3b;
// Which leg is plus and which is minus on polarized parts.
const POLARITY: Partial<Record<PlacedPart['kind'], Record<string, '+' | '-'>>> = {
  led: { A: '+', K: '-' },
  diode: { A: '+', K: '-' },
  zener: { A: '+', K: '-' },
  'capacitor-polarized': { '+': '+', '-': '-' },
  photodiode: { A: '+', K: '-' },
  phototransistor: { C: '+', E: '-' },
  microphone: { '+': '+', '-': '-' },
};

const DROP_HEIGHT = 6;
const MOVE_MS = 360;
// How far out a USB plug starts, in line with its socket, and how long it takes to go in.
const PLUG_AWAY = 5;
const PLUG_MS = 1000;
// A whole board clearing at once takes longer, so it is not over before it is seen.
const CLEAR_MS = 900;
// How long the last look around the finished board takes.
const LOOK_MS = 6500;
// The lamps go down this far for the LEDs of a finished board, in this time.
const DIMMED_LAMPS = 0.8;
const DIM_MS = 900;

// None of them white: the board is.
const SIGNAL_WIRES = [0x14c4a8, 0xff7a1a, 0xf0479f, 0xffc61a, 0x2bb3ff];


// The moulded sleeve round the first bit of a wire, above its metal end.
const COLLAR = { high: 0.95, radius: 0.24 };
// The surface is a hair lower than the table, so that the underside of what lies on it never shows through.
const DESK = TABLE - 0.02;
// The black plastic of a jumper wire's end, female or male.
const END_PLASTIC = 0x181a22;

// What the hover card shows: a name, one short line, and a dot in the part's colour.
export interface Tip {
  title: string;
  sub: string;
  swatch?: string;
}

function resistanceText(value: string | undefined): string {
  const ohms = parseValue(value ?? '');
  if (ohms === undefined) return value ?? '';
  const trim = (n: number) => String(Number(n.toPrecision(3)));
  if (ohms >= 1e6) return `${trim(ohms / 1e6)} MΩ`;
  if (ohms >= 1e3) return `${trim(ohms / 1e3)} kΩ`;
  return `${trim(ohms)} Ω`;
}

const inductanceText = (value: string | undefined): string => {
  const henries = parseValue(value ?? '');
  return henries === undefined ? (value ?? '') : formatHenries(henries);
};

function partTip(part: PlacedPart): Tip {
  const cap = capacitanceText(part.value).replace(/(\d)([µnp]F)/, '$1 $2');
  switch (part.kind) {
    case 'resistor':
      return { title: part.ref, sub: `${resistanceText(part.value)} resistor`, swatch: '#e7d3a8' };
    case 'led': {
      const colour = part.value ? part.value[0].toUpperCase() + part.value.slice(1) : '';
      return { title: part.ref, sub: `${colour} LED`.trim(), swatch: `#${(LED_HEX[part.value ?? 'red'] ?? LED_HEX.red).toString(16).padStart(6, '0')}` };
    }
    case 'capacitor-polarized':
      return { title: part.ref, sub: `${cap} electrolytic`, swatch: SLEEVE };
    case 'capacitor':
      return { title: part.ref, sub: `${cap} ceramic`, swatch: `#${CERAMIC.toString(16)}` };
    case 'inductor':
      return { title: part.ref, sub: `${inductanceText(part.value)} inductor`.trim(), swatch: '#4fa89c' };
    case 'photoresistor':
      return { title: part.ref, sub: part.value ? `${resistanceText(part.value)} photoresistor` : 'Photoresistor', swatch: '#c2452f' };
    case 'thermistor':
      return { title: part.ref, sub: part.value ? `${resistanceText(part.value)} thermistor` : 'Thermistor', swatch: '#8b9094' };
    case 'diode':
      return { title: part.ref, sub: 'Diode', swatch: '#2b2d30' };
    case 'zener':
      return { title: part.ref, sub: `${part.value ?? ''} zener diode`.trim(), swatch: '#c9622c' };
    case 'diac':
      return { title: part.ref, sub: `${part.value ?? ''} diac`.trim(), swatch: '#3d6fb8' };
    case 'photodiode':
      return { title: part.ref, sub: 'Photodiode', swatch: '#dfe8ec' };
    case 'phototransistor':
      return { title: part.ref, sub: 'Phototransistor', swatch: '#dfe8ec' };
    case 'microphone':
      return { title: part.ref, sub: 'Electret microphone', swatch: '#a3a9af' };
    case 'lamp':
      return { title: part.ref, sub: part.value ? `${part.value} lamp` : 'Lamp', swatch: '#f4efd8' };
    default:
      return { title: part.ref, sub: part.kind };
  }
}

// The supply's leads and the USB cables, which go in together when the power goes on.
const POWER = 'power';
const keyOf = (s: BuildStep | undefined) => (s?.item ? `${s.item.type}:${s.item.id}` : s?.power ? POWER : undefined);
interface Item {
  group: THREE.Group;
  materials: THREE.MeshStandardMaterial[];
  moves: Move[];
  // How long it takes, if not MOVE_MS.
  ms?: number;
}

// How a thing goes in: from `away` of where it rests, and back out the same way.
interface Move {
  thing: THREE.Object3D;
  rest: THREE.Vector3;
  away: THREE.Vector3;
}

// Straight down onto its holes.
const dropping = (thing: THREE.Object3D): Move => ({ thing, rest: thing.position.clone(), away: new THREE.Vector3(0, DROP_HEIGHT, 0) });

// 1 is all the way out, 0 at rest.
const moveTo = (items: readonly Item[], out: number): void => {
  for (const { thing, rest, away } of items.flatMap((i) => i.moves)) thing.position.copy(rest).addScaledVector(away, out);
};

// What is solid throws a shadow; what is printed on it, and clear plastic, does not.
function shadowed(thing: THREE.Object3D): void {
  thing.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const material = (Array.isArray(o.material) ? o.material[0] : o.material) as THREE.Material;
    o.receiveShadow = true;
    o.castShadow = !(o.geometry instanceof THREE.PlaneGeometry) && !(material instanceof THREE.MeshBasicMaterial);
  });
}

// Some parts, like an LED's lens, always are.
function seeThrough(m: THREE.Material, on: boolean): void {
  const transparent = on || m.userData.alwaysTransparent === true;
  if (m.transparent !== transparent) m.needsUpdate = true;
  m.transparent = transparent;
}

const supplyColour = (volts: number): number => (volts > 0 ? PLUS : volts === 0 ? BLACK : MINUS);

// Everything else, while one part is looked at on its own: faint enough that it stands out, clear enough
// to see where the rest sits.
const DIMMED = 0.3;

// A round spot that fades out, for the light around an LED.
function softDisc(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const fade = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  fade.addColorStop(0, 'rgba(255,255,255,0.9)');
  fade.addColorStop(0.35, 'rgba(255,255,255,0.35)');
  fade.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

const UP = new THREE.Vector3(0, 1, 0);
// Which way the tilted camera looks at the middle of the board.
const TILTED = new THREE.Vector3(-13, 46, 46);
// The least room between a hole that is used and the edge of the picture.
const EDGE = 1.2;
// The outer lines of the rails, with some air, and what is seen of the board's depth when it is not
// cut that close.
const BOARD_Z = { min: -4.1, max: 15.1 };
const DEPTH_Z = { min: -4.5, max: 15.5 };
// The corner of the picture that the Share button is in, with room for half a name beside and under
// it, in pixels.
const CORNER = { width: 140, height: 72 };
// Free columns the start screen's demo shows past each end of the circuit.
const DEMO_SPARE = 3;

export class BoardScene {
  private host: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new BenchCamera(-1, 1, 1, -1, 8, LENS_AWAY * 5);
  private controls: OrbitControls;
  private items = new Map<string, Item>();
  private rings = new THREE.Group();
  private kit: ModelKit;
  private bench: Stage;
  // The stage is pale or deep blue with the rest of the site.
  private themed = new MutationObserver(() => this.mood());
  // The lamps on their way down for the LEDs of a finished board, or up again.
  private lamps = new Glide([1], [1]);
  private resize: ResizeObserver;
  private bounds = { minX: 0, maxX: 10, minZ: -4.5, maxZ: 15.5 };
  // Where its wires run, and where the ends of those are.
  private routes!: WireRoutes;
  private view: ViewMode = 'tilted';
  private frame = 0;
  // Whether the shaders of the board that is shown are made; until then the page goes on without it.
  private ready = false;
  private raycaster = new THREE.Raycaster();
  private hoverFrame = 0;
  // The part going in this step is lowered onto the board instead of appearing in place.
  private anim: { direction: 'down' | 'up'; items: Item[]; start: number; length: number } | undefined;
  private partsByRef = new Map<string, PlacedPart>();
  // Where each item's feet are.
  private feet = new Map<string, Point[]>();
  // Those feet again, and how high what stands on them reaches.
  private used: THREE.Vector3[] = [];
  // The names of this step's holes, each beside its ring and always the same size on screen.
  // `from` is the middle of what goes in: a tag stands on the far side of its hole from it.
  // The name of a supply lead has no `from`: it is on the lead itself.
  private tags: { sprite: THREE.Sprite; at: THREE.Vector3; from?: THREE.Vector3; width: number }[] = [];
  private tagMaterials = new Map<string, THREE.SpriteMaterial>();
  private marks:
    | {
        ringGeo: THREE.BufferGeometry;
        ringMat: THREE.Material;
        litMetal: THREE.Material;
        litPlastic: THREE.Material;
      }
    | undefined;
  // The plastic and metal of each pin or socket of a board beside the breadboard, by `U1.GPIO2`:
  // while a step wires one, it turns purple, as on the parts page, instead of getting a ring.
  private boardPins = new Map<string, THREE.Mesh[]>();
  private litPins: { mesh: THREE.Mesh; rest: THREE.Material }[] = [];
  // Where each piece of a model is, now that those of one material are one shape (compact.ts).
  private pieces = new Map<THREE.Object3D, Piece>();
  private lastIndex = -1;
  // Counts the boards it was given.
  private given = 0;
  private rails: RailOrder = DEFAULT_RAIL_ORDER;
  // Which letters the student's board prints by its rows: nothing until they have said.
  private lettering: Lettering | undefined;
  private down: { x: number; y: number } | undefined;

  // Called with what is under the pointer (null when nothing).
  onHover: (hit: { tip: Tip; x: number; y: number } | null) => void = () => {};
  // Called on a tap on the board, which takes the place of what the list picked.
  onPicked: () => void = () => {};
  private ledTimers: number[] = [];
  private glows: { sprite: THREE.Sprite; lamp: THREE.PointLight; key: string }[] = [];
  // What this step shows, and the item the student tapped to look at on its own.
  private showing: { current?: string; all: boolean } = { all: false };
  private alone: string | undefined;
  // On the finished board: the step whose part is picked from the list of what to check, and what is
  // shown with it.
  private pointed: BuildStep | undefined;
  private alongside = new Set<string>();
  private steps: BuildStep[] = [];
  private haloMap?: THREE.Texture;
  // The last look around: where the camera stands from what it looks at when that is over, and how
  // far round it is by then.
  private around: { home: THREE.Vector3; angle: (now: number) => number; over: (now: number) => boolean } | undefined;
  // Whether a finger stopped that on its way, which leaves the board turned.
  private askew = false;
  private whole = false;
  // A demo of either kind: nothing to drag, tap or read beside the holes.
  private demo = false;
  private columns = 0;
  private board: BoardProfile = FULL_830;
  private plate: Breadboard | undefined;
  // The boards and modules beside the breadboard by their scene item: the table each takes, and the
  // corners of its box. The picture makes room for one only once it is out (besideOut).
  private beside = new Map<string, { box: Box; corners: THREE.Vector3[]; left: boolean }>();
  private besideOut = new Set<string>();
  // Those same by their reference, for where their pins are.
  private besideBoard = new Map<string, PlacedBoard>();
  // The parts whose plug is on a row of pins of another.
  private onColumns = new Set<string>();
  // The breadboard columns the circuit uses.
  private cols: number[] = [];
  // Where the names of the leads and USB cables go; what the picture has to hold of them; and
  // whether they are on.
  private powerTags: { name: string; colour: number; at: THREE.Vector3 }[] = [];
  private powerUsed: THREE.Vector3[] = [];
  private powerShown = false;
  // The picture on its way to what a step uses: the edges of what is seen, and the middle of it.
  private lens: Glide | undefined;
  private look: Glide | undefined;
  // On a phone: the columns of a long circuit that are shown, and how much of the bottom of the
  // picture the step's card covers, in pixels.
  private near: Span | undefined;
  // The steps go by on their own.
  private passing = false;
  private under = 0;
  // The letters of the rows, at the left edge of the picture.
  private rowNames: HTMLElement | undefined;
  // Microcontroller boards, beside the breadboard or on it: never see-through while building, since
  // the wires go to their pins.
  private boards = new Set<string>();

  // For the start screen's demo: placed parts keep full colour, and the board is seen close:
  // all of its depth, rails included, and a few free columns either side of the circuit.
  // `close` frames only what the circuit uses, as the build guide does, for a small panel.
  setDemoMode(on: boolean, close = false): void {
    this.demo = on;
    this.whole = on && !close;
    // The demo can't be dragged or zoomed, but hovering a part still shows what it is,
    // and a finger landing on it scrolls the page as usual.
    this.controls.enabled = !on;
    this.renderer.domElement.style.touchAction = on ? 'pan-y' : 'none';
    this.setView(this.view);
  }

  // Lights the LEDs the way the finished circuit does; without any, all go dark.
  // `show` lights the rest too for a while, the ones that wait for a button or a program: it is what
  // the board looks like at work.
  private runLeds(leds: Record<string, LedBehaviour>, show = false): void {
    this.ledTimers.forEach(clearTimeout);
    this.ledTimers = [];
    for (const glow of this.glows) {
      glow.sprite.removeFromParent();
      glow.lamp.removeFromParent();
    }
    this.glows = [];
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    for (const [key, item] of this.items) {
      const lens = item.materials.find((m) => m.userData.ledLens);
      if (!lens) continue;
      const halo = this.halo(key, item.group, lens);
      const set = (on: boolean) => {
        lens.emissive.setHex(on ? lens.userData.ledGlow : lens.userData.ledRest);
        lens.emissiveIntensity = on ? 0.95 : 1;
        if (halo) {
          halo.sprite.visible = on;
          halo.lamp.intensity = on ? 42 : 0;
        }
        this.requestRender();
      };
      const does = key.startsWith('part:') ? leds[key.slice(5)] : undefined;
      if (!does || does.kind === 'on' || still) {
        set(!!does || show);
        if (!does && show && !this.demo) this.ledTimers.push(window.setTimeout(() => set(false), LOOK_MS));
        continue;
      }
      // Never more than three flashes a second, however fast the real one is.
      const stretch = Math.max(1, 1 / 3 / (does.lit + does.dark));
      const turn = (on: boolean) => {
        set(on);
        this.ledTimers.push(window.setTimeout(() => turn(!on), (on ? does.lit : does.dark) * stretch * 1000));
      };
      turn(does.first);
    }
  }

  // A soft light around a lit LED.
  private halo(key: string, group: THREE.Group, lens: THREE.MeshStandardMaterial): { sprite: THREE.Sprite; lamp: THREE.PointLight } | undefined {
    const box = new THREE.Box3();
    group.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material === lens) box.expandByObject(o);
    });
    if (box.isEmpty()) return undefined;
    this.haloMap ??= softDisc();
    // White light can't be seen on a pale board, so a white LED's is a little warm.
    const own = new THREE.Color(lens.userData.ledGlow);
    const glow = Math.min(own.r, own.g, own.b) > 0.6 ? new THREE.Color(0xffd45e) : own;
    const material = new THREE.SpriteMaterial({ map: this.haloMap, color: glow, transparent: true, opacity: 0.7, depthWrite: false });
    const sprite = new THREE.Sprite(material);
    sprite.position.copy(box.getCenter(new THREE.Vector3())).add(new THREE.Vector3(0, 0.4, 0));
    sprite.scale.setScalar(9);
    sprite.visible = false;
    this.scene.add(sprite);
    // Its light falls on what is around it.
    const lamp = new THREE.PointLight(glow, 0, 13, 1.6);
    lamp.position.copy(sprite.position).add(new THREE.Vector3(0, 0.8, 0));
    this.scene.add(lamp);
    this.glows.push({ sprite, lamp, key });
    return { sprite, lamp };
  }

  // Once around a little and back, to look the finished board over. Any touch ends it.
  private lookAround(): void {
    if (this.demo || this.view === 'top' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const began = performance.now();
    const part = (now: number) => Math.min(1, (now - began) / LOOK_MS);
    this.around = {
      home: this.camera.position.clone().sub(this.controls.target),
      angle: (now) => 0.5 * Math.sin(2 * Math.PI * part(now)) * Math.sin(Math.PI * part(now)),
      over: (now) => part(now) >= 1,
    };
  }

  // Back from wherever that got to, when the build goes back a step.
  private lookBack(): void {
    if (!this.around) return;
    const now = performance.now();
    const back = new Glide([this.around.angle(now)], [0], now, slideTime(0));
    this.around = { home: this.around.home, angle: (t) => back.at(t)[0], over: (t) => back.over(t) };
  }

  // The board as a picture on white, for a report, with the site's mark and address small in a
  // strip under it, where they cover nothing. Asked for while something still moves, it is taken
  // from where that ends, with nothing cut off.
  picture(): string {
    this.advance(Infinity);
    this.draw();
    const from = this.renderer.domElement;
    const mark = Math.round(Math.min(64, Math.max(20, Math.min(from.width, from.height) * 0.04)));
    const strip = Math.round(mark * 1.8);
    const page = document.createElement('canvas');
    page.width = from.width;
    page.height = from.height + strip;
    const g = page.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, page.width, page.height);
    g.drawImage(from, 0, 0);
    const left = Math.round(mark * 0.6);
    const middle = from.height + strip / 2;
    g.globalAlpha = 0.8;
    drawMark(g, left, middle - mark / 2, mark);
    const font = getComputedStyle(document.documentElement).getPropertyValue('--sans').trim() || 'sans-serif';
    g.font = `600 ${Math.round(mark * 0.55)}px ${font}`;
    g.fillStyle = '#5b6169';
    g.textBaseline = 'middle';
    g.fillText('CircuitHobbyHub', left + mark * 1.25, middle);
    return page.toDataURL('image/png');
  }

  // The board as it is now, on nothing: for a card's picture.
  still(): string {
    this.draw();
    return this.renderer.domElement.toDataURL('image/png');
  }

  constructor(host: HTMLElement) {
    this.host = host;
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(this.renderer.domElement);
    // A phone can take the 3D away while the page is in the background, and give it back.
    this.renderer.domElement.addEventListener('webglcontextrestored', () => this.requestRender());
    this.kit = new ModelKit(this.renderer);

    this.bench = bench(this.renderer, this.scene, DESK);
    this.scene.add(this.rings);
    this.mood();
    this.themed.observe(document.documentElement, { attributeFilter: ['data-theme'] });

    keepPage(this.renderer.domElement);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = false;
    this.controls.screenSpacePanning = true;
    // A finger that moves the board takes over from a slide; a tap lets that go on.
    this.controls.addEventListener('change', () => {
      this.look = undefined;
      this.requestRender();
    });
    this.controls.addEventListener('start', () => {
      this.askew ||= !!this.around;
      this.around = undefined;
    });

    this.resize = new ResizeObserver(() => {
      if (this.cols.length && this.onPhone()) return this.reframe(false);
      this.lens = undefined;
      this.fit();
    });
    this.resize.observe(host);

    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointermove', this.handleMove);
    canvas.addEventListener('pointerleave', this.handleLeave);
    canvas.addEventListener('pointerdown', this.handleDown);
    canvas.addEventListener('pointerup', this.handleUp);
  }

  private mood(): void {
    this.bench.mood(document.documentElement.dataset.theme === 'dark');
    this.requestRender();
  }

  // Turns the lamps to this, 1 being as usual.
  private dim(to: number, slowly: boolean): void {
    const now = performance.now();
    this.lamps = this.lamps.turn([to], now, slowly ? DIM_MS : 0);
    this.requestRender();
  }

  private handleMove = (e: PointerEvent) => {
    if (e.buttons) return this.onHover(null); // dragging the view
    const { clientX, clientY } = e;
    cancelAnimationFrame(this.hoverFrame);
    this.hoverFrame = requestAnimationFrame(() => {
      const hit = this.pick(clientX, clientY);
      const rect = this.host.getBoundingClientRect();
      this.renderer.domElement.style.cursor = hit ? 'pointer' : '';
      this.onHover(hit ? { tip: hit.tip, x: clientX - rect.left, y: clientY - rect.top } : null);
    });
  };

  private handleLeave = () => this.onHover(null);

  private startAnimation(direction: 'down' | 'up', items: Item[]): void {
    moveTo(items, direction === 'down' ? 1 : 0);
    // What leaves fades on its way up.
    if (direction === 'up') for (const m of items.flatMap((i) => i.materials)) seeThrough(m, true);
    this.anim = { direction, items, start: performance.now(), length: items.length > 1 ? CLEAR_MS : (items[0].ms ?? MOVE_MS) };
    this.requestRender();
  }

  // Jumps a running move to its end state.
  private finishAnimation(): void {
    const a = this.anim;
    if (!a) return;
    moveTo(a.items, 0);
    if (a.direction === 'up') for (const { group } of a.items) group.visible = false;
    this.anim = undefined;
  }

  // Puts everything where it is at this moment; says whether something still moves.
  private advance(now: number): boolean {
    const a = this.anim;
    if (a) {
      const t = Math.min(1, (now - a.start) / a.length);
      // Down: fast then settling. Up: a soft start, gone to nothing by the top.
      moveTo(a.items, a.direction === 'down' ? Math.pow(1 - t, 3) : t * t);
      if (a.direction === 'up') for (const m of a.items.flatMap((i) => i.materials)) m.opacity = (m.userData.baseOpacity ?? 1) * (1 - t * t * (3 - 2 * t));
      if (t >= 1) this.finishAnimation();
    }
    if (this.lens) {
      const [left, right, top, bottom] = this.lens.at(now);
      Object.assign(this.camera, { left, right, top, bottom });
      this.camera.updateProjectionMatrix();
      if (this.lens.over(now)) this.lens = undefined;
    }
    if (this.look || this.around) {
      const from = this.around?.home.clone().applyAxisAngle(UP, this.around.angle(now)) ?? this.camera.position.clone().sub(this.controls.target);
      if (this.look) this.controls.target.fromArray(this.look.at(now));
      this.camera.position.copy(this.controls.target).add(from);
      if (this.around) this.camera.lookAt(this.controls.target);
      if (this.look?.over(now)) this.look = undefined;
      if (this.around?.over(now)) this.around = undefined;
    }
    this.bench.dim(this.lamps.at(now)[0]);
    return !!(this.anim || this.lens || this.look || this.around) || !this.lamps.over(now);
  }

  private handleDown = (e: PointerEvent) => {
    this.down = { x: e.clientX, y: e.clientY };
  };

  // A tap (not a drag) on an item: show what it is and which holes it is in, with everything
  // else see-through. Another tap on it, or one beside the parts, brings the rest back.
  private handleUp = (e: PointerEvent) => {
    const d = this.down;
    this.down = undefined;
    if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) return;
    const hit = this.pick(e.clientX, e.clientY);
    if (!this.demo) {
      this.pointed = undefined;
      this.alongside.clear();
      this.onPicked();
      this.alone = hit && hit.key !== this.alone ? hit.key : undefined;
      this.paint();
      this.mark(this.alone ? this.steps.find((s) => keyOf(s) === this.alone) : this.steps[this.lastIndex]);
      this.requestRender();
    }
    if (!hit) return this.onHover(null);
    const rect = this.host.getBoundingClientRect();
    this.onHover({ tip: hit.tip, x: e.clientX - rect.left, y: e.clientY - rect.top });
  };

  // Everything as it is, but for a part looked at on its own: then the rest is see-through.
  private paint(): void {
    const { current, all } = this.showing;
    const dimmed = (key: string) => !!this.alone && key !== this.alone && !this.alongside.has(key) && !(this.pointed && this.boards.has(key));
    // The wire picked or wired in this step has its female ends purple, with the pins under them.
    const picked = this.alone ?? (all ? undefined : current);
    for (const [key, item] of this.items) {
      const dim = dimmed(key);
      for (const m of item.materials) {
        if (m.userData.endPlastic) {
          const on = key === picked || this.alongside.has(key);
          m.color.setHex(on ? ACCENT : END_PLASTIC);
          m.emissive.setHex(on ? ACCENT : 0x000000);
          m.emissiveIntensity = on ? 0.35 : 0;
        }
        seeThrough(m, dim);
        m.opacity = dim ? DIMMED : (m.userData.baseOpacity ?? 1);
        m.depthWrite = !dim;
      }
    }
    for (const g of this.glows) g.sprite.material.opacity = dimmed(g.key) ? 0.15 : 0.7;
  }

  private pick(clientX: number, clientY: number): { key: string; tip: Tip } | undefined {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.camera.updateMatrixWorld();
    const eye = new THREE.Vector3().setFromMatrixPosition(this.camera.matrixWorld);
    this.raycaster.set(eye, new THREE.Vector3(ndc.x, ndc.y, 0.5).unproject(this.camera).sub(eye).normalize());
    const groups = [...this.items.values()].map((i) => i.group).filter((g) => g.visible);
    for (const hit of this.raycaster.intersectObjects(groups, true)) {
      let tip = (hit as { tip?: Tip }).tip;
      let obj: THREE.Object3D | null = hit.object;
      while (obj) {
        tip ??= obj.userData.tip;
        if (obj.userData.key) return { key: obj.userData.key, tip: tip ?? { title: obj.userData.key, sub: '' } };
        obj = obj.parent;
      }
    }
    return undefined;
  }

  // Lettering: which letters the student's board prints by its rows. Until it is known the board
  // prints no row letters, and holes are not named.
  setPlacement(placement: Placement, rails: RailOrder = DEFAULT_RAIL_ORDER, lettering?: Lettering): void {
    this.rails = rails;
    this.lettering = lettering;
    // The letters beside the rows are made again, with these letters.
    this.rowNames?.remove();
    this.rowNames = undefined;
    this.clear();
    this.routes = routesOf(placement, rails);
    this.lastIndex = -1;
    this.partsByRef = new Map(placement.parts.map((p) => [p.ref, p]));
    this.feet = new Map<string, Point[]>([
      ...placement.ics.map((i): [string, Point[]] => [`ic:${i.ref}`, i.pins.map((p) => p.hole)]),
      ...placement.beside.map((b): [string, Point[]] => [`ic:${b.ref}`, b.pins.map((p) => p.socket)]),
      ...placement.parts.map((p): [string, Point[]] => [`part:${p.ref}`, p.legs.map((l) => l.hole)]),
      ...placement.jumpers.map((j): [string, Point[]] => [`jumper:${j.id}`, [j.from, j.to]]),
      ...(placement.direct ?? []).map((d): [string, Point[]] => [`jumper:${d.id}`, d.joins.flatMap((j) => [j.from, j.to])]),
    ]);
    this.marks = {
      ringGeo: this.track(new THREE.RingGeometry(0.34, 0.54, 40)),
      // Never hidden: a wire or a part over a hole must not cover which one it is.
      ringMat: this.track(new THREE.MeshBasicMaterial({ color: ACCENT, side: THREE.DoubleSide, transparent: true, depthTest: false, toneMapped: false })),
      litMetal: this.mat(ACCENT, { metalness: 0.5, roughness: 0.5, emissive: ACCENT, emissiveIntensity: 0.6 }),
      litPlastic: this.mat(ACCENT, { roughness: 0.8, emissive: ACCENT, emissiveIntensity: 0.35 }),
    };
    this.buildBoard(placement);
    const netColour = this.netColours(placement);
    const end = (p: Point) =>
      p.kind === 'hole' ? this.holeText(p) : p.kind === 'socket' ? `${p.ref} ${afterRef(p.mark)}` : `${p.rail.startsWith('top') ? 'top' : 'bottom'} ${p.rail.endsWith('+') ? 'red' : 'blue'} rail`;
    const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
    for (const ic of placement.ics) {
      this.addItem(`ic:${ic.ref}`, { title: ic.ref, sub: ic.part, swatch: '#2b2d30' }, (m) => this.buildIc(ic, m));
    }
    this.boards = new Set([...placement.beside, ...placement.ics.filter((i) => ['NANO', 'PICO', 'BREAKOUT40'].includes(i.package.type))].map((b) => `ic:${b.ref}`));
    this.besideBoard = new Map(placement.beside.map((b) => [b.ref, b]));
    this.onColumns = new Set((placement.direct ?? []).filter((d) => d.joins.some((j) => j.to.row)).map((d) => d.joins[0].from.ref));
    for (const b of placement.beside) {
      this.addItem(`ic:${b.ref}`, { title: b.ref, sub: b.part === BATTERY ? 'Battery' : b.part, swatch: '#17808e' }, (m) => this.buildBeside(b, m));
    }
    for (const part of placement.parts) this.addItem(`part:${part.ref}`, partTip(part), (m) => this.buildPart(part, m));
    const straight = (placement.direct ?? []).map((d) => ({ d, wires: wiresOf(d) }));
    const shapes = this.routes.shapes();
    // A wire of a part's own has its own colour.
    const ownColour = (p: Point) => new THREE.Color(leadColour(p.kind === 'socket' ? p.mark : '')).getHex();
    for (const { d, wires } of straight) {
      const { from, to } = d.joins[0];
      const sub = d.plug ? `${from.ref} to ${to.ref}` : `${end(from)} to ${end(to)}`;
      this.addItem(`jumper:${d.id}`, { title: d.plug ? 'Plug' : 'Wire', sub, swatch: hex(ownColour(from)) }, (m) => {
        const g = new THREE.Group();
        for (const w of wires) g.add(this.buildJumper(shapes.get(w.id)!, ownColour(w.from), m));
        if (d.plug) g.add(this.buildPlug(d, m));
        return g;
      });
    }
    for (const j of placement.jumpers) {
      const colour = j.own ? ownColour(j.from) : netColour(j.net);
      const ends = [end(j.from), end(j.to)];
      // One that joins the two halves of a rail has both its ends in that rail.
      const sub = ends.includes(undefined) ? '' : j.purpose === 'rail-join' ? `${ends[0]}, across the middle` : ends.join(' to ');
      this.addItem(`jumper:${j.id}`, { title: 'Wire', sub, swatch: hex(colour) }, (m) =>
        this.buildJumper(shapes.get(j.id)!, colour, m),
      );
    }

    const cols = [
      ...placement.ics.flatMap((i) => i.pins.map((p) => p.hole.col)),
      ...placement.parts.flatMap((p) => p.legs.map((l) => l.hole.col)),
      // A wire's end in a socket beside the breadboard is held by that board's box.
      ...placement.jumpers.flatMap((j) => [j.from, j.to].filter((p) => p.kind !== 'socket').map((p) => p.col)),
    ];
    this.cols = cols;
    // A board beside the breadboard is seen whole, its USB socket too.
    this.beside = new Map(
      placement.beside.map((b) => {
        const { type } = b.package;
        const box = boxOf(b.package, b.lies);
        const [low, high] = type === 'MODULE' ? [TABLE, TABLE + moduleLift(b.package) + moduleTop(b.package)] : malePins(type) ? [TABLE, TABLE + ESP32_HEADER.seat + END_TOP] : [BESIDE_Y, BESIDE_Y + (ringsOn(type) ? MICROBIT_TOP : UNO_TOP)];
        const corners = [box.minX, box.maxX].flatMap((x) => [box.minZ, box.maxZ].flatMap((z) => [low, high].map((y) => new THREE.Vector3(x, y, z))));
        return [`ic:${b.ref}`, { box, corners, left: b.lies.side === 'left' }];
      }),
    );
    this.besideOut = new Set(this.beside.keys());
    this.powerShown = false;
    this.bench.light(Math.min(-1, this.besideLeft() ?? 0), this.columns + 2);
    this.frameBounds();
    const top = new THREE.Box3();
    this.used = [...this.feet].flatMap(([key, feet]) => {
      const group = this.items.get(key)?.group;
      const y = group ? top.setFromObject(group).max.y : 0;
      return feet.flatMap((p) => {
        if (p.kind === 'socket') return [];
        const [x, z] = this.routes.xz(p);
        return [new THREE.Vector3(x, 0, z), new THREE.Vector3(x, y, z)];
      });
    });
    this.setView(this.view);
    this.makeShaders();
  }

  // Made while the page goes on, rather than in one stall on the first frame.
  private makeShaders(): void {
    this.ready = false;
    const mine = ++this.given;
    const shown = () => this.given === mine;
    // First those of what is seen now, and not in one go with building the board.
    const start = () => {
      if (!shown()) return false;
      const { children } = this.scene;
      this.scene.children = children.filter((c) => c.visible);
      const made = shadersMade(this.renderer, this.scene, this.camera, shown);
      this.scene.children = children;
      return made;
    };
    void new Promise<void>((done) => setTimeout(done)).then(start).then((made) => {
      if (!made) return;
      this.ready = true;
      this.requestRender();
      if (this.demo) return;
      // Then those of the steps to come, and of parts that are see-through while another goes in, which would hold those up.
      setTimeout(() => {
        if (!shown()) return;
        const ring = new THREE.Mesh(this.marks!.ringGeo, this.marks!.ringMat);
        this.scene.add(ring);
        const materials = [...this.items.values()].flatMap((item) => item.materials).map((m) => ({ m, was: m.transparent }));
        for (const dim of [true, false]) {
          for (const { m } of materials) seeThrough(m, dim);
          this.renderer.compile(this.scene, this.camera);
        }
        for (const { m, was } of materials) seeThrough(m, was || m.userData.alwaysTransparent === true);
        this.scene.remove(ring);
      }, 60);
    });
  }

  // The boards and modules beside the breadboard that are out, and where the one on its left begins.
  private besideShown(): { box: Box; corners: THREE.Vector3[]; left: boolean }[] {
    return [...this.beside].flatMap(([key, b]) => (this.besideOut.has(key) ? [b] : []));
  }

  private besideLeft(): number | undefined {
    return this.besideShown().find((b) => b.left)?.box.minX;
  }

  // The rows the picture holds: the whole depth of the breadboard, `from` to `to`, and the modules
  // above and below it that are out.
  private depth(from: number, to: number): [number, number] {
    const modules = this.besideShown().filter((b) => !b.left);
    return [Math.min(from, ...modules.map((b) => b.box.minZ - 0.6)), Math.max(to, ...modules.map((b) => b.box.maxZ + 0.6))];
  }

  // What the picture has to hold: the columns the circuit uses, and a board or a module beside the
  // breadboard once it is out.
  private frameBounds(): void {
    const boxes = this.besideShown().map((b) => b.box);
    const all = { min: Math.min(...this.cols, ...boxes.map((b) => b.minX)) - 1.5, max: Math.max(...this.cols, ...boxes.filter((b) => b.maxX > 0).map((b) => b.maxX)) + 1.5 };
    // A USB plug is past the end of the board it goes into.
    const holes = this.stepHoles().map((p) => p.x);
    const reach = { min: Math.min(all.min, ...holes.map((x) => x - EDGE)), max: all.max };
    this.near = this.onPhone() && !this.passing ? nearSpan(reach, holes, this.columnsToRead(), this.near) : undefined;
    const { min, max } = this.near ?? all;
    const [minZ, maxZ] = this.depth(DEPTH_Z.min, DEPTH_Z.max);
    this.bounds = { minX: min, maxX: max, minZ, maxZ };
  }

  // What lies over the picture: the view buttons at its top, and the card at its bottom. Only a
  // phone has something there.
  private covered(): number {
    return Number(getComputedStyle(this.host).getPropertyValue('--covered') || 0);
  }

  private coveredBelow(): number {
    return this.onPhone() ? Number(getComputedStyle(this.host).getPropertyValue('--under') || 0) + this.under : 0;
  }

  private onPhone(): boolean {
    return !this.demo && this.covered() > 0;
  }

  // As many columns as fit beside each other when the depth of the board fills the picture.
  private columnsToRead(): number {
    const [w, h] = [this.host.clientWidth || 1, this.host.clientHeight || 1];
    return (this.seenDepth() / (1 - (this.covered() + this.coveredBelow() - this.under) / h)) * (w / h);
  }

  // In the tilted view the board's depth is foreshortened by the camera angle.
  private seenDepth(): number {
    const depth = this.bounds.maxZ - this.bounds.minZ;
    return this.view === 'top' ? depth : depth * 0.7 + 4;
  }

  // On a computer the finished build is seen as one thing, in the middle of the picture.
  private finished(): boolean {
    return !this.demo && !this.onPhone() && this.view !== 'top' && !!this.steps[this.lastIndex]?.finish;
  }

  // The holes and sockets this step uses. Getting the parts ready, the last look and the finished
  // board use none: they are about all of it.
  private stepHoles(): THREE.Vector3[] {
    const step = this.pointed ?? this.steps[this.lastIndex];
    if (!step || step.finish) return [];
    if (step.power) return this.powerUsed;
    return step.targets.map((p) => new THREE.Vector3(...this.routes.xzVec(p)));
  }

  // The middle of the picture. A phone that is zoomed in looks at what the step uses instead.
  private lookFrom(): THREE.Vector3 {
    const middle = new THREE.Vector3((this.bounds.minX + this.bounds.maxX) / 2, 0, (this.bounds.minZ + this.bounds.maxZ) / 2);
    const holes = this.stepHoles();
    if (this.camera.zoom < 1.05 || !holes.length || !this.onPhone()) return middle;
    const { left, right, top, bottom } = this.camera;
    const [across, up] = [0, 1].map((i) => new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, i));
    return new THREE.Box3().setFromPoints(holes).getCenter(new THREE.Vector3()).addScaledVector(across, -(left + right) / 2).addScaledVector(up, -(top + bottom) / 2);
  }

  // How much of the bottom of the picture the card covers: the last steps have more to say.
  setUnder(pixels: number): void {
    if (pixels === this.under) return;
    this.under = pixels;
    if (this.cols.length && this.onPhone()) this.reframe(this.lastIndex > 0 && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  }

  // While the steps go by on their own, what is in keeps its colour, and a phone shows the whole
  // circuit: going to each step's holes would throw the picture about.
  setPassing(on: boolean): void {
    if (on === this.passing) return;
    this.passing = on;
    this.paint();
    if (this.cols.length && this.onPhone()) this.reframe(!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    this.requestRender();
  }

  // When a board beside the breadboard comes out, the picture slides over to make room for it,
  // the breadboard moving aside as the board comes down; when it goes, back. On a phone it slides to
  // the holes of the step as well. The camera keeps its angle and zoom.
  private reframe(animate: boolean): void {
    const now = performance.now();
    const middle = () => new THREE.Vector3((this.bounds.minX + this.bounds.maxX) / 2, 0, (this.bounds.minZ + this.bounds.maxZ) / 2);
    const frame = () => [this.camera.left, this.camera.right, this.camera.top, this.camera.bottom];
    const [from, before, target] = [frame(), middle(), this.controls.target.clone()];
    this.frameBounds();
    this.fit();
    // On a phone the picture goes back to where the step is, wherever a finger has moved it.
    const at = this.onPhone() ? this.lookFrom() : (this.look ? new THREE.Vector3().fromArray(this.look.to) : target.clone()).add(middle()).sub(before);
    const length = animate ? slideTime(at.distanceTo(target) / (this.camera.right - this.camera.left)) : 0;
    this.lens = (this.lens ?? new Glide(from, from)).turn(frame(), now, length);
    this.look = (this.look ?? new Glide(target.toArray(), target.toArray())).turn(at.toArray(), now, length);
    this.advance(now);
    this.requestRender();
  }

  // Shows the build up to and including step `index`.
  showStep(steps: BuildStep[], index: number): void {
    const done = new Set(steps.slice(0, index).flatMap((s) => keyOf(s) ?? []));
    const current = keyOf(steps[index]);
    const showAll = !current && steps[index]?.group === 'Check';
    const was = this.lastIndex;

    // Finish any move still running before the board changes again.
    this.finishAnimation();
    if (!this.items.has(POWER)) this.addPower(steps.find((s) => s.power)?.power);
    const forward = index > this.lastIndex;
    const backward = this.lastIndex >= 0 && index < this.lastIndex;
    // Going back, what was put in after this step lifts off the board instead of vanishing.
    const leaving = new Set(backward ? steps.slice(index + 1, this.lastIndex + 1).flatMap((s) => keyOf(s) ?? []) : []);
    this.lastIndex = index;

    this.showing = { current, all: showAll };
    this.alone = this.pointed = undefined;
    this.alongside.clear();
    this.onHover(null);
    const on = (key: string) => (showAll && key !== POWER) || key === current || done.has(key) || leaving.has(key);
    for (const [key, item] of this.items) item.group.visible = on(key);
    this.paint();

    // Forward, the new item comes down onto its holes; back, the undone items go up and fade
    // away. With reduced motion asked for, things just appear and go.
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const incoming = current && forward ? this.items.get(current) : undefined;
    const outgoing = [...leaving].flatMap((k) => this.items.get(k) ?? []);
    if (reduceMotion) {
      for (const { group } of outgoing) group.visible = false;
    } else if (incoming) {
      this.startAnimation('down', [incoming]);
    } else if (outgoing.length > 0) {
      this.startAnimation('up', outgoing);
    }

    this.steps = steps;
    this.mark(steps[index]);

    const besideOut = new Set([...this.beside.keys()].filter((k) => showAll || k === current || done.has(k)));
    const powerShown = current === POWER || done.has(POWER);
    if (besideOut.size !== this.besideOut.size || powerShown !== this.powerShown || this.onPhone() || !!steps[index]?.finish !== !!steps[was]?.finish) {
      this.besideOut = besideOut;
      this.powerShown = powerShown;
      this.reframe(was >= 0 && !reduceMotion);
    }

    const finish = steps[index]?.finish;
    this.runLeds({});
    const lamps = finish && [...this.partsByRef.values()].some((p) => p.kind === 'led') ? DIMMED_LAMPS : 1;
    // On the way in, the LEDs wait for the tick.
    if (finish && was >= 0 && was !== index && !reduceMotion) {
      this.ledTimers.push(window.setTimeout(() => {
        this.runLeds(finish.leds, true);
        this.dim(lamps, true);
      }, FINISH_MS));
    } else {
      if (finish) this.runLeds(finish.leds, this.demo);
      this.dim(lamps, was >= 0 && !reduceMotion);
    }
    if (was !== index) {
      if (finish) this.lookAround();
      else if (this.around) this.lookBack();
      else if (this.askew && this.view === 'tilted') this.setView(this.view);
    }
    this.requestRender();
  }

  // On the finished board: what one step put in, and those of `also` with it, with its holes named as
  // on that step and everything else see-through. Without a step, all of it again.
  point(index: number | undefined, also: readonly number[] = []): void {
    const first = index === undefined ? undefined : this.steps[index];
    if (!first && !this.pointed) return;
    const more = first ? also.map((i) => this.steps[i]) : [];
    const step = first && more.length ? { ...first, targets: [first, ...more].flatMap((s) => s.targets) } : first;
    if (step === this.pointed) return;
    this.pointed = step;
    this.alongside = new Set(more.flatMap((s) => keyOf(s) ?? []));
    this.alone = keyOf(step);
    this.onHover(null);
    if (this.around) this.lookBack();
    this.paint();
    this.mark(step ?? this.steps[this.lastIndex]);
    if (this.onPhone()) this.reframe(!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    this.requestRender();
  }

  setView(view: ViewMode): void {
    this.around = this.lens = this.look = undefined;
    this.askew = false;
    this.view = view;
    for (const item of this.items.values()) this.showLabels(item.group);
    if (this.cols.length) this.frameBounds();
    this.fit();
    const cx = (this.bounds.minX + this.bounds.maxX) / 2;
    const cz = (this.bounds.minZ + this.bounds.maxZ) / 2;
    this.controls.target.set(cx, 0, cz);
    // Straight down for the top view (nudged so row a stays at the top of the screen);
    // for the tilted and free views, about 45 degrees up and a little from the left,
    // enough to read the parts' height without losing the rows.
    if (view === 'top') this.camera.position.set(cx, LENS_AWAY, cz + LENS_AWAY / 1600);
    else this.camera.position.copy(TILTED).setLength(LENS_AWAY).add(new THREE.Vector3(cx, 0, cz));
    this.camera.lookAt(cx, 0, cz);
    this.controls.enableRotate = view === 'free';
    // One finger moves the board, where it doesn't turn it.
    this.controls.touches.ONE = view === 'free' ? THREE.TOUCH.ROTATE : THREE.TOUCH.PAN;
    this.camera.zoom = 1;
    this.camera.updateProjectionMatrix();
    this.controls.update();
    this.requestRender();
  }

  private showLabels(of: THREE.Object3D): void {
    of.traverse((o) => o.name === LABELS_ABOVE && (o.visible = this.view === 'top'));
  }

  dispose(): void {
    this.given++;
    this.ledTimers.forEach(clearTimeout);
    this.haloMap?.dispose();
    cancelAnimationFrame(this.hoverFrame);
    this.finishAnimation();
    cancelAnimationFrame(this.frame);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointermove', this.handleMove);
    canvas.removeEventListener('pointerleave', this.handleLeave);
    canvas.removeEventListener('pointerdown', this.handleDown);
    canvas.removeEventListener('pointerup', this.handleUp);
    this.resize.disconnect();
    this.themed.disconnect();
    this.controls.dispose();
    this.clear();
    this.bench.dispose();
    this.kit.dispose();
    this.renderer.dispose();
    // A browser keeps only so many of these at once, and lets go of one late.
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
    this.rowNames?.remove();
  }

  // ---- layout and rendering ----

  // Sizes the canvas and the camera frustum to the panel; returns the half-width in board units.
  private fit(): number {
    const w = this.host.clientWidth || 1;
    const h = this.host.clientHeight || 1;
    const size = this.renderer.getSize(new THREE.Vector2());
    if (size.x !== w || size.y !== h) this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = `${w}px`;
    this.renderer.domElement.style.height = `${h}px`;
    const width = this.bounds.maxX - this.bounds.minX;
    let halfH = (Math.max(this.seenDepth(), width * (h / w)) / 2) * 1.06;
    let [midX, midY] = [0, 0];
    // On a wide screen the picture starts at the left end of the board, wherever the circuit is on it.
    let pinLeft: number | undefined;
    // What the tilted camera sees of some points on the board.
    const turn = new THREE.Matrix4().lookAt(TILTED, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)).invert();
    const [cx, cz] = [(this.bounds.minX + this.bounds.maxX) / 2, (this.bounds.minZ + this.bounds.maxZ) / 2];
    const seen = new THREE.Box3();
    if ((this.whole || this.finished()) && this.columns) {
      // The board's corners, with air around them, cut to a few columns past the circuit.
      const ends = [this.besideLeft() ?? Math.max(-0.5, this.bounds.minX - DEMO_SPARE), Math.min(this.columns + 1.5, this.bounds.maxX + DEMO_SPARE)];
      for (const x of ends) for (const z of this.depth(BOARD_TOP, BOARD_BOTTOM)) for (const y of [-2.4, 2]) seen.expandByPoint(throughLens(new THREE.Vector3(x - cx, y, z - cz).applyMatrix4(turn)));
      halfH = Math.max((seen.max.y - seen.min.y) / 2, ((seen.max.x - seen.min.x) / 2) * (h / w)) * 1.1;
      midX = (seen.min.x + seen.max.x) / 2;
      midY = (seen.min.y + seen.max.y) / 2;
    } else if (this.used.length) {
      // On a small screen: nothing that is used is past an edge, or under the buttons at the top.
      const shown = this.view === 'top' ? new THREE.Matrix4().makeRotationX(Math.PI / 2) : turn;
      const used = [...this.used, ...this.besideShown().flatMap((b) => b.corners), ...(this.powerShown ? this.powerUsed : [])];
      for (const p of this.near ? used.filter((u) => u.x >= this.near!.min && u.x <= this.near!.max) : used) seen.expandByPoint(throughLens(new THREE.Vector3(p.x - cx, p.y, p.z - cz).applyMatrix4(shown)));
      if (this.demo) {
        // A demo seen close: only what the circuit uses, in the middle, with some air.
        const air = EDGE * 1.6;
        halfH = Math.max((seen.max.y - seen.min.y) / 2 + air, ((seen.max.x - seen.min.x) / 2 + air) * (h / w));
        midX = (seen.min.x + seen.max.x) / 2;
        midY = (seen.min.y + seen.max.y) / 2;
      } else {
        const [over, under] = [this.covered() / h, this.coveredBelow() / h];
        const free = 1 - over - under;
        const flat = this.view === 'top' && this.onPhone();
        // From above, a phone has room for the whole depth of the board and nothing more.
        const [rowsFrom, rowsTo] = this.depth(BOARD_Z.min, BOARD_Z.max);
        if (flat && !this.under) halfH = Math.max((width * (h / w)) / 2, (rowsTo - rowsFrom) / 2 / free);
        // Part of a long circuit is always seen at the same size, so that the board only slides.
        if (!this.near && !this.onPhone()) pinLeft = Math.min(seen.min.x, ...[-4.75, 15.75].map((z) => throughLens(new THREE.Vector3(BOARD_LEFT - cx, 0, z - cz).applyMatrix4(shown)).x));
        if (!this.near) halfH = Math.max(halfH, ((seen.max.x - (pinLeft ?? seen.min.x)) / 2 + EDGE) * (h / w));
        if (free < 1) halfH = Math.max(halfH, ((seen.max.y - seen.min.y) / 2 + EDGE) / free);
        const halfW = halfH * (w / h);
        if (!this.near) midX = Math.min(Math.max(0, seen.max.x + EDGE - halfW), seen.min.x - EDGE + halfW);
        // Nor is there an empty strip beside the end of the board, when the board is wider than that.
        const ends = [Math.min(this.besideLeft() ?? -0.6, seen.min.x + cx - EDGE), this.columns + 1.6];
        if (flat && ends[1] - ends[0] > 2 * halfW) midX = Math.min(Math.max(midX, ends[0] - cx + halfW), ends[1] - cx - halfW);
        if (free < 1) {
          midY = Math.max(flat && !this.under ? halfH * (over - under) : 0, seen.max.y + EDGE - halfH * (1 - 2 * over));
          if (under) midY = Math.min(midY, seen.min.y - EDGE + halfH * (1 - 2 * under));
        }
        // The leads go out over the edge of the board, which is otherwise at the edge of the picture.
        else if (this.powerShown) {
          halfH = Math.max(halfH, (seen.max.y - seen.min.y) / 2 + EDGE);
          midY = Math.max(0, seen.max.y + EDGE - halfH);
          // Nor is a name under the Share button, in the corner: the picture moves down, and out when
          // that would cut off the near side of the board.
          const names = this.powerTags.map((t) => throughLens(new THREE.Vector3(t.at.x - cx, t.at.y, t.at.z - cz).applyMatrix4(shown)));
          for (let pass = 0; pass < 20; pass++) {
            const px = (2 * halfH) / h;
            const corner = names.filter((p) => p.x > midX + halfH * (w / h) - CORNER.width * px);
            midY = Math.max(midY, ...corner.map((p) => p.y - halfH + CORNER.height * px));
            if (midY <= Math.max(0, seen.min.y - EDGE + halfH)) break;
            halfH *= 1.02;
          }
        }
      }
    }
    const halfW = halfH * (w / h);
    if (pinLeft !== undefined) midX = pinLeft - EDGE + halfW;
    Object.assign(this.camera, { left: midX - halfW, right: midX + halfW, top: midY + halfH, bottom: midY - halfH });
    this.camera.updateProjectionMatrix();
    this.requestRender();
    return halfW;
  }

  // Rings and names the holes a step uses.
  private mark(step: BuildStep | undefined): void {
    this.rings.clear();
    const marks = this.marks!;
    const targets = step?.targets ?? [];
    this.plate?.light(this.demo ? [] : targets);
    for (const { mesh, rest } of this.litPins) relight(mesh, rest, []);
    this.litPins = [];
    const lit = new Map<THREE.Mesh, { rest: THREE.Material; parts: { start: number; count: number; material: THREE.Material }[] }>();
    for (const p of targets) {
      const meshes = p.kind === 'socket' ? (this.boardPins.get(`${p.ref}.${p.pin}`) ?? []) : [];
      for (const mesh of meshes) {
        const rest = mesh.material as THREE.MeshStandardMaterial;
        const { mesh: whole, start, count } = this.pieces.get(mesh) ?? { mesh, start: 0, count: Infinity };
        const of = lit.get(whole) ?? lit.set(whole, { rest, parts: [] }).get(whole)!;
        of.parts.push({ start, count, material: rest.metalness > 0.2 ? marks.litMetal : marks.litPlastic });
      }
      if (meshes.length) continue;
      const [x, y, z] = this.routes.xzVec(p);
      const ring = new THREE.Mesh(marks.ringGeo, marks.ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(x, y + 0.015, z);
      ring.renderOrder = 8;
      this.rings.add(ring);
    }
    for (const [mesh, { rest, parts }] of lit) {
      this.litPins.push({ mesh, rest });
      relight(mesh, rest, parts);
    }
    // Polarized parts: the hole's name with a red + or a blue -, the same colours as the rails,
    // so which way round is clear without reading anything.
    const key = keyOf(step);
    const part = key?.startsWith('part:') ? this.partsByRef.get(key.slice(5)) : undefined;
    const polarity = new Map((part?.legs ?? []).map((l) => [pointKey(l.hole), POLARITY[part!.kind]?.[l.pin]]));
    this.tagHoles(targets.filter((p) => p.kind !== 'rail'), key, polarity);
    // What puts the power on is named in its own step, and when it is picked.
    if (key === POWER) {
      for (const t of this.powerTags) this.addTag(t.name, t.colour, t.at);
    }
  }

  // Names the holes a step uses, and a socket on a board beside the breadboard by what is printed
  // by it. A part with many legs gets a name at each corner only.
  private tagHoles(holes: Exclude<Point, { kind: 'rail' }>[], current: string | undefined, polarity: Map<string, '+' | '-' | undefined>): void {
    this.tags = [];
    if (!holes.length) return;
    const cols = holes.map((h) => h.col);
    const ends = [Math.min(...cols), Math.max(...cols)];
    const named = holes.length > 4 ? holes.filter((h) => ends.includes(h.col)) : holes;
    const body = current ? this.feet.get(current) : undefined;
    const from = new THREE.Vector3();
    for (const p of body ?? holes) from.add(new THREE.Vector3(...this.routes.xzVec(p)).divideScalar((body ?? holes).length));
    const said = new Set<string>();
    for (const h of named) {
      // A plug and its socket by one name each, not by their contacts.
      const label = h.kind === 'socket' ? `${h.ref} ${this.wholeName(h) ?? afterRef(h.mark)}` : this.holeText(h);
      if (!label || (h.kind === 'socket' && this.wholeName(h) && said.has(label))) continue;
      said.add(label);
      const sign = polarity.get(pointKey(h));
      const name = label + (sign === '+' ? ' +' : sign === '-' ? ' −' : '');
      this.addTag(name, sign === '+' ? PLUS : sign === '-' ? MINUS : ACCENT, new THREE.Vector3(...this.routes.xzVec(h)), from);
    }
  }

  private wholeName(p: Extract<Point, { kind: 'socket' }>): string | undefined {
    if (this.onColumns.has(p.ref)) return 'plug';
    const b = this.besideBoard.get(p.ref);
    const end = b?.package.spots?.pins[b.pins.find((x) => x.name === p.pin)?.number ?? 0]?.end;
    return end === 'plug' || end === 'socket' ? end : end === 'column' ? `number ${p.mark}` : undefined;
  }

  private addTag(name: string, colour: number, at: THREE.Vector3, from?: THREE.Vector3): void {
    const width = 12 + 9 * name.length;
    let material = this.tagMaterials.get(name);
    if (!material) {
      const map = this.canvasTexture(width * 3, TAG_HEIGHT * 3, (ctx) => {
        ctx.scale(3, 3);
        ctx.fillStyle = `#${colour.toString(16).padStart(6, '0')}`;
        ctx.beginPath();
        ctx.roundRect(0, 0, width, TAG_HEIGHT, 6);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 14px "JetBrains Mono", ui-monospace, "Cascadia Mono", Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(name, width / 2, TAG_HEIGHT / 2 + 0.5);
      });
      map.generateMipmaps = false;
      map.minFilter = THREE.LinearFilter;
      material = this.track(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
      this.tagMaterials.set(name, material);
    }
    const sprite = new THREE.Sprite(material);
    sprite.renderOrder = 10;
    this.rings.add(sprite);
    sprite.position.copy(at);
    this.tags.push({ sprite, at, from, width });
  }

  // Keeps each tag next to its hole, the same size on screen at any zoom and from any side.
  private placeTags(): void {
    if (!this.tags.length) return;
    const [w, h] = [this.host.clientWidth || 1, this.host.clientHeight || 1];
    const unit = (this.camera.right - this.camera.left) / this.camera.zoom / w;
    this.camera.updateMatrixWorld();
    const onScreen = (v: THREE.Vector3) => {
      const p = v.clone().project(this.camera);
      return new THREE.Vector2((p.x * w) / 2, (p.y * h) / 2);
    };
    // The names of the leads, moved apart where the picture is so small that they would touch.
    const aside = new Map<THREE.Sprite, number>();
    const named = this.tags.filter((t) => !t.from).sort((a, b) => onScreen(a.at).x - onScreen(b.at).x);
    named.slice(1).forEach((t, i) => {
      const [one, other] = [onScreen(named[i].at), onScreen(t.at)];
      const short = (named[i].width + t.width) / 2 + 4 - (other.x - one.x);
      if (short <= 0 || Math.abs(other.y - one.y) > TAG_HEIGHT + 4) return;
      aside.set(named[i].sprite, (aside.get(named[i].sprite) ?? 0) - short / 2);
      aside.set(t.sprite, short / 2);
    });
    for (const { sprite, at, from, width } of this.tags) {
      const here = onScreen(at);
      // Not on a demo board, nor for a hole that is out of view.
      sprite.visible = !this.demo && Math.abs(here.x) < w / 2 && Math.abs(here.y) < h / 2;
      const off = new THREE.Vector2(aside.get(sprite) ?? 0, 0);
      if (from) {
        const way = here.clone().sub(onScreen(from));
        if (way.length() < 1) way.set(0, -1);
        way.normalize();
        off.copy(way).multiplyScalar(0.5 / unit + 3 + (Math.abs(way.x) * width + Math.abs(way.y) * TAG_HEIGHT) / 2);
      }
      const keepIn = (v: number, at0: number, room: number) => Math.max(-room, Math.min(room, at0 + v)) - at0;
      off.set(keepIn(off.x, here.x, w / 2 - width / 2 - 4), keepIn(off.y, here.y, h / 2 - TAG_HEIGHT / 2 - 4));
      // Further away it would come out smaller.
      const far = at.clone().applyMatrix4(this.camera.matrixWorldInverse).z / -LENS_AWAY;
      sprite.scale.set(width * unit * far, TAG_HEIGHT * unit * far, 1);
      sprite.center.set(0.5 - off.x / width, 0.5 - off.y / TAG_HEIGHT);
    }
  }

  // The letters of the rows are printed at the two ends of the board. Seen from above, close, with
  // only its middle in the picture, they stand at the left edge instead, each beside its row.
  private placeRowNames(): void {
    const { clientWidth: w, clientHeight: h } = this.host;
    const on = (x: number, z: number) => {
      const p = new THREE.Vector3(x, 0, z).project(this.camera);
      return { x: ((p.x + 1) / 2) * w, y: ((1 - p.y) / 2) * h };
    };
    const apart = on(0, 1).y - on(0, 0).y;
    const lettering = this.lettering;
    const wanted = !!lettering && this.view === 'top' && !this.demo && this.columns > 0 && apart > 14 && on(0.1, 0).x < 4 && on(this.columns + 0.9, 0).x > w - 4;
    if (!wanted && !this.rowNames) return;
    if (!this.rowNames && lettering) {
      this.rowNames = document.createElement('div');
      this.rowNames.className = 'row-names';
      this.rowNames.setAttribute('aria-hidden', 'true');
      for (const r of ALL_ROWS) this.rowNames.append(Object.assign(document.createElement('span'), { textContent: printedRow(r, lettering) }));
      this.host.append(this.rowNames);
    }
    if (!this.rowNames) return;
    this.rowNames.hidden = !wanted;
    if (wanted) ALL_ROWS.forEach((r, i) => ((this.rowNames!.children[i] as HTMLElement).style.top = `${on(0, rowY(r)).y}px`));
  }

  private draw(): void {
    this.placeTags();
    this.placeRowNames();
    this.renderer.render(this.scene, this.camera);
    this.kit.sweep();
  }

  // Runs only while something is moving, then stops: an idle page does no GPU work.
  private run = (): void => {
    this.frame = 0;
    if (!this.ready) return;
    const moving = this.advance(performance.now());
    this.draw();
    if (moving) this.requestRender();
  };

  private requestRender(): void {
    this.frame ||= requestAnimationFrame(this.run);
  }

  // A hole by the name the student's board prints for it, once they have said how it is lettered.
  private holeText(h: Hole): string | undefined {
    return this.lettering ? printedHole(h, this.lettering) : undefined;
  }

  private track<T extends { dispose(): void }>(thing: T): T {
    return this.kit.track(thing);
  }

  private clear(): void {
    for (const item of this.items.values()) this.scene.remove(item.group);
    this.items.clear();
    this.rings.clear();
    this.tags = [];
    this.tagMaterials.clear();
    this.boardPins.clear();
    this.litPins = [];
    this.pieces.clear();
    for (const obj of [...this.scene.children]) {
      if (obj.userData.board) this.scene.remove(obj);
    }
    this.kit.renew();
  }

  private netColours(placement: Placement): (net: string) => number {
    const signals = new Map<string, number>();
    return (net) => {
      const supply = placement.supplies.find((s) => s.net === net);
      if (supply) return supplyColour(supply.volts);
      if (!signals.has(net)) signals.set(net, SIGNAL_WIRES[signals.size % SIGNAL_WIRES.length]);
      return signals.get(net)!;
    };
  }

  private canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
    return this.kit.canvasTexture(w, h, draw);
  }

  private mat(color: number, opts: THREE.MeshPhysicalMaterialParameters = {}): THREE.MeshStandardMaterial {
    return this.kit.mat(color, opts);
  }

  private addItem(key: string, tip: Tip, build: (materials: THREE.MeshStandardMaterial[]) => THREE.Group): void {
    const materials: THREE.MeshStandardMaterial[] = [];
    const group = build(materials);
    // What puts the power on goes in piece by piece.
    if (key !== POWER) for (const [mesh, piece] of compact(this.kit, group)) this.pieces.set(mesh, piece);
    group.userData.key = key;
    group.userData.tip = tip;
    shadowed(group);
    this.items.set(key, { group, materials, moves: [dropping(group)] });
    this.scene.add(group);
  }

  // The leads of the supply and the USB cables, on the finished board. Each lead goes straight out
  // over the edge its rails are at, two side by side.
  // The leads come down into their holes; a plug slides into its socket, in line with it.
  private addPower(power: BuildStep['power']): void {
    this.powerTags = [];
    this.powerUsed = [];
    if (!power) return;
    const moves: Move[] = [];
    this.addItem(POWER, { title: 'Power', sub: '' }, (m) => {
      const g = new THREE.Group();
      const add = (model: { group: THREE.Group; mark: THREE.Vector3; far: THREE.Vector3 }, name: string, colour: number, sub: string) => {
        model.group.userData.tip = { title: name, sub, swatch: `#${colour.toString(16).padStart(6, '0')}` } satisfies Tip;
        g.add(model.group);
        this.powerTags.push({ name, colour, at: model.mark });
        this.powerUsed.push(model.far);
      };
      for (const { label, clip, volts, at } of power.leads) {
        const half = railHalf(at.rail);
        const hole = new THREE.Vector3(...this.routes.xzVec(at));
        this.powerUsed.push(hole);
        const colour = supplyColour(volts);
        const lead = supplyLead(this.kit, hole, half === 'top' ? 'far' : 'near', colour, m, { radius: WIRE_RADIUS, tip: WIRE_TIP, clip });
        moves.push(dropping(lead.group));
        add(lead, label, colour, `Into the ${half} ${at.rail.endsWith('+') ? 'red' : 'blue'} rail`);
      }
      // The batteries go down into their holders.
      for (const ref of power.batteries ?? []) {
        const b = this.besideBoard.get(ref)!;
        const { length, width } = outlineOf(b.package);
        const holder = b.package.board!.holds!.find((t) => t.shape === 'holder')!;
        const [body, plus] = ([['dark', {}], ['brass', { metalness: 0.35, roughness: 0.45 }]] as const).map(([tone, shine]) => {
          const material = this.mat(new THREE.Color(TONE[tone]).getHex(), shine);
          m.push(material);
          return material;
        });
        const cells = holderCells(this.kit, holder.across / 2.54, holder.high / 2.54, holder.deep! / 2.54, holder.count!, { body, plus }, holder.block);
        const at = new THREE.Vector3(b.lies.left + length / 2, TABLE + moduleLift(b.package), b.lies.top + width / 2);
        cells.position.copy(at);
        moves.push(dropping(cells));
        const top = at.clone().setY(at.y + holder.high / 2.54);
        add({ group: cells, mark: top, far: at }, ref, PLUS, 'Its batteries');
      }
      for (const ref of power.usb) {
        this.items.get(`ic:${ref}`)?.group.traverse((o) => {
          if (!o.userData.usb) return;
          o.updateWorldMatrix(true, false);
          const plug = usbPlug(this.kit, o.userData.usb, m);
          for (const thing of [plug.group, plug.mark, plug.far]) thing.applyMatrix4(o.matrixWorld);
          const away = new THREE.Vector3(-1, 0, 0).transformDirection(o.matrixWorld).multiplyScalar(PLUG_AWAY);
          moves.push({ thing: plug.group, rest: plug.group.position.clone(), away });
          add(plug, 'USB', ACCENT, `To ${ref}`);
        });
      }
      return g;
    });
    Object.assign(this.items.get(POWER)!, { moves, ...(power.usb.length ? { ms: PLUG_MS } : {}) });
  }

  private buildBoard(placement: Placement): void {
    this.board = placement.board;
    this.columns = placement.board.columns;
    this.plate = buildBreadboard(this.kit, this.board, this.rails, this.lettering);
    this.plate.group.userData.board = true;
    this.scene.add(this.plate.group);
    this.bench.shade(BOARD_LEFT, this.columns + 1.6, BOARD_TOP, BOARD_BOTTOM);
  }

  private buildIc(ic: PlacedIc, materials: THREE.MeshStandardMaterial[]): THREE.Group {
    const pins = new Map(ic.pins.map((p) => [p.number, p]));
    const pack = ic.package.type;
    if (isDevice(pack)) {
      const feet = ic.pins.map((p) => ({ number: p.number, name: p.name, col: p.hole.col, z: rowY(p.hole.row) }));
      return buildDevice(this.kit, { pack, marking: ic.part, value: ic.value, legs: feet }, materials, plainLegs(this.kit, materials), (mesh, leg) => {
        mesh.userData.tip = { title: pack === 'NANO' || pack === 'PICO' || pack === 'BREAKOUT40' ? `Pin ${leg.number} · ${leg.name}` : `Leg ${leg.name}`, sub: `${ic.ref}, ${ic.part}`, swatch: '#b8bcc2' } satisfies Tip;
      });
    }
    const legs = ic.pins.map((p) => ({ number: p.number, col: p.hole.col, z: rowY(p.hole.row) }));
    const build = pack === 'SOIC' ? buildAdapter : buildChip;
    return build(this.kit, { marking: ic.part, startCol: ic.startCol, legs }, materials, plainLegs(this.kit, materials), (mesh, leg) => {
      const tip: Tip = { title: `Pin ${leg.number} · ${pins.get(leg.number)!.name}`, sub: `${ic.ref}, ${ic.part}`, swatch: '#b8bcc2' };
      mesh.userData.tip = tip;
    });
  }

  // A board on the table beside the breadboard. The outer group stays at the origin, for the drop
  // animation; the board inside it is moved to its place.
  private buildBeside(b: PlacedBoard, materials: THREE.MeshStandardMaterial[]): THREE.Group {
    const g = new THREE.Group();
    const { type } = b.package;
    const { left, top } = b.lies;
    const tip = (mesh: THREE.Object3D, pin: { number: number; name: string }) => {
      const socket = b.pins.find((p) => p.number === pin.number)!.socket;
      mesh.userData.tip = { title: pinLabelled(socket.kind === 'socket' ? socket.mark : '').replace('p', 'P'), sub: `${b.ref}, ${b.part}`, swatch: '#b8bcc2' } satisfies Tip;
      // The inside of a socket's hole stays dark when the socket turns purple.
      if (!(mesh instanceof THREE.Mesh) || (mesh.material as THREE.Material).side === THREE.BackSide) return;
      const key = `${b.ref}.${pin.name}`;
      this.boardPins.set(key, [...(this.boardPins.get(key) ?? []), mesh]);
    };
    if (ringsOn(type) || femaleHeaders(type)) {
      const board = ringsOn(type) ? buildMicrobit(this.kit, b.pins, materials, plainLegs(this.kit, materials), tip) : buildArduino(this.kit, type, b.pins, materials, plainLegs(this.kit, materials), tip);
      board.position.set(left, BESIDE_Y, top);
      g.add(board);
      return g;
    }
    if (type === 'MODULE') {
      const below = b.lies.side === 'below';
      const pins = b.pins.map((p) => ({ number: p.number, name: p.name, mark: p.socket.mark }));
      const module = buildModule(this.kit, b.package, pins, materials, plainLegs(this.kit, materials), tip, undefined, below, this.onColumns.has(b.ref));
      const { length, width } = outlineOf(b.package);
      // Below the breadboard it is turned round, its pins towards it.
      module.position.set(left + (below ? length : 0), TABLE + moduleLift(b.package), top + (below ? width : 0));
      if (below) module.rotation.y = Math.PI;
      this.showLabels(module);
      g.add(module);
      return g;
    }
    // The right way up, standing on its pins.
    const board = type === 'HAT40' ? buildHeader40(this.kit, b.pins, materials, plainLegs(this.kit, materials), tip) : buildEsp32(this.kit, type, b.pins, materials, plainLegs(this.kit, materials), tip);
    board.position.set(left, TABLE, top);
    g.add(board);
    return g;
  }

  private buildPart(part: PlacedPart, materials: THREE.MeshStandardMaterial[]): THREE.Group {
    const legs = part.legs.map((l) => {
      const [x, z] = this.routes.xz(l.hole);
      return { pin: l.pin, x, z };
    });
    return buildPart(this.kit, { kind: part.kind, value: part.value, legs }, materials, plainLegs(this.kit, materials));
  }

  // The plug of a part in its socket: white, as wide as its contacts, square to them.
  private buildPlug(d: PlacedDirect, materials: THREE.MeshStandardMaterial[]): THREE.Group {
    const ends = d.joins.map((j) => this.routes.pinAt(j.to, true)!);
    if (this.onColumns.has(d.joins[0].from.ref)) {
      // A servo's, black, standing on its row of pins.
      const black = this.mat(new THREE.Color(TONE.dark).getHex(), { roughness: 0.7 });
      materials.push(black);
      const shell = servoPlug(this.kit, black);
      shell.position.copy(ends[1].root).setY(ends[1].root.y - SERVO_PLUG);
      if (Math.abs(ends[0].root.x - ends[2].root.x) < 0.5) shell.rotation.y = Math.PI / 2;
      return shell;
    }
    const white = this.mat(new THREE.Color(TONE.white).getHex(), { roughness: 0.5 });
    materials.push(white);
    const plug = plugBody(this.kit, ends.length, white);
    const middle = ends.reduce((sum, e) => sum.add(e.root), new THREE.Vector3()).divideScalar(ends.length);
    plug.position.copy(middle).addScaledVector(ends[0].out, -1.2);
    plug.rotation.y = Math.atan2(ends[0].out.x, ends[0].out.z);
    return plug;
  }

  private buildJumper(w: WireShape, color: number, materials: THREE.MeshStandardMaterial[]): THREE.Group {
    const g = new THREE.Group();
    const wireMat = this.mat(color, { roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.25 });
    materials.push(wireMat);
    if (w.flat) {
      // Down into the hole at both ends, insulated all the way to the board.
      const into = (p: THREE.Vector3) => p.clone().setY(-0.05);
      g.add(wire(this.kit, [into(w.points[0]), ...w.points, into(w.points[w.points.length - 1])], wireMat, { radius: WIRE_RADIUS, bend: 0.3 }));
      return g;
    }
    const tipMat = this.mat(0xdfe3ea, { metalness: 0.5, roughness: 0.5 });
    materials.push(tipMat);
    if (w.limp) {
      // It goes on from the end of the part's own, a hair thicker than that, so that the two are one wire.
      g.add(arch(this.kit, w.points, LIMP_RADIUS + 0.003, wireMat, [w.limp[0].clone().negate(), w.limp[1].clone().negate()]));
      // Bare only at its far end, down in its hole or in the terminal.
      if (w.bare) g.add(wire(this.kit, [w.b.clone().addScaledVector(w.limp[1], -w.bare), w.b.clone().addScaledVector(w.limp[1], 0.02)], tipMat, { radius: 0.075 }));
      return g;
    }
    g.add(arch(this.kit, w.springy ? springPath(w.points) : w.points, WIRE_RADIUS, wireMat));
    // On the breadboard's own wires, a moulded sleeve in a deeper shade where each end goes in.
    if (!w.springy) {
      const sleeve = this.mat(new THREE.Color(color).multiplyScalar(0.62).getHex(), { roughness: 0.5 });
      materials.push(sleeve);
      for (const points of [w.points, [...w.points].reverse()]) g.add(collar(this.kit, points, Math.min(COLLAR.high, (w.h - WIRE_TIP) * 0.55), COLLAR.radius, sleeve));
    }
    // The black plastic ends of a wire to a board beside the breadboard: a female end above the
    // board, on the pin that goes up into it, and a male end above the hole of the breadboard or
    // the socket of an Uno that its own metal pin goes down into. The wire goes in at the top.
    const plastic = this.mat(END_PLASTIC, { roughness: 0.7 });
    plastic.userData.endPlastic = true;
    materials.push(plastic);
    const { lift, high, wide } = WIRE_END;
    const up = new THREE.Vector3(0, 1, 0);
    for (const p of [w.pinA, w.pinB, w.maleA && { root: w.maleA, out: up }, w.maleB && { root: w.maleB, out: up }] as (PinAt | undefined)[]) {
      if (!p || p.bare) continue;
      if ('clip' in p && p.clip) {
        g.add(crocodileClip(this.kit, p, wireMat, tipMat));
        continue;
      }
      const shell = new THREE.Mesh(this.track(new RoundedBoxGeometry(wide, high, wide, 2, 0.06)), plastic);
      shell.quaternion.setFromUnitVectors(up, p.out);
      shell.position.copy(along(p, lift + high / 2));
      g.add(shell);
    }
    // Into a screw terminal or the contact of a wire, the metal pin goes from its side.
    for (const p of [w.pinA, w.pinB]) {
      if (p?.into) g.add(wire(this.kit, [along(p, -0.3), along(p, lift + 0.05)], tipMat, { radius: WIRE_END.pin }));
    }
    for (const p of [w.maleA, w.maleB]) {
      if (p) g.add(wire(this.kit, [p.clone().setY(p.y - 0.3), p.clone().setY(p.y + lift + 0.05)], tipMat, { radius: WIRE_END.pin }));
    }
    // Stripped metal ends going into the holes, on the breadboard's own wires; into a black
    // plastic end, the wire itself, round its bend if that lies on its side.
    for (const [p, plain, pin] of [[w.a, !w.pinA && !w.maleA, w.pinA], [w.b, !w.pinB && !w.maleB, w.pinB]] as const) {
      const [from, to] = [p.clone().setY(p.y - 0.05), p.clone().setY(p.y + WIRE_TIP)];
      if (pin && onItsSide(pin)) {
        g.add(wire(this.kit, endBend(pin, p), wireMat, { radius: WIRE_RADIUS, bend: WIRE_BEND }));
        continue;
      }
      g.add(plain ? wire(this.kit, [from, to], tipMat, { radius: 0.075 }) : wire(this.kit, [from, to], wireMat, { radius: WIRE_RADIUS }));
    }
    return g;
  }
}
