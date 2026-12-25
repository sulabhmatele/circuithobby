// The look every 3D model shares: its colours and its light. Plastic is a deep blue-grey rather
// than black, so that shapes show, and shade falls towards violet, like the rest of the site.

import * as THREE from 'three';

// The body of chips, transistors and other dark parts, and what is printed on them.
export const PLASTIC = 0x2c2f42;
export const PRINT = '#d5d9ea';
// Openings: a sound hole, the inside of a socket.
export const HOLE = 0x0c0d14;
export const STEEL = 0xc3c8d4;
export const BRASS = 0xe0b550;
export const BLUE = 0x2f6fd6;
export const RED = 0xe0463e;
export const PURPLE = 0x7a5fe0;
export const WHITE = 0xf5f4fb;
export const SLEEVE = '#3b4fa8';
export const CERAMIC = 0xf2a33a;

// A warm light from the front left, a soft violet one from behind, and light from all around.
export function studio(scene: THREE.Scene): void {
  scene.add(new THREE.HemisphereLight(0xffffff, 0xcdc6ea, 2));
  const key = new THREE.DirectionalLight(0xfff4e2, 1.7);
  key.position.set(-24, 38, 26);
  const back = new THREE.DirectionalLight(0xcfc4ff, 0.7);
  back.position.set(22, 18, -30);
  scene.add(key, back);
}
