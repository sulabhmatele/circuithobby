// The DIP chip model, used on the breadboard and on the parts page. Notch to the left, its
// legs in two rows at z = 4 and z = 7 (rows e and f of the board), or for a wide chip at z = 2
// and z = 8 (rows c and g).

import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ModelKit } from './kit.ts';
import type { LegMaterial } from './legs.ts';
import { HOLE, PLASTIC, PRINT } from './look.ts';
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
  // The moulded body: its sides slope in from the line the legs come out of, to the top and to the
  // bottom, with a half-round notch cut into the pin-1 end and a dimple by pin 1.
  const bodyMat = kit.mat(PLASTIC, { roughness: 0.5 });
  const deepMat = kit.mat(HOLE, { roughness: 0.9 });
  materials.push(bodyMat, deepMat);
  const [long, deep] = [x1 - x0 + 0.9, bottom - top - 0.7];
  const [low, waist, high] = [0.46, 0.84, 1.3];
  const middle = (x0 + x1) / 2;
  const slope = 0.1;
  const half = (from: number, to: number, notched: boolean) => {
    const e = 0.05;
    const [w, d, r] = [long / 2 - e, deep / 2 - e, 0.05];
    const shape = new THREE.Shape();
    shape.moveTo(-w + r, -d);
    shape.lineTo(w - r, -d);
    shape.quadraticCurveTo(w, -d, w, -d + r);
    shape.lineTo(w, d - r);
    shape.quadraticCurveTo(w, d, w - r, d);
    shape.lineTo(-w + r, d);
    shape.quadraticCurveTo(-w, d, -w, d - r);
    if (notched) {
      shape.lineTo(-w, 0.3);
      shape.absarc(-w, 0, 0.3, Math.PI / 2, -Math.PI / 2, true);
    }
    shape.lineTo(-w, -d + r);
    shape.quadraticCurveTo(-w, -d, -w + r, -d);
    const tall = Math.abs(to - from);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: tall - e, bevelEnabled: true, bevelThickness: e, bevelSize: e, bevelSegments: 3, curveSegments: 16 });
    // The first bevel is cut off by the other half; the rest leans in by its height.
    geo.rotateX(-Math.PI / 2);
    const at = geo.getAttribute('position');
    for (let i = 0; i < at.count; i++) {
      const up = Math.max(0, at.getY(i));
      const lean = (slope * up) / tall;
      at.setXYZ(i, at.getX(i) * (1 - (2 * lean) / long), up, at.getZ(i) * (1 - (2 * lean) / deep));
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(kit.track(toCreasedNormals(geo, 0.5)), bodyMat);
    mesh.position.set(middle, from, mid);
    if (to < from) mesh.scale.y = -1;
    g.add(mesh);
  };
  half(waist, high, true);
  half(waist, low, false);
  const dot = new THREE.Mesh(kit.track(new THREE.CircleGeometry(0.17, 32)), deepMat);
  dot.rotation.x = -Math.PI / 2;
  dot.position.set(x0 + 0.22, high + 0.006, bottom - 0.82);
  g.add(dot);

  // Part number printed on top, reading left to right with the notch on the left.
  const marking = kit.printedLabel(chip.marking, x1 - x0 - 0.1, 0.72, PRINT, materials);
  marking.rotation.x = -Math.PI / 2;
  marking.position.set((x0 + x1) / 2 + 0.25, 1.31, mid - 0.1);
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
