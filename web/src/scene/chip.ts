// The DIP chip model, used on the breadboard and on the parts page. Notch to the left, its
// legs in two rows at z = 4 and z = 7 (rows e and f of the board), or for a wide chip at z = 2
// and z = 8 (rows c and g).

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { ModelKit } from './kit.ts';
import type { LegMaterial } from './legs.ts';
import { PLASTIC, PRINT, PURPLE } from './look.ts';
import { strip, stripTurn } from './metal.ts';

export interface ChipLeg {
  number: number;
  col: number;
  z: number;
}

export function buildChip(
  kit: ModelKit,
  chip: { marking: string; startCol: number; legs: ChipLeg[] },
  materials: THREE.MeshStandardMaterial[],
  legMaterial: LegMaterial,
  // Lets the caller mark a leg's meshes for hovering.
  mark: (mesh: THREE.Mesh, leg: ChipLeg) => void = () => {},
): THREE.Group {
  const g = new THREE.Group();
  const x0 = chip.startCol;
  const x1 = x0 + chip.legs.length / 2 - 1;
  const zs = chip.legs.map((l) => l.z);
  const [top, bottom] = [Math.min(...zs), Math.max(...zs)];
  const mid = (top + bottom) / 2;
  const bodyMat = kit.mat(PLASTIC, { roughness: 0.6 });
  const markMat = kit.mat(0xb9a9f7);
  materials.push(bodyMat, markMat);

  const body = new THREE.Mesh(kit.track(new RoundedBoxGeometry(x1 - x0 + 0.9, 0.85, bottom - top - 0.7, 3, 0.12)), bodyMat);
  body.position.set((x0 + x1) / 2, 0.88, mid);
  g.add(body);

  // A stripe across the pin-1 end with the notch in it, and a triangle that points at pin 1.
  const stripeMat = kit.mat(PURPLE, { roughness: 0.6 });
  materials.push(stripeMat);
  const stripe = new THREE.Mesh(kit.track(new THREE.PlaneGeometry(0.42, bottom - top - 0.94)), stripeMat);
  stripe.rotation.x = -Math.PI / 2;
  stripe.position.set(x0 - 0.12, 1.306, mid);
  g.add(stripe);
  const notch = new THREE.Mesh(kit.track(new THREE.CircleGeometry(0.3, 24, -Math.PI / 2, Math.PI)), markMat);
  notch.rotation.x = -Math.PI / 2;
  notch.position.set(x0 - 0.33, 1.308, mid);
  g.add(notch);
  const dot = new THREE.Mesh(kit.track(new THREE.CircleGeometry(0.2, 3, -Math.PI / 2)), markMat);
  dot.rotation.x = -Math.PI / 2;
  dot.position.set(x0 + 0.36, 1.308, bottom - 0.7);
  g.add(dot);

  // Part number printed on top, reading left to right with the notch on the left.
  const marking = kit.printedLabel(chip.marking, x1 - x0 - 0.1, 0.72, PRINT, materials);
  marking.rotation.x = -Math.PI / 2;
  marking.position.set((x0 + x1) / 2 + 0.25, 1.31, mid - 0.15);
  g.add(marking);

  // Out of the side of the body and down into the hole.
  const legGeo = strip(kit, [[-0.45, 0.8], [0, 0.8], [0, -0.065]], 0.26, 0.1, 0.24);
  for (const l of chip.legs) {
    const leg = new THREE.Mesh(legGeo, legMaterial(l.number));
    leg.rotation.y = stripTurn(l.z - mid);
    leg.position.set(l.col, 0, l.z);
    mark(leg, l);
    g.add(leg);
  }
  return g;
}
