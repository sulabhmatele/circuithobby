// The breadboard: five tiles of clear plastic on a pale base, with the metal strips showing
// through them. So the board itself says what a beginner has to learn first: five holes in a
// column are one strip, a rail is one long strip, and nothing crosses the channel.
//
// Units and axes as in BoardScene.ts: one hole pitch = 1, the board's surface at y = 0.

import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ALL_ROWS, BOTTOM_ROWS, RAILS, TOP_ROWS, halfOf, isRailHoleColumn, printedRow, railLines, railY, rowY } from '../../../core/src/board.ts';
import type { BoardProfile, Lettering, Point, RailOrder } from '../../../core/src/board.ts';
import type { ModelKit } from './kit.ts';

// The board's long edges, in z, and its left end, in columns.
export const BOARD_TOP = 5.5 - 10.25;
export const BOARD_BOTTOM = 5.5 + 10.25;
export const BOARD_LEFT = -0.6;
const THICK = 2.4;
// How deep the clear tiles are, and where the strips lie in them.
const CLEAR = 0.85;
const STRIP_Y = -0.5;
// The edges between the tiles: rails, five rows, the channel, five rows, rails.
const TILES: [number, number][] = [
  [BOARD_TOP, -1.06],
  [-0.98, 4.5],
  [6.5, 11.98],
  [12.06, BOARD_BOTTOM],
];
const PLUS = 0xff4d4a;
const MINUS = 0x2f7bff;
const INK = '#e6eaff';
const HOLE_RADIUS = 0.24;
const HOLE_DEPTH = 0.75;

// A box with round corners seen from above and a soft edge all round, its top at y = 0.
function slab(w: number, d: number, high: number, corner: number, edge: number): THREE.BufferGeometry {
  const [x, z] = [w / 2 - edge, d / 2 - edge];
  const r = Math.max(0.01, corner - edge);
  const shape = new THREE.Shape();
  shape.moveTo(-x + r, -z);
  shape.lineTo(x - r, -z);
  shape.absarc(x - r, -z + r, r, -Math.PI / 2, 0, false);
  shape.lineTo(x, z - r);
  shape.absarc(x - r, z - r, r, 0, Math.PI / 2, false);
  shape.lineTo(-x + r, z);
  shape.absarc(-x + r, z - r, r, Math.PI / 2, Math.PI, false);
  shape.lineTo(-x, -z + r);
  shape.absarc(-x + r, -z + r, r, Math.PI, Math.PI * 1.5, false);
  const flat = new THREE.ExtrudeGeometry(shape, { depth: high - 2 * edge, bevelEnabled: true, bevelThickness: edge, bevelSize: edge, bevelSegments: 4, curveSegments: 10 });
  flat.rotateX(-Math.PI / 2);
  flat.translate(0, edge - high, 0);
  const geo = toCreasedNormals(flat, 0.6);
  if (geo !== flat) flat.dispose();
  return geo;
}

