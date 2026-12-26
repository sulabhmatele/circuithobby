// The look every 3D model shares: its colours and its light. Plastic is near black with a satin
// shine, metal is bright, printed boards are black with gold, and what a hand touches is amber.

import * as THREE from 'three';
import { room } from './bench.ts';

// The body of chips, transistors and other dark parts, and what is printed on them.
export const PLASTIC = 0x1a1c26;
export const PRINT = '#c4cadb';
// Openings: a sound hole, the inside of a socket.
export const HOLE = 0x0c0d14;
export const STEEL = 0xdfe3ea;
export const BRASS = 0xe9b949;
export const BLUE = 0x1b49c9;
export const RED = 0xe0463e;
// Caps, knobs and rings.
export const ACCENT_CAP = 0xffb020;
export const WHITE = 0xf5f4fb;
export const SLEEVE = '#12141c';
export const CERAMIC = 0xf2a33a;

// A light from the front left, a soft violet one from behind, and the studio's lamps all around.
// Returns what frees them.
export function studio(renderer: THREE.WebGLRenderer, scene: THREE.Scene): () => void {
  const leave = room(renderer, scene, 0.75);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xcdc6ea, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 1.9);
  key.position.set(-24, 38, 26);
  const back = new THREE.DirectionalLight(0xcfc4ff, 0.7);
  back.position.set(22, 18, -30);
  scene.add(key, back);
  return leave;
}
