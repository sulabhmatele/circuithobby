// The 40-pin header of a single-board computer, for the table beside the breadboard and for the
// parts page: a strip of board with the header on it and nothing else (core/src/beside.ts says
// why). Built in the same frame as the ESP32 boards and at the same height, x = u, z = v, y up from
// the table, so that the wires' female ends stand on its pins just as they do there. It lies on
// four spacers, since a real board has parts under it.

import * as THREE from 'three';
import { OUTLINE, socketAt } from '../../../core/src/beside.ts';
import { ESP32_HEADER, ESP32_LIFT } from './esp32.ts';
import type { Esp32Pin } from './esp32.ts';
import type { ModelKit } from './kit.ts';
import type { HousingMaterial, LegMaterial } from './legs.ts';

const PINS = 40;
const PLASTIC = 0x15171e;
const STRIP = 0.35;

export function buildHeader40(
  kit: ModelKit,
  pins: Esp32Pin[],
  materials: THREE.MeshStandardMaterial[],
  legMaterial: LegMaterial,
  mark: (mesh: THREE.Object3D, pin: Esp32Pin) => void = () => {},
  housing?: HousingMaterial,
): THREE.Group {
  const g = new THREE.Group();
  const { length, width } = OUTLINE.HAT40;
  const mat = (color: number, opts: THREE.MeshStandardMaterialParameters = {}) => {
    const m = kit.mat(color, opts);
    materials.push(m);
    return m;
  };
  const named = new Map(pins.map((p) => [p.number, p]));
  const px = 100;
  const print = kit.canvasTexture(
    length * px,
    width * px,
    (ctx, ink) => {
      ctx.fillStyle = ink('#0b4a34');
      ctx.fillRect(0, 0, length * px, width * px);
      // Copper under the green, from each pin to the edge, and a gold pad round each corner post.
      ctx.strokeStyle = ink('#11694a');
      ctx.lineWidth = 0.16 * px;
      ctx.lineJoin = 'round';
      for (let n = 1; n <= PINS; n++) {
        const { u, v } = socketAt('HAT40', n);
        const out = n % 2 ? 1 : -1;
        ctx.beginPath();
        ctx.moveTo(u * px, v * px);
        ctx.lineTo(u * px, (v + out * 1.2) * px);
        ctx.lineTo((u + 0.5) * px, (v + out * 1.7) * px);
        ctx.lineTo((u + 0.5) * px, (v + out * 4) * px);
        ctx.stroke();
      }
      ctx.fillStyle = ink('#f0c65a');
      for (const u of [0.7, length - 0.7]) {
        for (const v of [0.7, width - 0.7]) {
          ctx.beginPath();
          ctx.arc(u * px, v * px, 0.5 * px, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let n = 1; n <= PINS; n++) {
        const { u, v } = socketAt('HAT40', n);
        const out = n % 2 ? 1 : -1;
        // The number next to the pin, then its name outside that, turned to fit.
        ctx.fillStyle = ink(n === 1 ? '#ffd54a' : '#ffffff');
        ctx.font = `700 ${px * 0.5}px system-ui, sans-serif`;
        ctx.fillText(String(n), u * px, (v + out * 0.86) * px);
        ctx.save();
        ctx.translate(u * px, (v + out * 1.25) * px);
        ctx.rotate(-Math.PI / 2);
        ctx.fillStyle = ink('#d7ebe2');
        ctx.textAlign = out > 0 ? 'right' : 'left';
        const name = named.get(n)?.name.replace(/_\d$/, '').replace(/^GND\d$/, 'GND') ?? '';
        let size = px * 0.44;
        ctx.font = `600 ${size}px system-ui, sans-serif`;
        while (ctx.measureText(name).width > 1.65 * px && size > 12) ctx.font = `600 ${(size -= 1)}px system-ui, sans-serif`;
        ctx.fillText(name, 0, 0);
        ctx.restore();
      }
    },
    { linear: true },
  );
  const edge = mat(0x07301f, { roughness: 0.6 });
  const face = mat(0xffffff, { map: print, roughness: 0.5 });
  const thick = ESP32_HEADER.seat - ESP32_LIFT;
  const board = new THREE.Mesh(kit.track(new THREE.BoxGeometry(length, thick, width)), [edge, edge, face, edge, edge, edge]);
  board.position.set(length / 2, ESP32_LIFT + thick / 2, width / 2);
  g.add(board);

  const spacer = kit.track(new THREE.CylinderGeometry(0.45, 0.45, ESP32_LIFT, 20));
  const metal = mat(0xe0b252, { metalness: 0.4, roughness: 0.4 });
  for (const u of [0.7, length - 0.7]) {
    for (const v of [0.7, width - 0.7]) {
      const post = new THREE.Mesh(spacer, metal);
      post.position.set(u, ESP32_LIFT / 2, v);
      g.add(post);
    }
  }

  const plastic = mat(PLASTIC, { roughness: 0.8 });
  const cell = kit.track(new THREE.BoxGeometry(0.96, STRIP, 0.96));
  const tall = ESP32_HEADER.pinTip - ESP32_HEADER.seat;
  const leg = kit.track(new THREE.BoxGeometry(0.25, tall, 0.25));
  for (let n = 1; n <= PINS; n++) {
    const { u, v } = socketAt('HAT40', n);
    const block = new THREE.Mesh(cell, housing?.(n, PLASTIC) ?? plastic);
    block.position.set(u, ESP32_HEADER.seat + STRIP / 2, v);
    const pin = new THREE.Mesh(leg, legMaterial(n));
    pin.position.set(u, ESP32_HEADER.seat + tall / 2, v);
    g.add(block, pin);
    const p = named.get(n);
    if (p) for (const part of [block, pin]) mark(part, p);
  }
  return g;
}
