// The bench the breadboard lies on, and the camera that looks at it: a wooden desk with daylight from
// a window on the left, seen through a long lens as in a product photo.

import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

// How far the lens is from what it looks at. Near enough that the far side of the board is a little
// smaller than the near side, and beyond the end of the longest board when it is turned to look along it.
export const LENS_AWAY = 110;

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

// The room round the bench, for what shines: metal legs, glossy plastic, the lens of an LED.
export function room(renderer: THREE.WebGLRenderer, scene: THREE.Scene, strength: number): () => void {
  const maker = new THREE.PMREMGenerator(renderer);
  const made = maker.fromScene(new RoomEnvironment(), 0.04);
  maker.dispose();
  scene.environment = made.texture;
  scene.environmentIntensity = strength;
  return () => made.dispose();
}

const WOOD = '#c99a63';
const HAZE = 0xb98a57;
// How much of the desk one picture of the wood covers, in pitches.
const GRAIN = 72;

// Always the same wood, so that a board looks the same each time it is opened.
function sequence(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function wood(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d')!;
  const next = sequence(7);
  const planks = 4;
  const deep = size / planks;
  for (let p = 0; p < planks; p++) {
    g.save();
    g.beginPath();
    g.rect(0, p * deep, size, deep);
    g.clip();
    g.fillStyle = WOOD;
    g.fillRect(0, p * deep, size, deep);
    g.fillStyle = next() > 0.5 ? `rgba(255, 226, 180, ${0.06 + next() * 0.1})` : `rgba(94, 52, 18, ${0.04 + next() * 0.08})`;
    g.fillRect(0, p * deep, size, deep);
    // The grain: long lines that wave whole times over the picture, so that it repeats unseen.
    const [wave, sway, turns] = [next() * 6.28, 4 + next() * 7, 1 + Math.floor(next() * 2)];
    for (let i = 0; i < 90; i++) {
      const y = p * deep + next() * deep;
      const dark = next() > 0.35;
      g.strokeStyle = dark ? `rgba(105, 60, 22, ${0.05 + next() * 0.13})` : `rgba(255, 232, 196, ${0.05 + next() * 0.12})`;
      g.lineWidth = 0.6 + next() * 2;
      g.beginPath();
      for (let x = 0; x <= size; x += 16) {
        const a = (x / size) * Math.PI * 2;
        const at = y + Math.sin(a * turns + wave) * sway + Math.sin(a * 3 + i * 0.12) * 1.4;
        if (x) g.lineTo(x, at);
        else g.moveTo(x, at);
      }
      g.stroke();
    }
    // The joint between two planks.
    g.fillStyle = 'rgba(60, 32, 10, 0.5)';
    g.fillRect(0, p * deep, size, 2);
    g.fillStyle = 'rgba(255, 236, 205, 0.3)';
    g.fillRect(0, p * deep + 2, size, 1.5);
    g.restore();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return texture;
}

// The desk with its light. `top` is how high its surface is. Returns what frees it.
export function bench(renderer: THREE.WebGLRenderer, scene: THREE.Scene, top: number): { light: (from: number, to: number) => void; dispose: () => void } {
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const leave = room(renderer, scene, 0.5);
  scene.background = new THREE.Color(HAZE);
  scene.fog = new THREE.Fog(HAZE, LENS_AWAY * 1.7, LENS_AWAY * 4);

  scene.add(new THREE.HemisphereLight(0xffffff, 0xd9b68c, 0.75));
  const sun = new THREE.DirectionalLight(0xfff0db, 2.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.05;
  sun.shadow.radius = 5;
  scene.add(sun, sun.target);
  const back = new THREE.DirectionalLight(0xdfe9ff, 0.5);
  back.position.set(26, 20, -30);
  scene.add(back);

  const map = wood(renderer);
  const wide = GRAIN * 14;
  map.repeat.set(14, 14);
  const surface = new THREE.MeshStandardMaterial({ map, roughness: 0.62, metalness: 0 });
  const plane = new THREE.PlaneGeometry(wide, wide);
  const desk = new THREE.Mesh(plane, surface);
  desk.rotation.x = -Math.PI / 2;
  desk.position.set(0, top, 0);
  desk.receiveShadow = true;
  scene.add(desk);
  return {
    // The shadows are sharp only over what is on the desk, from one column to another.
    light(from, to) {
      const middle = new THREE.Vector3((from + to) / 2, 0, 5.5);
      sun.target.position.copy(middle);
      sun.position.copy(middle).add(new THREE.Vector3(-34, 58, -26));
      const half = Math.max(16, (to - from) / 2 + 6);
      Object.assign(sun.shadow.camera, { left: -half, right: half, top: 22, bottom: -22, near: 10, far: 150 });
      sun.shadow.camera.updateProjectionMatrix();
      sun.target.updateMatrixWorld();
    },
    dispose() {
      leave();
      map.dispose();
      surface.dispose();
      plane.dispose();
      sun.shadow.dispose();
    },
  };
}
