// The 3D BBC micro:bit V2, for the table beside the breadboard and for the parts page: lying with its lights
// up and its gold edge to the right. Sizes from the assembly drawing in the maker's documentation, its rings
// where core/src/beside.ts puts them. Built in the board's own frame, as the Uno is (uno.ts): x = u from
// its USB end towards the gold edge, z = v across it, y up from the underside of the board. Its logo is
// left out: only the gold oval to touch is drawn.

import * as THREE from 'three';
import { markOf, OUTLINE, socketAt } from '../../../core/src/beside.ts';
import { BLACK_BOARD, BOARD_THICK, GOLD, PRINT, printedBoard, TIN } from './board-look.ts';
import type { ModelKit } from './kit.ts';
import type { LegMaterial } from './legs.ts';
import type { UnoPin } from './uno.ts';

// A button's knob, the tallest part of the front.
export const MICROBIT_TOP = BOARD_THICK + 1.5;

const { length: LONG, width: WIDE } = OUTLINE.MICROBIT;
const HOLE = 2 / 2.54;
const PAD = 1.42;
// The lights: five rows of five, 4 mm apart, and the two buttons and the oval, by u and v.
const STEP = 4 / 2.54;
const LIGHTS = { u: 8.64, v: 10.15 };
const BUTTONS = [18.04, 2.3];
const BUTTON_U = 8.28;
const OVAL = { u: 3.15, v: 10.15, along: 1.05, across: 1.75 };

export function buildMicrobit(kit: ModelKit, pins: UnoPin[], materials: THREE.MeshStandardMaterial[], legMaterial: LegMaterial, mark: (mesh: THREE.Object3D, pin: UnoPin) => void = () => {}): THREE.Group {
  const g = new THREE.Group();
  const mat = (color: number, opts: THREE.MeshStandardMaterialParameters = {}) => {
    const m = kit.mat(color, opts);
    materials.push(m);
    return m;
  };
  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(kit.track(new THREE.BoxGeometry(w, h, d)), m);
    mesh.position.set(x, y + h / 2, z);
    g.add(mesh);
    return mesh;
  };

  const r = 1.2;
  const outline = new THREE.Shape();
  outline.moveTo(r, 0);
  outline.lineTo(LONG, 0);
  outline.lineTo(LONG, WIDE);
  outline.lineTo(r, WIDE);
  outline.absarc(r, WIDE - r, r, Math.PI / 2, Math.PI, false);
  outline.lineTo(0, r);
  outline.absarc(r, r, r, Math.PI, (3 * Math.PI) / 2, false);
  for (const p of pins) {
    const { u, v } = socketAt('MICROBIT', p.number);
    const hole = new THREE.Path();
    hole.absarc(u, v, HOLE, 0, Math.PI * 2, true);
    outline.holes.push(hole);
  }

  const px = 64;
  const board = printedBoard(kit, outline, { length: LONG, width: WIDE, thick: BOARD_THICK, px, segments: 32 }, (ctx, ink) => {
    ctx.fillStyle = ink(BLACK_BOARD);
    ctx.fillRect(0, 0, LONG * px, WIDE * px);
    // The gold edge: a pad round each ring, and the narrow strips between them.
    ctx.fillStyle = ink(GOLD);
    const start = socketAt('MICROBIT', 1).u - PAD;
    const rings = pins.map((p) => socketAt('MICROBIT', p.number).v).sort((a, b) => a - b);
    for (const v of rings) {
      ctx.beginPath();
      ctx.arc((start + PAD) * px, v * px, PAD * px, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect((start + PAD) * px, (v - PAD) * px, LONG * px, 2 * PAD * px);
    }
    for (const [i, v] of rings.slice(1).entries()) {
      const [from, to] = [rings[i] + PAD, v - PAD];
      for (let at = from + 0.12; at + 0.3 < to; at += 0.5) ctx.fillRect((LONG - 2.6) * px, at * px, 0.34 * px, 2.6 * px);
    }
    ctx.beginPath();
    ctx.ellipse(OVAL.u * px, OVAL.v * px, OVAL.along * px, OVAL.across * px, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = ink(BLACK_BOARD);
    ctx.beginPath();
    ctx.ellipse(OVAL.u * px, OVAL.v * px, (OVAL.along - 0.4) * px, (OVAL.across - 0.4) * px, 0, 0, Math.PI * 2);
    ctx.fill();
    // The names stand up along the board, as they read with the gold edge down.
    ctx.fillStyle = ink(PRINT);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const written = (text: string, u: number, v: number, size: number) => {
      ctx.save();
      ctx.translate(u * px, v * px);
      ctx.rotate(-Math.PI / 2);
      ctx.font = `700 ${Math.round(size * px)}px system-ui, sans-serif`;
      ctx.fillText(text, 0, 0);
      ctx.restore();
    };
    for (const p of pins) {
      const { u, v } = socketAt('MICROBIT', p.number);
      written(markOf('MICROBIT', p), u - PAD - 0.6, v, 0.85);
    }
    written('A', BUTTON_U + 2.2, BUTTONS[0], 0.9);
    written('B', BUTTON_U + 2.2, BUTTONS[1], 0.9);
  }, mat(0xffffff, { roughness: 0.55 }), mat(0x1c1b30, { roughness: 0.6 }));
  board.position.y = BOARD_THICK;
  g.add(board);

  // The rings themselves, lined with metal, which a clip bites round.
  const ring = kit.track(new THREE.RingGeometry(HOLE, HOLE + 0.34, 40));
  const lining = kit.track(new THREE.CylinderGeometry(HOLE, HOLE, BOARD_THICK, 40, 1, true));
  for (const p of pins) {
    const { u, v } = socketAt('MICROBIT', p.number);
    const material = legMaterial(p.number);
    const face = new THREE.Mesh(ring, material);
    face.rotation.x = -Math.PI / 2;
    face.position.set(u, BOARD_THICK + 0.006, v);
    const wall = new THREE.Mesh(lining, mat(0xd8ab45, { roughness: 0.4, metalness: 0.3, side: THREE.DoubleSide }));
    wall.position.set(u, BOARD_THICK / 2, v);
    g.add(face, wall);
    mark(face, p);
    mark(wall, p);
  }

  const light = mat(0xe9e3e0, { roughness: 0.4 });
  for (let row = -2; row <= 2; row++) {
    for (let col = -2; col <= 2; col++) box(0.75, 0.24, 0.36, light, LIGHTS.u + row * STEP, BOARD_THICK, LIGHTS.v + col * STEP);
  }
  const tin = mat(TIN.color, TIN);
  const black = mat(0x16181f, { roughness: 0.7 });
  const knob = kit.track(new THREE.CylinderGeometry(0.68, 0.68, 0.5, 28));
  for (const v of BUTTONS) {
    box(2.36, 1, 2.36, tin, BUTTON_U, BOARD_THICK, v);
    const top = new THREE.Mesh(knob, black);
    top.position.set(BUTTON_U, MICROBIT_TOP - 0.25, v);
    g.add(top);
  }
  // What is on its back shows only at the end away from the rings: the USB socket and the battery's.
  box(2.2, 0.58, 3, tin, 1.1 - OUTLINE.MICROBIT.usb, -0.58, WIDE / 2);
  box(2.4, 0.58, 3.1, mat(0xf0efe9, { roughness: 0.6 }), 1.3, -0.58, 3);
  return g;
}
