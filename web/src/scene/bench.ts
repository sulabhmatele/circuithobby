// The stage the breadboard lies on, and the camera that looks at it: a smooth surface without a
// horizon under big soft lamps, as in a studio for product photos. It is pale by day and deep
// blue when the site is dark.

import * as THREE from 'three';

// How far the lens is from what it looks at. Near enough that the far side of the board is a little
// smaller than the near side, and beyond the end of the longest board when it is turned to look along it.
export const LENS_AWAY = 84;

// A lens with perspective that is framed like one without: left, right, top and bottom are measured
// where it looks at, in the units of the board. What lies there is as big as it would be without
// perspective, so the same frame holds, and moving and zooming stay the same too.
export class BenchCamera extends THREE.OrthographicCamera {
  override updateProjectionMatrix(): void {
    const { near, far, zoom } = this;
    const middle = { x: (this.left + this.right) / 2, y: (this.top + this.bottom) / 2 };
    const half = { x: (this.right - this.left) / 2 / zoom, y: (this.top - this.bottom) / 2 / zoom };
    const s = near / LENS_AWAY;
    this.projectionMatrix.makePerspective((middle.x - half.x) * s, (middle.x + half.x) * s, (middle.y + half.y) * s, (middle.y - half.y) * s, near, far);
    this.projectionMatrixInverse.copy(this.projectionMatrix).invert();
  }
}

// Where a point, already turned to face the lens, comes in that frame: nearer ones further out.
export function throughLens(p: THREE.Vector3): THREE.Vector3 {
  const s = LENS_AWAY / Math.max(1, LENS_AWAY - p.z);
  return p.set(p.x * s, p.y * s, p.z);
}

// The lamps round the stage, for what shines: metal legs, glossy plastic, the lens of an LED. Long
// soft boxes give long clean highlights.
export function room(renderer: THREE.WebGLRenderer, scene: THREE.Scene, strength: number): () => void {
  const maker = new THREE.PMREMGenerator(renderer);
  const around = new THREE.Scene();
  const things: { dispose(): void }[] = [];
  const shell = new THREE.SphereGeometry(40, 32, 16);
  const wall = new THREE.MeshBasicMaterial({ color: 0xb4bdd2, side: THREE.BackSide });
  const box = new THREE.PlaneGeometry(1, 1);
  things.push(shell, wall, box);
  around.add(new THREE.Mesh(shell, wall));
  for (const [x, y, z, w, h, bright] of [[-6, 26, -10, 34, 9, 7], [22, 14, 12, 7, 26, 4], [-26, 12, 8, 6, 24, 3], [0, 8, 32, 40, 4, 1.6]] as const) {
    const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(bright, bright, bright * 1.03), side: THREE.DoubleSide });
    things.push(lamp);
    const mesh = new THREE.Mesh(box, lamp);
    mesh.scale.set(w, h, 1);
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    around.add(mesh);
  }
  const made = maker.fromScene(around, 0.02);
  maker.dispose();
  for (const t of things) t.dispose();
  scene.environment = made.texture;
  scene.environmentIntensity = strength;
  return () => made.dispose();
}

type Mood = { floor: number; haze: number; sun: number; sky: number; room: number; shade: number };
const MOODS: Record<'light' | 'dark', Mood> = {
  light: { floor: 0xf1f4fb, haze: 0xe8ecf4, sun: 1.75, sky: 0.6, room: 0.6, shade: 0.4 },
  dark: { floor: 0x1a2040, haze: 0x141933, sun: 1.6, sky: 0.5, room: 0.6, shade: 0.7 },
};

// A soft spot, dark in the middle: the shade a thing lying on the surface leaves round itself.
function blot(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const g = canvas.getContext('2d')!;
  g.filter = 'blur(18px)';
  g.fillStyle = '#000';
  g.fillRect(48, 48, 160, 160);
  return new THREE.CanvasTexture(canvas);
}

export interface Stage {
  // What lies on it, from one column to another: the shadows are sharp only there.
  light: (from: number, to: number) => void;
  // The breadboard's own soft shade.
  shade: (from: number, to: number, near: number, far: number) => void;
  mood: (dark: boolean) => void;
  // How bright the lamps are, 1 as usual: down a little for the LEDs of a finished board.
  dim: (level: number) => void;
  dispose: () => void;
}

// The stage with its light. `top` is how high its surface is.
export function bench(renderer: THREE.WebGLRenderer, scene: THREE.Scene, top: number): Stage {
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const leave = room(renderer, scene, 0.6);
  const haze = new THREE.Color();
  scene.background = haze;
  scene.fog = new THREE.Fog(0, LENS_AWAY * 1.1, LENS_AWAY * 2.6);

  const sky = new THREE.HemisphereLight(0xffffff, 0xbfc8e6, 1);
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.05;
  sun.shadow.radius = 9;
  const back = new THREE.DirectionalLight(0xa9b8ff, 0.7);
  back.position.set(30, 18, -34);
  scene.add(sky, sun, sun.target, back);

  const wide = 900;
  const plane = new THREE.PlaneGeometry(wide, wide);
  plane.rotateX(-Math.PI / 2);
  const surface = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0 });
  const floor = new THREE.Mesh(plane, surface);
  floor.position.y = top;
  floor.receiveShadow = true;
  const spot = blot();
  const soft = new THREE.MeshBasicMaterial({ map: spot, transparent: true, depthWrite: false, toneMapped: false });
  const square = new THREE.PlaneGeometry(1, 1);
  square.rotateX(-Math.PI / 2);
  const under = new THREE.Mesh(square, soft);
  under.renderOrder = 1;
  scene.add(floor, under);

  let mood = MOODS.light;
  let level = 1;
  const set = () => {
    sun.intensity = mood.sun * level;
    sky.intensity = mood.sky * level;
    scene.environmentIntensity = mood.room * (0.35 + 0.65 * level);
    haze.setHex(mood.haze).multiplyScalar(0.55 + 0.45 * level);
    scene.fog!.color.copy(haze);
    surface.color.setHex(mood.floor);
    soft.opacity = mood.shade;
  };
  set();
  return {
    light(from, to) {
      const middle = new THREE.Vector3((from + to) / 2, 0, 5.5);
      sun.target.position.copy(middle);
      sun.position.copy(middle).add(new THREE.Vector3(-22, 58, -30));
      const half = Math.max(16, (to - from) / 2 + 6);
      Object.assign(sun.shadow.camera, { left: -half, right: half, top: 22, bottom: -22, near: 10, far: 150 });
      sun.shadow.camera.updateProjectionMatrix();
      sun.target.updateMatrixWorld();
    },
    shade(from, to, near, far) {
      // The picture's dark middle is 160 of its 256 across.
      const out = 256 / 160;
      under.scale.set((to - from) * out, 1, (far - near) * out);
      under.position.set((from + to) / 2, top + 0.008, (near + far) / 2 + 0.6);
    },
    mood(dark) {
      mood = MOODS[dark ? 'dark' : 'light'];
      set();
    },
    dim(to) {
      level = to;
      set();
    },
    dispose() {
      leave();
      for (const t of [spot, soft, surface, plane, square]) t.dispose();
      sun.shadow.dispose();
    },
  };
}
