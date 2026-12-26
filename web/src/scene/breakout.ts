// The breakout board of a Raspberry Pi's 40-pin header, in the breadboard: a T with its stem across the
// channel, its connector past the left end of the breadboard with the ribbon cable in it, and two arms over
// the rails. Drawn after CanaKit's photos of it. The stem is 15.24 mm between its rows (core/src/packages.ts);
// the rest is measured on the photos against that. Its maker's name is left out.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { railY } from '../../../core/src/board.ts';
import type { RailName } from '../../../core/src/board.ts';
import { BOARD_THICK } from './board-look.ts';
import type { Device, DeviceLeg } from './device.ts';
import type { ModelKit } from './kit.ts';
import type { HousingMaterial, LegMaterial } from './legs.ts';

// How high its underside stands, on the plastic of its pins.
const LIFT = 1.5;
const PLASTIC = 0x14161d;
// What it prints by each pin, in the order of the header.
const PRINTED = '3V3 5V SDA 5V SCL GND 4 TXD GND RXD 17 18 27 GND 22 23 3V3 24 MOSI GND MISO 25 SCLK CE0 GND CE1 SD SC 5 GND 6 12 13 GND 19 16 26 20 GND 21'.split(' ');
// From the first column: where the head of the T starts and ends, and how far the arms reach.
const HEAD = { from: -7.4, to: -1.6 };
const ARM = 2.2;
// The connector: two rows of twenty pins in a frame, 58 x 9 mm.
const CONNECTOR = { x: -5.3, wide: 3.5, long: 22.8, high: 3.4 };
const RAILS_BLUE_RED = { top: 'blue-red', bottom: 'blue-red' } as const;

