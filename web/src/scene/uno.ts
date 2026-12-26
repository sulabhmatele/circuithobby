// The 3D Arduino Uno and Mega, for the table beside the breadboard and for the parts page. The Uno's sizes from its
// user manual A000066: the outline on page 11, the parts on the pinout image on page 9, the header
// sockets where core/src/beside.ts puts them. Built in the board's own frame: x = u along the
// board from its USB end, z = v across it from the edge with the digital header, y up from the
// underside of the board.
//
// Every socket shows on its own, a block with a square hole down it and the contact inside, and
// its name is printed beside it as on the board: a wire's step says which socket, and here it
// can be found. Its underside has no printing.
//
// The Mega is an Uno made longer: the same at its USB end. The rest is from its manual A000067, the
// outline drawing and the pinout image.

import * as THREE from 'three';
import { markOf, OUTLINE, socketAt } from '../../../core/src/beside.ts';
import { PACKAGES } from '../../../core/src/packages.ts';
import { BOARD_THICK as UNO_THICK, canTop, CHIP as CHIP_BLACK, CHIP_PRINT, crystalCan, GOLD, printedBoard, SMALL, TIN } from './board-look.ts';
import type { ModelKit } from './kit.ts';
import type { HousingMaterial, LegMaterial } from './legs.ts';
import { usbSocket } from './usb.ts';

// Female headers 8.5 mm tall.
const UNO_HEADER = 3.35;
// How high the top of a header socket is above the underside of the board.
export const UNO_SOCKET_TOP = UNO_THICK + UNO_HEADER;
// The tallest part, the USB socket, above the underside.
export const UNO_TOP = UNO_THICK + 4.3;

const PLASTIC = 0x16181f;

export interface UnoPin {
  number: number;
  name: string;
}

type Arduino = 'UNO' | 'MEGA';
type Points = [number, number][];
type Words = readonly (readonly [string, number, number])[];
interface Layout {
  corners: Points;
  holes: Points;
  // First and last pin number of each header, all in one row.
  headers: Points;
  pwm: Set<string>;
  name: { text: string; at: [number, number] };
  // The names of the headers, and those of the lamps.
  titles: Words;
  lampNames: Words;
  lamps: Points;
  // The chip that turns USB into serial, and its crystal.
  usbChip: [number, number];
  crystal: [number, number];
  // The six pins to program a chip by, and the middle and the size of the block they stand in.
  icsp: { at: Points; base: [number, number, number, number] }[];
}
const LAYOUT: Record<Arduino, Layout> = {
  UNO: {
    corners: [[0, 0], [25.5, 0], [26.2, 0.7], [26.2, 4.6], [27, 5.4], [27, 20.2], [26.2, 21], [0, 21]],
    holes: [[6, 1], [5.5, 20], [26, 7], [26, 18]],
    headers: [[1, 8], [9, 14], [15, 22], [23, 32]],
    pwm: new Set(['D3', 'D5', 'D6', 'D9', 'D10', 'D11']),
    name: { text: 'UNO', at: [21, 9.4] },
    titles: [['DIGITAL (PWM~)', 17.5, 4.6], ['POWER', 14.5, 16.55], ['ANALOG IN', 22.5, 16.55]],
    lampNames: [['L', 11.3, 5.5], ['TX', 11.3, 6.6], ['RX', 11.3, 7.7], ['ON', 22.6, 5.3]],
    lamps: [[10.7, 5.5], [10.7, 6.6], [10.7, 7.7], [23.7, 6.3]],
    usbChip: [7.8, 7.35],
    crystal: [7.8, 10.65],
    icsp: [{ at: [[25, 9], [25, 10], [25, 11], [26, 9], [26, 10], [26, 11]], base: [25.5, 10, 2, 3] }],
  },
  MEGA: {
    corners: [[0, 0], [39, 0], [39, 5], [40, 6], [40, 19.4], [39, 20.5], [39, 21], [0, 21]],
    holes: [[6.04, 1], [5.54, 19.96], [26.04, 7], [26.04, 18], [35.5, 1], [38.04, 20]],
    headers: [[1, 8], [9, 16], [17, 24], [25, 34], [35, 42], [43, 50], [51, 68], [69, 86]],
    pwm: new Set(),
    name: { text: 'MEGA 2560', at: [28.4, 13.4] },
    titles: [['PWM', 17.5, 4.6], ['COMMUNICATION', 30.5, 4.6], ['POWER', 14.5, 16.55], ['ANALOG IN', 29, 16.55]],
    lampNames: [['L', 11.7, 4.4], ['TX', 11.7, 6.6], ['RX', 11.7, 7.7], ['ON', 28.8, 6.5]],
    lamps: [[11.04, 4.4], [11.04, 6.6], [11.04, 7.7], [30.3, 6.5]],
    usbChip: [8.4, 7.35],
    crystal: [7.3, 10.8],
    icsp: [
      { at: [[25.15, 9], [25.15, 10], [25.15, 11], [26.15, 9], [26.15, 10], [26.15, 11]], base: [25.65, 10, 2, 3] },
      { at: [[6.2, 2.3], [7.2, 2.3], [8.2, 2.3], [6.2, 3.3], [7.2, 3.3], [8.2, 3.3]], base: [7.2, 2.8, 3, 2] },
    ],
  },
};