// A hole is one small square on the surface. Its shader works out what the eye would see looking
// into a round hole there: the lit edge, the wall going down, and the metal at the bottom. So nine
// hundred holes cost a phone next to nothing.
function holeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 vAt;
      varying vec3 vWorld;
      void main() {
        vAt = position.xz;
        vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      varying vec2 vAt;
      varying vec3 vWorld;
      const float R = ${HOLE_RADIUS.toFixed(3)};
      const float DEEP = ${HOLE_DEPTH.toFixed(3)};
      void main() {
        float d = length(vAt);
        float soft = fwidth(d) * 0.8 + 0.001;
        float rim = R + 0.075;
        float seen = 1.0 - smoothstep(rim - soft, rim + soft, d);
        if (seen <= 0.0) discard;
        // Down along the line of sight, to the wall or to the bottom.
        vec3 ray = normalize(vWorld - cameraPosition);
        vec2 way = ray.xz / max(0.001, -ray.y);
        float a = dot(way, way) + 1e-6;
        float b = dot(vAt, way);
        float c = dot(vAt, vAt) - R * R;
        float depth = (-b + sqrt(max(0.0, b * b - a * c))) / a;
        vec2 at = vAt + way * min(depth, DEEP);
        float down = clamp(depth / DEEP, 0.0, 1.0);
        vec3 wall = mix(vec3(0.20, 0.22, 0.31), vec3(0.025, 0.028, 0.05), sqrt(down));
        // Light comes from the back left: the wall across from it catches some.
        wall += vec3(0.10, 0.11, 0.15) * max(0.0, dot(normalize(at + 1e-5), vec2(0.6, 0.8))) * (1.0 - down);
        float clip = step(1.0, down) * (1.0 - smoothstep(0.05, 0.08, abs(at.x)));
        vec3 inside = mix(wall, vec3(0.42, 0.36, 0.24), clip);
        float side = dot(normalize(vAt + 1e-5), vec2(-0.6, -0.8));
        vec3 edge = mix(vec3(0.50, 0.54, 0.66), vec3(1.0), smoothstep(-0.7, 0.9, -side));
        float into = 1.0 - smoothstep(R - soft, R + soft, d);
        gl_FragColor = vec4(mix(edge, inside, into), seen * mix(0.75, 1.0, into));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export interface Breadboard {
  group: THREE.Group;
  // Lights the strips these points are in; none puts them all out.
  light: (points: readonly Point[]) => void;
}

export function buildBreadboard(kit: ModelKit, board: BoardProfile, rails: RailOrder, lettering: Lettering | undefined): Breadboard {
  const group = new THREE.Group();
  const cols = board.columns;
  const [xmin, xmax] = [BOARD_LEFT - 0.2, cols + 1.8];
  const [cx, wide] = [(xmin + xmax) / 2, xmax - xmin];
  const put = (thing: THREE.Object3D, x: number, y: number, z: number) => {
    thing.position.set(x, y, z);
    group.add(thing);
    return thing;
  };

  // The base, and the clear tiles on it.
  const base = kit.mat(0x0e1432, { roughness: 0.55, envMapIntensity: 0.3 });
  const bottom = new THREE.Mesh(kit.track(slab(wide, BOARD_BOTTOM - BOARD_TOP, THICK - CLEAR + 0.12, 0.85, 0.14)), base);
  bottom.castShadow = bottom.receiveShadow = true;
  put(bottom, cx, -CLEAR + 0.12, 5.5);
  const clear = kit.mat(0x9fb0ff, { roughness: 0.16, transparent: true, opacity: 0.12, envMapIntensity: 0.8, depthWrite: false });
  TILES.forEach(([from, to], i) => {
    const tile = new THREE.Mesh(kit.track(slab(wide, to - from, CLEAR, i === 0 || i === 3 ? 0.7 : 0.4, 0.1)), clear);
    tile.receiveShadow = tile.castShadow = true;
    tile.renderOrder = 1;
    put(tile, cx, 0, (from + to) / 2);
  });

  // The strips: one under every five holes, and one along each rail, broken where the rail is.
  const metal = kit.mat(0x6a7ac8, { metalness: 0.55, roughness: 0.42, envMapIntensity: 0.7 });
  const stripGeo = kit.track(slab(0.66, 4.72, 0.1, 0.2, 0.03));
  const strips = new THREE.InstancedMesh(stripGeo, metal, cols * 2);
  const m = new THREE.Matrix4();
  for (let c = 1; c <= cols; c++) {
    strips.setMatrixAt(c - 1, m.makeTranslation(c, STRIP_Y, 2));
    strips.setMatrixAt(cols + c - 1, m.makeTranslation(c, STRIP_Y, 9));
  }
  strips.receiveShadow = true;
  group.add(strips);
  const spans = railLines(board);
  const railGeo = spans.map(([from, to]) => kit.track(slab(to - from, 0.62, 0.1, 0.2, 0.03)));
  const lineGeo = spans.map(([from, to]) => kit.track(slab(to - from, 0.13, 0.02, 0.06, 0.004)));
  const colourOf = (rail: string) => (rail.endsWith('+') ? PLUS : MINUS);
  const tinted = new Map([PLUS, MINUS].map((c) => [c, kit.mat(new THREE.Color(c).lerp(new THREE.Color(0x1b2140), 0.25).getHex(), { metalness: 0.25, roughness: 0.4 })]));
  const inked = new Map([PLUS, MINUS].map((c) => [c, kit.track(new THREE.MeshBasicMaterial({ color: new THREE.Color(c).lerp(new THREE.Color(0xffffff), 0.2) }))]));
  // Each line is printed on the side of its rail that is away from the other one.
  const lineZ = (z: number) => z + (z === -3 || z === 13 ? -0.72 : 0.72);
  for (const rail of RAILS) {
    const z = railY(rail, rails);
    spans.forEach(([from, to], i) => {
      put(new THREE.Mesh(railGeo[i], tinted.get(colourOf(rail))), (from + to) / 2, STRIP_Y, z);
      put(new THREE.Mesh(lineGeo[i], inked.get(colourOf(rail))), (from + to) / 2, 0.012, lineZ(z)).renderOrder = 2;
    });
  }

  const holes: [number, number][] = [];
  for (let c = 1; c <= cols; c++) {
    for (const r of ALL_ROWS) holes.push([c, rowY(r)]);
    if (isRailHoleColumn(board, c)) for (const rail of RAILS) holes.push([c, railY(rail, rails)]);
  }
  const square = kit.track(new THREE.PlaneGeometry(0.72, 0.72));
  square.rotateX(-Math.PI / 2);
  const openings = new THREE.InstancedMesh(square, kit.track(holeMaterial()), holes.length);
  holes.forEach(([x, z], n) => openings.setMatrixAt(n, m.makeTranslation(x, 0.006, z)));
  openings.renderOrder = 2;
  openings.frustumCulled = false;
  group.add(openings);

  // The print: every fifth column's number, the letters of the rows once the student has said
  // which their board has, and a plus or minus at the ends of each rail.
  const px = 56;
  const deep = BOARD_BOTTOM - BOARD_TOP;
  const print = kit.canvasTexture(Math.round(wide * px), Math.round(deep * px), (ctx) => {
    const at = (x: number, z: number) => [(x - xmin) * px, (z - BOARD_TOP) * px] as const;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = INK;
    ctx.font = `700 ${Math.round(px * 0.46)}px Figtree, system-ui, sans-serif`;
    for (let c = 1; c <= cols; c++) if (c === 1 || c % 5 === 0) for (const z of [-0.62, 11.62]) ctx.fillText(String(c), ...at(c, z));
    ctx.font = `700 ${Math.round(px * 0.52)}px Figtree, system-ui, sans-serif`;
    if (lettering) for (const r of [...TOP_ROWS, ...BOTTOM_ROWS]) for (const x of [0.08, cols + 0.92]) ctx.fillText(printedRow(r, lettering), ...at(x, rowY(r)));
    for (const rail of RAILS) {
      ctx.fillStyle = `#${colourOf(rail).toString(16).padStart(6, '0')}`;
      for (const x of [spans[0][0] - 0.5, spans.at(-1)![1] + 0.5]) {
        const [u, v] = at(x, lineZ(railY(rail, rails)));
        const [long, thin] = [0.44 * px, 0.11 * px];
        ctx.fillRect(u - long / 2, v - thin / 2, long, thin);
        if (rail.endsWith('+')) ctx.fillRect(u - thin / 2, v - long / 2, thin, long);
      }
    }
  });
  const sheet = kit.track(new THREE.PlaneGeometry(wide, deep));
  sheet.rotateX(-Math.PI / 2);
  put(new THREE.Mesh(sheet, kit.track(new THREE.MeshBasicMaterial({ map: print, transparent: true, depthWrite: false }))), cx, 0.01, 5.5).renderOrder = 2;

  // The strips of a step, lit from inside.
  const glow = kit.track(new THREE.MeshBasicMaterial({ color: 0xa98bff }));
  const lit = new THREE.Group();
  group.add(lit);
  return {
    group,
    light(points) {
      lit.clear();
      const done = new Set<string>();
      for (const p of points) {
        const key = p.kind === 'hole' ? `${halfOf(p.row)}${p.col}` : p.kind === 'rail' ? `${p.rail}${p.col < 32}` : '';
        if (!key || done.has(key)) continue;
        done.add(key);
        if (p.kind === 'hole') {
          const mesh = new THREE.Mesh(stripGeo, glow);
          mesh.position.set(p.col, STRIP_Y + 0.02, halfOf(p.row) === 'top' ? 2 : 9);
          lit.add(mesh);
        } else if (p.kind === 'rail') {
          const i = Math.max(0, spans.findIndex(([from, to]) => p.col >= from && p.col <= to));
          const colour = colourOf(p.rail);
          const mesh = new THREE.Mesh(railGeo[i], inked.get(colour));
          mesh.position.set((spans[i][0] + spans[i][1]) / 2, STRIP_Y + 0.02, railY(p.rail, rails));
          lit.add(mesh);
        }
      }
    },
  };
}