export function buildBreakout(
  kit: ModelKit,
  device: Device,
  materials: THREE.MeshStandardMaterial[],
  legMaterial: LegMaterial,
  mark: (mesh: THREE.Object3D, leg: DeviceLeg) => void = () => {},
  housing?: HousingMaterial,
): THREE.Group {
  const g = new THREE.Group();
  const mat = (color: number, opts: THREE.MeshStandardMaterialParameters = {}) => {
    const m = kit.mat(color, opts);
    materials.push(m);
    return m;
  };
  const foot = -(device.drop ?? 0.4);
  const zs = device.legs.map((l) => l.z);
  const [far, near] = [Math.min(...zs), Math.max(...zs)];
  const first = Math.min(...device.legs.map((l) => l.col));
  const mid = (far + near) / 2;
  // The rows it is in are c and g, whose middle is that of the breadboard but for one half.
  const railAt = (rail: RailName) => railY(rail, RAILS_BLUE_RED) - 5 + mid;
  const half = CONNECTOR.long / 2 + 0.3;
  const top = LIFT + BOARD_THICK;

  // Its outline, x along the breadboard and y across it.
  const [x0, x1, x2, x3] = [first + HEAD.from, first + HEAD.to, first + ARM, first + 19.65];
  const [armFar, armNear] = [
    [railAt('top-') - 0.75, railAt('top+') + 0.75],
    [railAt('bottom-') - 0.75, railAt('bottom+') + 0.75],
  ];
  const [headFar, headNear] = [Math.min(mid - half, armFar[0]), Math.max(mid + half, armNear[1])];
  const corners: [number, number][] = [
    [x0, headFar], [x1, headFar], [x1, armFar[0]], [x2, armFar[0]], [x2, armFar[1]], [x1, armFar[1]],
    [x1, far - 0.62], [x3, far - 0.62], [x3, near + 0.62], [x1, near + 0.62],
    [x1, armNear[0]], [x2, armNear[0]], [x2, armNear[1]], [x1, armNear[1]], [x1, headNear], [x0, headNear],
  ];
  const outline = new THREE.Shape(corners.map(([x, y]) => new THREE.Vector2(x, y)));
  const board = new THREE.Mesh(kit.track(new THREE.ExtrudeGeometry(outline, { depth: BOARD_THICK, bevelEnabled: false })), mat(0x20222c, { roughness: 0.55 }));
  board.rotation.x = Math.PI / 2;
  board.position.y = top;
  g.add(board);

  // The print: names by the pins on the stem, and what the arms carry.
  const px = 84;
  const [left, back] = [x1, headFar];
  const [long, deep] = [x3 - x1, headNear - headFar];
  const print = kit.canvasTexture(
    Math.round(long * px),
    Math.round(deep * px),
    (ctx, ink) => {
      const text = (words: string, x: number, z: number, size: number, turned = false, align: CanvasTextAlign = 'center') => {
        ctx.save();
        ctx.translate((x - left) * px, (z - back) * px);
        if (turned) ctx.rotate(-Math.PI / 2);
        ctx.font = `700 ${Math.round(size * px)}px system-ui, sans-serif`;
        ctx.textAlign = align;
        ctx.fillText(words, 0, 0);
        ctx.restore();
      };
      ctx.clearRect(0, 0, long * px, deep * px);
      ctx.textBaseline = 'middle';
      for (const l of device.legs) {
        ctx.fillStyle = ink('#f0c65a');
        ctx.beginPath();
        ctx.arc((l.col - left) * px, (l.z - back) * px, 0.36 * px, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = ink('#f4f6f7');
        const name = PRINTED[l.number - 1];
        text(name, l.col, l.z + (l.z === far ? 0.55 : -0.55), name.length > 3 ? 0.66 : 0.74, true, l.z === far ? 'right' : 'left');
      }
      for (const [volts, arm, plus, minus] of [['5V', armFar, 'top+', 'top-'], ['3V3', armNear, 'bottom+', 'bottom-']] as const) {
        ctx.fillStyle = ink('#f4f6f7');
        text(volts, first - 0.75, (arm[0] + arm[1]) / 2, 0.95, true);
        text('+', first + 0.35, railAt(plus), 1);
        text('\u2212', first + 0.35, railAt(minus), 1);
      }
    },
    { linear: true },
  );
  // Where nothing is printed it is cut out, so that it hides no hole beside the stem.
  const face = new THREE.Mesh(kit.track(new THREE.PlaneGeometry(long, deep)), mat(0xffffff, { map: print, roughness: 0.55, alphaTest: 0.35 }));
  face.rotation.x = -Math.PI / 2;
  face.position.set(left + long / 2, top + 0.006, back + deep / 2);
  g.add(face);

  // Its pins, each in a block of plastic under the board, as under a Pico.
  const plastic = mat(PLASTIC, { roughness: 0.8 });
  const tin = mat(0xdfe3ea, { metalness: 0.35, roughness: 0.4 });
  const high = 0.45;
  const block = kit.track(new RoundedBoxGeometry(0.94, high, 0.94, 2, 0.08));
  const tall = top + 0.18 - foot;
  const pin = kit.track(new THREE.BoxGeometry(0.25, tall, 0.25));
  const at = (mesh: THREE.Mesh, x: number, y: number, z: number, leg?: DeviceLeg) => {
    mesh.position.set(x, y, z);
    if (leg) mark(mesh, leg);
    g.add(mesh);
  };
  for (const l of device.legs) {
    at(new THREE.Mesh(block, housing?.(l.number, PLASTIC) ?? plastic), l.col, LIFT - high / 2, l.z, l);
    at(new THREE.Mesh(pin, legMaterial(l.number)), l.col, foot + tall / 2, l.z, l);
  }
  for (const rail of ['top+', 'top-', 'bottom+', 'bottom-'] as const) {
    at(new THREE.Mesh(block, plastic), first + 1.3, LIFT - high / 2, railAt(rail));
    at(new THREE.Mesh(pin, tin), first + 1.3, foot + tall / 2, railAt(rail));
  }

  // The connector with the cable's plug in it, and the cable, which goes off to the left and down to the table.
  const cx = first + CONNECTOR.x;
  at(new THREE.Mesh(kit.track(new THREE.BoxGeometry(CONNECTOR.wide, CONNECTOR.high, CONNECTOR.long)), plastic), cx, top + CONNECTOR.high / 2, mid);
  at(new THREE.Mesh(kit.track(new RoundedBoxGeometry(2.4, 2.2, 21.4, 2, 0.12)), mat(0x23262f, { roughness: 0.7 })), cx, top + CONNECTOR.high + 0.7, mid);
  const wide = 40 * 0.5;
  const side = new THREE.Shape();
  const start = top + CONNECTOR.high + 1;
  const thick = 0.32;
  // Seen from the near side: out of the plug, over a bend and down.
  side.moveTo(0, start);
  side.bezierCurveTo(-3.2, start + 0.6, -4.2, start - 1.6, -6.4, start - 4.4);
  side.lineTo(-6.4 - thick, start - 4.2);
  side.bezierCurveTo(-4.5, start - 1.2, -3.4, start + 0.6 + thick, 0, start + thick);
  side.closePath();
  const lane = kit.track(new THREE.ExtrudeGeometry(side, { depth: wide / 40 - 0.05, bevelEnabled: false, curveSegments: 16 }));
  const grey = mat(0xc9ccd3, { roughness: 0.6 });
  const red = mat(0xd9434b, { roughness: 0.6 });
  // The wire of pin 1 has the red line, at the far side.
  for (let i = 0; i < 40; i++) at(new THREE.Mesh(lane, i ? grey : red), cx - 0.6, 0, mid - wide / 2 + (i * wide) / 40);
  return g;
}
