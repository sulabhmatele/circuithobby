// A crocodile clip on a ring at the edge of a board: two metal jaws, one over the board and one under it, and
// the soft sleeve in its wire's colour that the wire leaves from.

import * as THREE from 'three';
import type { ModelKit } from './kit.ts';
import { along, CLIP } from './wires.ts';
import type { PinAt } from './wires.ts';

export function crocodileClip(kit: ModelKit, pin: PinAt, sleeve: THREE.Material, metal: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  // Seen from its side: the tip bites at the far side of the ring, and the jaw opens towards the sleeve.
  const jaw = new THREE.Shape();
  jaw.moveTo(-0.45, 0);
  jaw.lineTo(-0.3, 0.24);
  jaw.lineTo(CLIP.jaws, 0.62);
  jaw.lineTo(CLIP.jaws, 0.34);
  jaw.lineTo(0.1, 0.1);
  // Its teeth.
  for (let x = 0; x > -0.4; x -= 0.15) {
    jaw.lineTo(x, 0);
    jaw.lineTo(x - 0.07, 0.08);
  }
  jaw.closePath();
  const wide = 0.62;
  const shape = kit.track(new THREE.ExtrudeGeometry(jaw, { depth: wide, bevelEnabled: false }));
  for (const under of [false, true]) {
    const mesh = new THREE.Mesh(shape, metal);
    // Mirrored for the one below by a turn about the way out, not by a scale, which would turn it inside out.
    mesh.rotation.x = under ? Math.PI : 0;
    mesh.position.set(0, under ? -0.64 : 0.01, under ? wide / 2 : -wide / 2);
    g.add(mesh);
  }
  const long = CLIP.end - CLIP.jaws + 0.5;
  const boot = new THREE.Mesh(kit.track(new THREE.CylinderGeometry(0.24, CLIP.wide / 2, long, 24)), sleeve);
  boot.rotation.z = -Math.PI / 2;
  boot.position.set(CLIP.end - long / 2, -0.1, 0);
  g.add(boot);
  g.position.copy(along(pin, 0));
  g.rotation.y = Math.atan2(-pin.out.z, pin.out.x);
  return g;
}