// The ATmega328P in its socket, its notch away from the USB end, clear of the printing by the
// headers.
const CHIP = { u: 18.1, v: 13.9, length: 14.2, width: 2.6 };
// The Mega's ATmega2560 is a flat square one, 14 mm across, with 25 legs on each side.
const MEGA_CHIP = { u: 20, v: 9.8, size: 5.5 };

export function buildArduino(
  kit: ModelKit,
  type: Arduino,
  pins: UnoPin[],
  materials: THREE.MeshStandardMaterial[],
  legMaterial: LegMaterial,
  mark: (mesh: THREE.Object3D, pin: UnoPin) => void = () => {},
  housing?: HousingMaterial,
): THREE.Group {
  const g = new THREE.Group();
  const { length, width } = OUTLINE[type];
  const layout = LAYOUT[type];
  const named = new Map(pins.map((p) => [p.number, p]));

  const mat = (color: number, opts: THREE.MeshStandardMaterialParameters = {}) => {
    const m = kit.mat(color, opts);
    materials.push(m);
    return m;
  };
  const box = (w: number, h: number, d: number, m: THREE.Material | THREE.Material[], x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(kit.track(new THREE.BoxGeometry(w, h, d)), m);
    mesh.position.set(x, y + h / 2, z);
    g.add(mesh);
    return mesh;
  };
  // A flat piece lying on a surface at height y.
  const flat = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    g.add(mesh);
    return mesh;
  };

  const top = UNO_THICK;
  const tin = mat(TIN.color, TIN);
  const plastic = mat(PLASTIC, { roughness: 0.8 });
  const black = mat(0x050506, { roughness: 1 });
  const chipMat = mat(CHIP_BLACK, { roughness: 0.7 });

  // The board, its outline cut at the far end as on the drawing, with its print on top.
  const outline = new THREE.Shape();
  layout.corners.forEach(([u, v], i) => (i ? outline.lineTo(u, v) : outline.moveTo(u, v)));
  // Mounting holes, 3.2 mm across.
  for (const [u, v] of layout.holes) {
    const hole = new THREE.Path();
    hole.absarc(u, v, 0.63, 0, Math.PI * 2, true);
    outline.holes.push(hole);
  }
  const px = 64;
  const pcb = printedBoard(kit, outline, { length, width, thick: UNO_THICK, px, segments: 24 }, (ctx, ink) => {
    const at = (u: number, v: number) => [u * px, v * px] as const;
    ctx.fillStyle = ink('#128a96');
    ctx.fillRect(0, 0, length * px, width * px);
    // A ring of gold round each mounting hole.
    ctx.fillStyle = ink(GOLD);
    for (const [u, v] of layout.holes) {
      ctx.beginPath();
      ctx.arc(...at(u, v), 0.82 * px, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = ctx.fillStyle = ink('#f4f6f7');
    // A white frame round each header.
    ctx.lineWidth = 0.07 * px;
    for (const [first, last] of layout.headers) {
      const a = socketAt(type, first);
      const b = socketAt(type, last);
      ctx.strokeRect((Math.min(a.u, b.u) - 0.66) * px, (Math.min(a.v, b.v) - 0.66) * px, (Math.abs(a.u - b.u) + 1.32) * px, (Math.abs(a.v - b.v) + 1.32) * px);
    }
    // And round the chip.
    if (type === 'UNO') ctx.strokeRect((CHIP.u - 7.9) * px, (CHIP.v - 2) * px, 15.8 * px, 4 * px);
    // Each socket's mark beside it, turned to read up the board as on the real one.
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.round(px * 0.58)}px system-ui, sans-serif`;
    for (const p of pins) {
      if (p.name === 'NC') continue;
      // The double header's names stand in one column inside it, both of a row: 22 23.
      if (type === 'MEGA' && p.number > 68) continue;
      const { u, v } = socketAt(type, p.number);
      const text = (layout.pwm.has(p.name) ? '~' : '') + (p.name === 'VIN' ? 'Vin' : markOf(type, p));
      if (type === 'MEGA' && p.number > 50) {
        const outer = named.get(p.number + 18);
        ctx.textAlign = 'right';
        ctx.fillText(/^D/.test(p.name) && outer ? `${markOf(type, p)} ${markOf(type, outer)}` : markOf(type, p), ...at(u - 0.9, v));
        continue;
      }
      const digital = v < width / 2;
      ctx.save();
      ctx.translate(...at(u, v));
      ctx.rotate(-Math.PI / 2);
      ctx.textAlign = digital ? 'right' : 'left';
      ctx.fillText(text, digital ? -0.9 * px : 0.9 * px, 0);
      ctx.restore();
    }
    ctx.textAlign = 'center';
    ctx.font = `700 ${Math.round(px * 0.62)}px system-ui, sans-serif`;
    for (const [text, u, v] of layout.titles) ctx.fillText(text, ...at(u, v));
    ctx.font = `800 ${Math.round(px * 1.7)}px system-ui, sans-serif`;
    ctx.fillText(layout.name.text, ...at(...layout.name.at));
    ctx.textAlign = 'left';
    ctx.font = `700 ${Math.round(px * 0.55)}px system-ui, sans-serif`;
    for (const [text, u, v] of layout.lampNames) ctx.fillText(text, ...at(u, v));
  }, mat(0xffffff, { roughness: 0.55 }), mat(0x0c6470, { roughness: 0.6 }));
  pcb.position.y = UNO_THICK;
  g.add(pcb);
  // The underside: the board's colour with a ring of gold round each mounting hole, and no
  // printing. The board's print is on both its faces; this covers the one below.
  const back = kit.canvasTexture(
    length * px,
    width * px,
    (ctx, ink) => {
      ctx.fillStyle = ink('#128a96');
      ctx.fillRect(0, 0, length * px, width * px);
      ctx.fillStyle = ink(GOLD);
      for (const [u, v] of layout.holes) {
        ctx.beginPath();
        ctx.arc(u * px, (width - v) * px, 0.82 * px, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    { linear: true },
  );
  back.repeat.set(1 / length, 1 / width);
  const under = new THREE.Mesh(kit.track(new THREE.ShapeGeometry(outline, 24)), mat(0xffffff, { map: back, roughness: 0.55 }));
  under.rotation.x = Math.PI / 2;
  under.position.y = -0.004;
  g.add(under);

  // The female headers: a low strip of plastic along each, and on it one tower for each
  // socket with its edges taken off and a gap to the next, so every socket stands apart. Down
  // each tower goes a square hole, its top widened to a funnel, dark inside, with the two leaves
  // of the contact showing at the bottom.
  const BASE = 0.7;
  for (const [first, last] of layout.headers) {
    const a = socketAt(type, first);
    const b = socketAt(type, last);
    box(Math.abs(a.u - b.u) + (a.u === b.u ? 0.8 : 0.86), BASE, Math.abs(a.v - b.v) + (a.v === b.v ? 0.8 : 0.86), plastic, (a.u + b.u) / 2, top, (a.v + b.v) / 2);
  }
  const cell = new THREE.Shape();
  cell.moveTo(-0.36, -0.36);
  cell.lineTo(0.36, -0.36);
  cell.lineTo(0.36, 0.36);
  cell.lineTo(-0.36, 0.36);
  cell.closePath();
  // A hole goes the other way round from its shape.
  const bore = new THREE.Path();
  bore.moveTo(-0.3, -0.3);
  bore.lineTo(-0.3, 0.3);
  bore.lineTo(0.3, 0.3);
  bore.lineTo(0.3, -0.3);
  bore.closePath();
  cell.holes.push(bore);
  // The bevel widens the tower to 0.86 across and narrows the hole below its funnel to 0.46.
  const bevel = 0.07;
  const tall = UNO_HEADER - BASE + 0.05;
  const cellGeo = kit.track(new THREE.ExtrudeGeometry(cell, { depth: tall - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2 }));
  // The inside of the hole below its funnel: a box seen from within, so it is open at the top. It is
  // a little narrower than the hole, so that its walls and the tower's never meet.
  const depth = 0.5;
  const lining = kit.track(new THREE.BoxGeometry(0.44, depth - bevel, 0.44));
  const inside = mat(0x050506, { roughness: 1, side: THREE.BackSide });
  const leaf = kit.track(new THREE.BoxGeometry(0.05, 0.22, 0.3));
  for (let n = 1; n <= PACKAGES[type].pins; n++) {
    const { u, v } = socketAt(type, n);
    const block = new THREE.Mesh(cellGeo, housing?.(n, PLASTIC) ?? plastic);
    block.rotation.x = -Math.PI / 2;
    block.position.set(u, UNO_SOCKET_TOP - tall + bevel, v);
    g.add(block);
    const hole = new THREE.Mesh(lining, inside);
    hole.position.set(u, UNO_SOCKET_TOP - bevel - (depth - bevel) / 2, v);
    g.add(hole);
    const parts: THREE.Object3D[] = [block, hole];
    for (const d of [-0.12, 0.12]) {
      const contact = new THREE.Mesh(leaf, legMaterial(n));
      contact.position.set(u + d, UNO_SOCKET_TOP - depth + 0.11, v);
      g.add(contact);
      parts.push(contact);
    }
    const pin = named.get(n);
    if (pin) for (const p of parts) mark(p, pin);
  }

  // The USB-B socket over the end of the board: a tin box, its square opening going in, the two
  // top corners cut off as on the plug, and the white block of the contacts standing in it.
  const [hw, hh, cut] = [1.66, 1.53, 0.55];
  const usb = usbSocket(
    kit,
    {
      length: 6.1,
      width: 4.5,
      height: 4.3,
      radius: 0.06,
      hole: [[-hw, -hh], [hw, -hh], [hw, hh - cut], [hw - cut, hh], [-hw + cut, hh], [-hw, hh - cut]],
      depth: 3,
      tongue: { width: 2.1, height: 1.3, y: 0 },
    },
    tin,
    mat(0x0e0f10, { roughness: 1, side: THREE.BackSide }),
    mat(0xf1f1ee, { roughness: 0.7 }),
  );
  usb.position.set(-2.6, top + 2.15, 5.95);
  g.add(usb);
  const ridge = mat(0xdde0e3, { metalness: 0.3, roughness: 0.35 });
  for (const dv of [-1.3, 1.3]) box(4.6, 0.06, 0.25, ridge, -1.6 + 4.6 / 2, top + 4.3, 5.95 + dv);
  // The round power jack.
  box(5.5, 4.3, 4, mat(0x16171a, { roughness: 0.7 }), -1 + 5.5 / 2, top, 18.1);
  const barrel = new THREE.Mesh(kit.track(new THREE.CircleGeometry(1.15, 32)), black);
  barrel.rotation.y = -Math.PI / 2;
  barrel.position.set(-1.02, top + 2.3, 18.1);
  g.add(barrel);

  if (type === 'MEGA') {
    // The ATmega2560, flat on the board, its legs on all four sides.
    const { u, v, size } = MEGA_CHIP;
    box(size, 0.45, size, chipMat, u, top + 0.05, v);
    for (let i = 0; i < 25; i++) {
      for (const side of [-1, 1]) {
        const along = (i - 12) * 0.2;
        box(0.1, 0.16, 0.38, tin, u + along, top, v + side * (size / 2 + 0.17));
        box(0.38, 0.16, 0.1, tin, u + side * (size / 2 + 0.17), top, v + along);
      }
    }
    flat(kit.track(new THREE.CircleGeometry(0.22, 20)), black, u - size / 2 + 0.6, top + 0.503, v + size / 2 - 0.6);
    const label = kit.printedLabel('ATMEGA2560', 4.4, 0.62, CHIP_PRINT, materials);
    label.rotation.x = -Math.PI / 2;
    label.position.set(u, top + 0.505, v);
    g.add(label);
  } else {
    // The ATmega328P: a socket, the chip in it with its legs along both sides, its notch and name.
    box(CHIP.length + 1, 0.4, CHIP.width + 0.9, mat(0x1c1e26, { roughness: 0.8 }), CHIP.u, top, CHIP.v);
    box(CHIP.length, 0.6, CHIP.width, chipMat, CHIP.u, top + 0.4, CHIP.v);
    const legGeo = kit.track(new THREE.BoxGeometry(0.26, 0.42, 0.22));
    for (let i = 0; i < 14; i++) {
      for (const side of [-1, 1]) {
        const legMesh = new THREE.Mesh(legGeo, tin);
        legMesh.position.set(CHIP.u - 6.5 + i, top + 0.61, CHIP.v + side * (CHIP.width / 2 + 0.11));
        g.add(legMesh);
      }
    }
    const chipTop = top + 1.002;
    flat(kit.track(new THREE.CircleGeometry(0.42, 24, Math.PI / 2, Math.PI)), black, CHIP.u + CHIP.length / 2, chipTop, CHIP.v);
    flat(kit.track(new THREE.CircleGeometry(0.2, 20)), mat(0x18191b, { roughness: 0.5 }), CHIP.u + CHIP.length / 2 - 0.8, chipTop, CHIP.v + 0.75);
    const label = kit.printedLabel('ATMEGA328P', 6.4, 0.85, CHIP_PRINT, materials);
    label.rotation.x = -Math.PI / 2;
    label.position.set(CHIP.u - 0.6, chipTop + 0.002, CHIP.v);
    g.add(label);
  }

  // The USB chip, a small square one.
  box(2.1, 0.14, 2.1, chipMat, layout.usbChip[0], top, layout.usbChip[1]);
  // The crystal: a flat oval can standing on the board.
  const can = new THREE.Mesh(crystalCan(kit, 4.6, 2, 1.34), mat(0xd9dce0, { metalness: 0.3, roughness: 0.3 }));
  can.rotation.x = -Math.PI / 2;
  can.position.set(layout.crystal[0], top + 0.12, layout.crystal[1]);
  g.add(can);

  // The two electrolytic capacitors by the power jack: a black base, an aluminium can, and on its
  // top the vent and the dark mark on the minus side.
  const capTop = canTop(kit);
  const capSide = mat(0xcfd3d7, { metalness: 0.3, roughness: 0.45 });
  const capFace = mat(0xffffff, { map: capTop, metalness: 0.2, roughness: 0.4 });
  const capBase = mat(0x1c1d20, { roughness: 0.8 });
  const capGeo = kit.track(new THREE.CylinderGeometry(1.15, 1.15, 1.75, 40));
  for (const u of [7.1, 9.85]) {
    box(2.5, 0.32, 2.5, capBase, u, top, 17.5);
    const capMesh = new THREE.Mesh(capGeo, [capSide, capFace, capSide]);
    capMesh.position.set(u, top + 0.32 + 1.75 / 2, 17.5);
    g.add(capMesh);
  }

  // The 5 V regulator, with its tab.
  box(2.6, 0.65, 1.8, chipMat, 3.05, top, 14.5);
  box(2.6, 0.12, 1.1, tin, 3.05, top, 13.05);
  // The reset button by the USB socket.
  box(2.4, 1.0, 2.4, tin, 2.3, top, 1.5);
  const knob = new THREE.Mesh(kit.track(new THREE.CylinderGeometry(0.62, 0.62, 0.45, 24)), mat(0xe9e6de, { roughness: 0.6 }));
  knob.position.set(2.3, top + 1.2, 1.5);
  g.add(knob);
  // The ICSP headers: six pins on a black base.
  for (const { at, base: [u, v, long, deep] } of layout.icsp) {
    box(long, 0.98, deep, plastic, u, top, v);
    for (const [pu, pv] of at) box(0.25, 2.4, 0.25, tin, pu, top, pv);
  }
  // The LEDs: L, TX and RX by the digital header, and ON.
  const led = mat(SMALL.lamp, { roughness: 0.4 });
  for (const [u, v] of layout.lamps) box(0.65, 0.25, 0.38, led, u, top, v);

  return g;
}
