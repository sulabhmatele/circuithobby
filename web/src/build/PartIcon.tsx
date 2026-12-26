// Small pictures of parts for the list of a step: solid shapes with light from the top left and no
// outlines. Colour carries meaning where it can (resistor bands, LED colour, wire colour, rails).

import type { ReactNode } from 'react';
import { thingBox } from '../../../core/src/module-board.ts';
import type { KitItem } from '../../../core/src/steps.ts';
import { BOARD_FACE, TONE, toneOf } from '../scene/module-colours.ts';

const BAND: Record<string, string> = {
  black: '#1b1b1b', brown: '#7a4a1e', red: '#d22f27', orange: '#f28c28', yellow: '#f5d327', green: '#3c9a3c',
  blue: '#2f63c9', violet: '#8a4fc9', grey: '#8c8c8c', white: '#f2f2f2', gold: '#c9a43a', silver: '#c0c0c0',
};
const WIRE: Record<string, string> = { red: '#d93b3b', black: 'var(--wire-black)', blue: '#2f6fd6', other: '#1d9e75' };
const LED: Record<string, string> = { red: '#ec3f38', green: '#35a853', yellow: '#f5bf1f', blue: '#3b74e6', white: '#eef0f5' };

const METAL = '#9aa1b0';
const STEEL = '#c5cad5';
const GOLD = '#e6bd5a';
const DARK = '#2a2d3a';
const PRINT = '#a9afc0';
const SHADE = 'rgba(12, 10, 40, 0.2)';
const SHINE = 'rgba(255, 255, 255, 0.45)';

const Legs = ({ d }: { d: string }) => <path d={d} fill="none" stroke={METAL} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />;

// A solid box: darker along the bottom, a strip of light at the top. A dark one gets a thin edge,
// or it would be lost on a dark page.
function Box({ x, y, w, h, r = 3, fill }: { x: number; y: number; w: number; h: number; r?: number; fill: string }) {
  const low = Math.min(5, h * 0.22);
  return (
    <>
      <rect x={x} y={y} width={w} height={h} rx={r} fill={fill} stroke={fill === DARK ? 'var(--chip-edge)' : 'none'} />
      <path d={`M${x} ${y + h - low - r}V${y + h - r}a${r} ${r} 0 0 0 ${r} ${r}H${x + w - r}a${r} ${r} 0 0 0 ${r} ${-r}V${y + h - low - r}a${r} ${r} 0 0 1 ${-r} ${r}H${x + r}a${r} ${r} 0 0 1 ${-r} ${-r}Z`} fill={SHADE} />
      <path d={`M${x + r + 1} ${y + 2}H${x + w * 0.6}`} stroke={fill === DARK ? 'rgba(255, 255, 255, 0.22)' : SHINE} strokeWidth={1.6} strokeLinecap="round" />
    </>
  );
}

const Pads = ({ xs, ys, square }: { xs: number[]; ys: number[]; square?: boolean }) => (
  <g fill={GOLD}>
    {ys.flatMap((y) => xs.map((x) => (square ? <rect key={`${x} ${y}`} x={x - 1.3} y={y - 1.7} width={2.6} height={3.4} rx={0.6} /> : <circle key={`${x} ${y}`} cx={x} cy={y} r={1.4} />)))}
  </g>
);

const every = (from: number, step: number, count: number) => Array.from({ length: count }, (_, i) => from + i * step);

// Parts that lie along their two leads.
const Axial = ({ fill, band, bandAt = 39 }: { fill: string; band?: string; bandAt?: number }) => (
  <>
    <Legs d="M5 36V22H59V36" />
    <Box x={18} y={15} w={28} h={14} r={5} fill={fill} />
    {band && <rect x={bandAt} y={15} width={3.6} height={14} fill={band} />}
  </>
);

// The 5 mm lens of an LED and of the light sensors that share its shape.
const Lens = ({ fill, children }: { fill: string; children?: ReactNode }) => (
  <>
    <path d="M21 28V15a11 11 0 0 1 22 0V28Z" fill={fill} />
    <path d="M37 5.3A11 11 0 0 1 43 15V28H37Z" fill={SHADE} />
    {children}
    <path d="M25.5 21V15a6.5 6.5 0 0 1 3.4-5.7" fill="none" stroke={SHINE} strokeWidth={2.4} strokeLinecap="round" />
    <rect x={18.5} y={26.5} width={27} height={4.5} rx={2} fill={fill} />
    <rect x={18.5} y={26.5} width={27} height={4.5} rx={2} fill={SHADE} />
  </>
);

function Controller({ pack }: { pack?: string }) {
  // An ESP32 board: its metal module at one end, the USB socket at the other.
  if (pack === 'DEVKITC' || pack === 'DEVKIT-V1' || pack === 'NODEMCU') {
    const out = pack === 'DEVKITC';
    return (
      <>
        {out && <Box x={46} y={14} w={14} h={16} r={1.5} fill={DARK} />}
        <Box x={6} y={7} w={out ? 45 : 52} h={30} fill={DARK} />
        <Pads xs={every(12, 5, out ? 8 : 9)} ys={[10.8, 32]} />
        <rect x={out ? 32 : 36} y={14.5} width={18} height={14} rx={1.5} fill={STEEL} />
        <path d={`M${out ? 35 : 39} 18.5h8M${out ? 35 : 39} 22h5`} stroke="#8b92a3" strokeWidth={1.4} strokeLinecap="round" />
        <rect x={20} y={18} width={6} height={6} rx={1} fill="#4a4f63" />
        <rect x={2.5} y={17} width={9} height={9} rx={2} fill={STEEL} />
      </>
    );
  }
  // An Arduino Mega: a long board with sockets along it and across its end.
  if (pack === 'MEGA')
    return (
      <>
        <Box x={4} y={7} w={57} h={30} fill="#128a96" />
        <rect x={16} y={9} width={34} height={4} rx={1} fill="#171923" />
        <rect x={16} y={31} width={34} height={4} rx={1} fill="#171923" />
        <rect x={53} y={10} width={5} height={24} rx={1} fill="#171923" />
        <rect x={30} y={17} width={10} height={10} rx={1.2} fill={DARK} />
        <rect x={1.5} y={11} width={10} height={9} rx={1} fill={STEEL} />
        <rect x={2.5} y={26} width={9} height={8} rx={1} fill="#171923" />
      </>
    );
  // A micro:bit, its gold edge at the right as beside the breadboard.
  if (pack === 'MICROBIT')
    return (
      <>
        <Box x={12} y={2} w={36} h={40} r={4} fill="#2b2a45" />
        <rect x={41} y={2.5} width={7} height={39} fill={GOLD} />
        {[6, 14, 22, 30, 38].map((y) => (
          <circle key={y} cx={43} cy={y} r={2.2} fill="var(--card)" stroke={GOLD} strokeWidth={1.6} />
        ))}
        {every(23, 3.2, 5).flatMap((x) => every(15.6, 3.2, 5).map((y) => <rect key={`${x} ${y}`} x={x - 0.8} y={y - 0.8} width={1.6} height={1.6} fill="#ff6b5e" />))}
        <rect x={26} y={4.5} width={6} height={6} rx={1} fill={STEEL} />
        <rect x={26} y={33.5} width={6} height={6} rx={1} fill={STEEL} />
      </>
    );
  // The breakout board of a Raspberry Pi: a T with its cable.
  if (pack === 'BREAKOUT40')
    return (
      <>
        <rect x={1} y={6} width={12} height={32} rx={1} fill="#c9ccd3" />
        <path d="M1 10h12M1 14h12M1 18h12M1 22h12M1 26h12M1 30h12M1 34h12" stroke="#a4a9b5" strokeWidth={0.8} />
        <path d="M1 6.6h12" stroke="#d9434b" strokeWidth={1.6} />
        <Box x={11} y={3} w={11} h={38} r={2} fill={DARK} />
        <Box x={20} y={13} w={41} h={18} fill={DARK} />
        <Pads xs={every(24, 3.8, 10)} ys={[16, 28]} />
      </>
    );
  // The 40-pin header of a Raspberry Pi or a Jetson, on a corner of its board.
  if (pack === 'HAT40')
    return (
      <>
        <Box x={3} y={6} w={58} h={33} r={4} fill="#1f8a5b" />
        <rect x={7} y={10} width={50} height={11} rx={1.5} fill="#171923" />
        <Pads xs={every(10.5, 4.8, 10)} ys={[13, 18]} square />
        <rect x={13} y={25} width={10} height={9} rx={1} fill={DARK} />
        <rect x={42} y={26} width={13} height={8} rx={1} fill={STEEL} />
        <path d="M28 27.5h8M28 31.5h5" stroke="#8fd6b6" strokeWidth={1.4} strokeLinecap="round" />
      </>
    );
  // The Pico and the Nano, with the USB socket on the left as in the breadboard.
  const pico = pack === 'PICO';
  return (
    <>
      <Box x={7} y={8} w={51} h={28} fill={pico ? '#1f9d57' : '#1c7fa6'} />
      <Pads xs={every(13, 5, 9)} ys={pico ? [9.8, 33] : [12, 31.5]} square={pico} />
      <rect x={29} y={16.5} width={10.5} height={10.5} rx={1.2} fill={DARK} transform={pico ? undefined : 'rotate(45 34.2 21.8)'} />
      <circle cx={48} cy={21.8} r={2.4} fill={pico ? '#f4f4f8' : '#ffd166'} />
      <rect x={3} y={17} width={10} height={9.5} rx={2} fill={STEEL} />
    </>
  );
}

function ThreeLegs({ pack }: { pack?: string }) {
  if (pack === 'TO-18')
    // A metal can with a tab on its rim.
    return (
      <>
        <Legs d="M25 30V42M32 30V42M39 30V42" />
        <rect x={12} y={25} width={10} height={5} rx={1} fill="#a9afbe" />
        <Box x={20} y={7} w={24} h={20} r={5} fill={STEEL} />
        <rect x={17} y={25} width={30} height={5} rx={2} fill="#a9afbe" />
      </>
    );
  if (pack === 'TO-220')
    return (
      <>
        <Legs d="M24 30V42M32 30V42M40 30V42" />
        <rect x={19} y={2} width={26} height={16} rx={2} fill={STEEL} />
        <circle cx={32} cy={8} r={3.2} fill="var(--card)" />
        <Box x={19} y={14} w={26} h={18} r={2} fill={DARK} />
        <path d="M24 21H36M24 25H32" stroke={PRINT} strokeWidth={1.6} strokeLinecap="round" />
      </>
    );
  if (pack === 'TO-225')
    return (
      <>
        <Legs d="M25 30V42M32 30V42M39 30V42" />
        <Box x={19} y={4} w={26} h={28} r={2.5} fill={DARK} />
        <circle cx={32} cy={12} r={3.4} fill="var(--card)" />
        <path d="M25 21H38M25 25H34" stroke={PRINT} strokeWidth={1.6} strokeLinecap="round" />
      </>
    );
  return (
    <>
      <Legs d="M25 26V32L20 36V42M32 26V42M39 26V32L44 36V42" />
      <path d="M18 27V16C18 0 46 0 46 16V27Z" fill="#1d202b" stroke="var(--chip-edge)" />
      <rect x={18} y={12} width={28} height={16} rx={1.5} fill={DARK} />
      <path d="M23 17.5H38M23 22H33" stroke={PRINT} strokeWidth={1.6} strokeLinecap="round" />
    </>
  );
}

function Resistor({ bands }: { bands: string[] }) {
  return (
    <>
      <Legs d="M4 36V22H60V36" />
      <rect x={20} y={15} width={24} height={14} fill="#e9d3a4" />
      <rect x={13} y={12.5} width={12} height={19} rx={5} fill="#e9d3a4" />
      <rect x={39} y={12.5} width={12} height={19} rx={5} fill="#e9d3a4" />
      {bands.map((b, i) => {
        const end = i === 0 || i === 3;
        return <rect key={i} x={i === 3 ? 43.5 : 17 + i * 6.2} y={end ? 12.5 : 15} width={3.6} height={end ? 19 : 14} fill={BAND[b]} />;
      })}
      <path d="M13 26.5a5 5 0 0 0 5 5H20q3 0 5-2.5H39q2 2.5 5 2.5H46a5 5 0 0 0 5-5Z" fill={SHADE} />
      <path d="M17.5 15.8H22M27 17.6H37M42.5 15.8H46" stroke={SHINE} strokeWidth={1.8} strokeLinecap="round" />
    </>
  );
}

function Wire({ colour, label }: { colour?: string; label?: string }) {
  const c = WIRE[colour ?? 'other'] ?? WIRE.other;
  // A jumper wire loops over; a flat wire is bent square, to lie on the board.
  const flat = label?.startsWith('Flat');
  const d = flat ? 'M10 32V18H54V32' : 'M11 28C11 -2 53 -2 53 28';
  const ends = flat ? 'M10 39V32M54 39V32' : 'M11 41V34M53 41V34';
  return (
    <>
      <Legs d={ends} />
      {colour === 'black' && <path d={d} fill="none" stroke="var(--rim)" strokeWidth={6.6} strokeLinecap="round" strokeLinejoin="round" />}
      <path d={d} fill="none" stroke={c} strokeWidth={4.8} strokeLinecap="round" strokeLinejoin="round" />
      {!flat && (
        <>
          <Box x={7.5} y={25} w={7} h={11} r={1.5} fill={DARK} />
          <Box x={49.5} y={25} w={7} h={11} r={1.5} fill={DARK} />
        </>
      )}
      {/* A crocodile clip, for a ring of a micro:bit. */}
      {label?.startsWith('Crocodile') && (
        <>
          <Box x={6} y={22} w={10} h={11} r={3} fill={c} />
          <path d="M8 33L9.5 43M14 33L12.5 43" stroke={STEEL} strokeWidth={2.6} strokeLinecap="round" />
        </>
      )}
      {/* A female end, for a board's pin: longer, with an opening in place of the metal tip. */}
      {label?.startsWith('Female-to-male') && (
        <>
          <Box x={6} y={24} w={10} h={18} r={1.5} fill={DARK} />
          <rect x={9} y={37} width={4} height={5} fill={GOLD} />
        </>
      )}
    </>
  );
}

// A little board from a starter kit: its board from above, pins at the bottom, with what stands on it, as big as
// they are beside each other.
function Module({ board }: { board: KitItem['board'] }) {
  const { across, deep, pins, holds = [], print = [], bare, header } = board ?? { across: 40, deep: 20, pins: 4, bare: undefined, header: undefined };
  const blocks = holds.flatMap((t) => t.pins ?? []).length;
  // A part with wires of its own has those; a board only the pins of its header.
  const count = header === 'none' && !bare ? 0 : pins - blocks;
  const k = Math.min(56 / across, 32 / deep);
  const [x0, y0] = [32 - (across * k) / 2, 3 + (32 - deep * k) / 2];
  return (
    <>
      {Array.from({ length: count }, (_, i) => 4 * i - 2 * (count - 1)).map((x) => (
        <path key={x} d={`M${32 + x} ${y0 + deep * k}v6`} stroke={bare ? '#8d939a' : '#c9a85a'} strokeWidth={1.8} />
      ))}
      {!bare && <rect x={x0} y={y0} width={across * k} height={deep * k} rx={1.5} fill={BOARD_FACE[board?.colour ?? 'blue'].top} />}
      {print.map((p, i) => p.draw === 'strips' && (
        <path key={i} d={Array.from({ length: Math.min(p.count, 5) }, (_, n, of = Math.min(p.count, 5)) => `M${x0 + (p.x + (p.across * (n + 0.5)) / of - p.across / 2) * k} ${y0 + (p.y - p.deep / 2) * k}v${p.deep * k}`).join('')} stroke={TONE.metal} strokeWidth={(p.across * k) / Math.min(p.count, 5) / 2} />
      ))}
      {print.map((p, i) => p.draw === 'coil' && (
        <rect key={i} x={x0 + (p.x - p.across / 2) * k} y={y0 + (p.y - p.deep / 2) * k} width={p.across * k} height={p.deep * k} rx={1.5} fill="none" stroke={BOARD_FACE[board?.colour ?? 'blue'].edge} strokeWidth={1.6} />
      ))}
      {holds.filter((t) => !t.under && t.shape !== 'smd').map((t, i) => {
        const b = thingBox(t);
        const [x, y, wide, high] = [x0 + b.x0 * k, y0 + b.y0 * k, (b.x1 - b.x0) * k, (b.y1 - b.y0) * k];
        const fill = TONE[toneOf(t)];
        if (t.shape === 'can' || t.shape === 'mic') {
          return (
            <g key={i}>
              <circle cx={x + wide / 2} cy={y + wide / 2} r={wide / 2} fill={fill} />
              <circle cx={x + wide / 2} cy={y + wide / 2} r={wide * 0.4} fill="#2b2d30" />
            </g>
          );
        }
        if (t.shape === 'gearmotor') {
          // Its shaft across the gearbox, and the motor at the end its wires are at.
          const mid = x + wide / 2;
          return (
            <g key={i}>
              <rect x={x} y={y + high * 0.11} width={wide} height={high * 0.06} fill={TONE.white} stroke="var(--rim)" strokeWidth={0.4} />
              <rect x={mid - wide * 0.24} y={y + high * 0.5} width={wide * 0.48} height={high * 0.5} rx={1} fill={TONE.metal} />
              <rect x={mid - wide * 0.3} y={y} width={wide * 0.6} height={high * 0.6} rx={1.5} fill={fill} />
            </g>
          );
        }
        if (t.shape === 'servo') {
          // Its ears at both ends, and the horn along its body, over the far one.
          return (
            <g key={i}>
              <rect x={x + wide * 0.05} y={y} width={wide * 0.9} height={high} rx={0.8} fill={fill} opacity={0.75} />
              <rect x={x} y={y + high * 0.15} width={wide} height={high * 0.7} rx={1} fill={fill} />
              <path d={`M${x + wide / 2} ${y + high * 0.06}V${y + high * 0.6}`} stroke={TONE.white} strokeWidth={wide * 0.2} strokeLinecap="round" />
            </g>
          );
        }
        if (t.shape === 'stepper') {
          return (
            <g key={i}>
              <circle cx={x + wide / 2} cy={y + high / 2} r={wide / 2} fill={fill} />
              <circle cx={x + wide / 2} cy={y + high * 0.24} r={wide * 0.1} fill={TONE.brass} />
              <rect x={x + wide * 0.25} y={y + high * 0.84} width={wide * 0.5} height={high * 0.18} fill={TONE.blue} />
            </g>
          );
        }
        if (t.shape === 'cell') {
          return (
            <g key={i}>
              <circle cx={x + wide / 2} cy={y + wide / 2} r={wide / 2} fill={TONE.dark} />
              <circle cx={x + wide / 2} cy={y + wide / 2} r={wide * 0.42} fill={TONE.metal} />
            </g>
          );
        }
        if (t.shape === 'lcd' || t.shape === 'glass' || t.shape === 'digits') {
          // Its window, or its digits as bars along the longer side.
          const along = high > wide;
          const [inX, inY] = t.shape === 'lcd' ? (along ? [0.16, 0.06] : [0.06, 0.16]) : [0.1, t.shape === 'glass' ? 0.24 : 0.1];
          return (
            <g key={i}>
              <rect x={x} y={y} width={wide} height={high} rx={0.8} fill={fill} />
              {t.shape !== 'digits' ? (
                <rect x={x + wide * inX} y={y + high * inY} width={wide * (1 - 2 * inX)} height={high * (1 - 2 * inY)} fill={t.shape === 'lcd' ? '#2f5bc0' : '#39435e'} />
              ) : (
                Array.from({ length: t.count! }, (_, n) => (n + 0.5) / t.count!).map((n) => (
                  <rect key={n} x={along ? x + wide * 0.22 : x + wide * n - wide * 0.07} y={along ? y + high * n - high * 0.07 : y + high * 0.22} width={wide * (along ? 0.56 : 0.14)} height={high * (along ? 0.14 : 0.56)} fill="none" stroke="#e8473d" strokeWidth={0.9} />
                ))
              )}
            </g>
          );
        }
        if (t.shape === 'buzzer') {
          return (
            <g key={i}>
              <circle cx={x + wide / 2} cy={y + wide / 2} r={wide / 2} fill={fill} stroke="#fff3" strokeWidth={0.6} />
              <circle cx={x + wide / 2} cy={y + wide / 2} r={wide * 0.12} fill="#000" stroke="#fff5" strokeWidth={0.5} />
            </g>
          );
        }
        if (t.shape === 'pixel') {
          return (
            <g key={i}>
              <rect x={x} y={y} width={wide} height={high} rx={0.6} fill={fill} stroke="#0003" strokeWidth={0.6} />
              <circle cx={x + wide / 2} cy={y + high / 2} r={wide * 0.36} fill="#d9d6c4" stroke="#0004" strokeWidth={0.4} />
            </g>
          );
        }
        if (t.shape === 'dots') {
          const dots = Array.from({ length: t.count! }, (_, n) => (n + 0.5) / t.count!);
          return (
            <g key={i}>
              <rect x={x} y={y} width={wide} height={high} rx={0.8} fill={fill} />
              {dots.flatMap((u) => dots.map((v) => <circle key={`${u} ${v}`} cx={x + wide * u} cy={y + high * v} r={(wide / t.count!) * 0.36} fill="#e3ded7" />))}
            </g>
          );
        }
        if (t.shape === 'grille') {
          return (
            <g key={i}>
              <rect x={x} y={y} width={wide} height={high} rx={1} fill={fill} stroke="#0003" strokeWidth={0.6} />
              <path d={[0.18, 0.34, 0.5, 0.66, 0.82].map((n) => `M${x + wide * 0.15} ${y + high * n}h${wide * 0.7}`).join('')} stroke={TONE.dark} strokeWidth={high * 0.08} />
            </g>
          );
        }
        const rx = ['post', 'shaft', 'dome', 'lens', 'lamp', 'cap', 'capacitor', 'led', 'crystal', 'mic', 'basket', 'tube'].includes(t.shape) ? Math.min(wide, high) / 2 : 1;
        return <rect key={i} x={x} y={y} width={wide} height={high} rx={rx} fill={fill} stroke="#0003" strokeWidth={0.6} />;
      })}
    </>
  );
}

type Drawn = Pick<KitItem, 'kind' | 'bands' | 'colour' | 'pack' | 'board'> & { label?: string };

function Body({ item }: { item: Drawn }) {
  switch (item.kind) {
    case 'board':
      return (
        <>
          {/* White in either theme, like the real board and the one in 3D. */}
          <rect x={3} y={6} width={58} height={32} rx={4} fill="var(--board-face)" stroke="#b9afe0" />
          <path d="M8 10H56" stroke="#d93b3b" strokeWidth={1.8} strokeLinecap="round" />
          <path d="M8 34H56" stroke="#2f6fd6" strokeWidth={1.8} strokeLinecap="round" />
          <rect x={3.5} y={20.5} width={57} height={3} fill="#cfc8ec" />
          {[14, 17.5, 26.5, 30].map((y) => (
            <path key={y} d={`M9 ${y}H56`} stroke="var(--board-hole)" strokeWidth={1.9} strokeLinecap="round" strokeDasharray="0 4.6" />
          ))}
        </>
      );
    case 'supply':
      return (
        <>
          <Box x={8} y={6} w={48} h={31} r={5} fill="#6a5acd" />
          <rect x={14} y={12} width={22} height={11} rx={2} fill="#1b1836" />
          <path d="M18 17.5h4M25 17.5h7" stroke="#fbbf24" strokeWidth={2.4} strokeLinecap="round" />
          <circle cx={47} cy={17.5} r={5} fill="#efeafd" />
          <path d="M47 17.5L49.5 14" stroke="#1b1836" strokeWidth={1.8} strokeLinecap="round" />
          <circle cx={19} cy={30} r={3} fill="#ec3f38" />
          <circle cx={30} cy={30} r={3} fill="#14151d" />
        </>
      );
    case 'ic':
      return (
        <>
          <Legs d="M15 9V4M24 9V4M33 9V4M42 9V4M51 9V4M15 35V40M24 35V40M33 35V40M42 35V40M51 35V40" />
          <Box x={9} y={8} w={48} h={28} fill={DARK} />
          <path d="M9 17.5a4.5 4.5 0 0 1 0 9Z" fill="var(--card)" />
          <circle cx={15} cy={31} r={1.6} fill={PRINT} />
          <path d="M22 19H46M22 24.5H38" stroke={PRINT} strokeWidth={1.8} strokeLinecap="round" />
        </>
      );
    case 'controller':
      return <Controller pack={item.pack} />;
    case 'module':
      return <Module board={item.board} />;
    case 'usb':
      return (
        <>
          <path d="M14 14H34a7 7 0 0 1 0 14H26a5 5 0 0 0 0 9H48" fill="none" stroke="#6a5acd" strokeWidth={3.6} strokeLinecap="round" />
          <rect x={2} y={9.5} width={7} height={9} rx={1} fill={STEEL} />
          <Box x={8} y={7} w={12} h={14} fill={DARK} />
          <rect x={54} y={33} width={7} height={8} rx={2} fill={STEEL} />
          <Box x={43} y={31} w={12} h={12} fill={DARK} />
        </>
      );
    case 'adapter':
      return (
        <>
          <Box x={11} y={2} w={42} h={40} fill="#7a4fc4" />
          <Pads xs={every(18, 9.3, 4)} ys={[7, 36]} />
          <Legs d="M25 12v4M29.7 12v4M34.3 12v4M39 12v4M25 28v4M29.7 28v4M34.3 28v4M39 28v4" />
          <Box x={20} y={14.5} w={24} h={14.5} r={2} fill={DARK} />
          <circle cx={24} cy={25} r={1.3} fill={PRINT} />
        </>
      );
    case 'resistor':
      return <Resistor bands={item.bands ?? []} />;
    case 'inductor':
      return (
        <>
          <Axial fill="#3fb5a3" />
          {[23, 29, 35].map((x, i) => (
            <rect key={x} x={x} y={15} width={3.4} height={14} fill={['#7a4a1e', '#1b1b1b', '#c9a43a'][i]} />
          ))}
        </>
      );
    case 'photoresistor':
      return (
        <>
          <Legs d="M27 30V42M37 30V42" />
          <circle cx={32} cy={18} r={15.5} fill="#d8c9a0" />
          <circle cx={32} cy={18} r={12} fill="#f6ecd0" />
          <path d="M24 12.5H40V16H24V19.8H40V23.5H25" fill="none" stroke="#dd5a37" strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" />
        </>
      );
    case 'thermistor':
      return (
        <>
          <Legs d="M29 26L26 42M35 26L38 42" />
          <path d="M32 4C44 4 45 18 38 26Q32 32 26 26C19 18 20 4 32 4Z" fill="#8d95a6" />
          <path d="M25.5 14a7 7 0 0 1 4-5" fill="none" stroke={SHINE} strokeWidth={2.2} strokeLinecap="round" />
          <circle cx={35.5} cy={13} r={3} fill="#3b74e6" />
        </>
      );
    case 'capacitor':
      return (
        <>
          <Legs d="M26 26V42M38 26V42" />
          <path d="M32 3a14 14 0 0 1 9 24.8L39.5 33H36.5L35 30.5H29L27.5 33H24.5L23 27.8A14 14 0 0 1 32 3Z" fill="#f2a33a" />
          <path d="M22 17a10 10 0 0 1 6-9" fill="none" stroke={SHINE} strokeWidth={2.4} strokeLinecap="round" />
          <path d="M27 18.5V23M31 18.5h3v4.5h-3zM38 23h-2l2-2.5v-2h-2" fill="none" stroke="#6b3f08" strokeWidth={1.3} strokeLinecap="round" strokeLinejoin="round" />
        </>
      );
    case 'capacitor-polarized':
      return (
        <>
          <Legs d="M27 34V43M37 34V40" />
          <Box x={20} y={3} w={24} h={33} r={4} fill="#3b4fa8" />
          <rect x={35.5} y={3.5} width={6} height={32} fill="#dfe3f2" />
          <path d="M37 10h3M37 19h3M37 28h3" stroke="#3b4fa8" strokeWidth={1.8} strokeLinecap="round" />
        </>
      );
    case 'led':
      return (
        <>
          <Legs d="M27 30V43M37 30V39" />
          <Lens fill={LED[item.colour ?? 'red'] ?? LED.red} />
        </>
      );
    case 'photodiode':
    case 'phototransistor':
      // A clear lens. The short leg is on the flat side: the cathode, or the collector.
      return (
        <>
          <Legs d={item.kind === 'photodiode' ? 'M27 30V43M37 30V39' : 'M27 30V39M37 30V43'} />
          <Lens fill="#cfdcec">
            <rect x={28.5} y={18} width={7} height={5} rx={1} fill={DARK} />
          </Lens>
        </>
      );
    case 'battery':
      // A 9 V battery: its two snaps on top, the small round one plus.
      return (
        <>
          <rect x={22} y={4} width={7} height={7} rx={2} fill={STEEL} />
          <path d="M34 4H42V11H34Z" fill={STEEL} />
          <path d="M36.5 4V11M39.5 4V11" stroke="#8b92a3" strokeWidth={1.2} />
          <Box x={18} y={9} w={28} h={33} r={3} fill={DARK} />
          <rect x={18} y={24} width={28} height={12} fill="#f5a524" />
          <path d="M25.5 15v5M23 17.5h5M36 17.5h5" stroke="#fff" strokeWidth={1.6} strokeLinecap="round" />
        </>
      );
    case 'lamp':
      return (
        <>
          <Legs d="M28 32V43M36 32V43" />
          <circle cx={32} cy={15} r={12.5} fill="#ffe59a" />
          <path d="M29 27V17L32 20.5L35 17V27" fill="none" stroke="#e07a1f" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
          <path d="M23.5 14a8.5 8.5 0 0 1 5-7" fill="none" stroke="#fff" strokeOpacity={0.8} strokeWidth={2.2} strokeLinecap="round" />
          <Box x={26} y={25} w={12} h={8} r={1.5} fill={STEEL} />
        </>
      );
    case 'microphone':
      return (
        <>
          <Legs d="M28 33V42M36 33V42" />
          <Box x={17} y={12} w={30} h={22} r={4} fill={STEEL} />
          <rect x={20} y={8} width={24} height={7} rx={3} fill={DARK} />
        </>
      );
    case 'transistor':
    case 'mosfet':
    case 'jfet':
    case 'scr':
    case 'triac':
    case 'put':
    case 'ujt':
    case 'regulator':
    case 'sensor':
      return <ThreeLegs pack={item.pack} />;
    case 'potentiometer':
      return (
        <>
          <Legs d="M23 32V42M32 32V42M41 32V42" />
          <Box x={15} y={5} w={34} h={29} fill="#2f6fd6" />
          <circle cx={32} cy={19} r={9} fill="#f1f3fa" />
          <path d="M32 19L37 13.5" stroke="#2f6fd6" strokeWidth={3} strokeLinecap="round" />
        </>
      );
    case 'switch':
      return (
        <>
          <Legs d="M22 32V42M32 32V42M42 32V42" />
          <Box x={21} y={3} w={10} h={16} r={2} fill={DARK} />
          <Box x={11} y={15} w={42} h={19} fill={STEEL} />
        </>
      );
    case 'button':
      return (
        <>
          <Legs d="M14 12H7V16M14 32H7V36M50 12H57V16M50 32H57V36" />
          <Box x={12} y={3} w={40} h={38} r={5} fill={DARK} />
          <circle cx={32} cy={23} r={12} fill="#4d35ad" />
          <circle cx={32} cy={21} r={12} fill="#7a5fe0" />
          <path d="M24.5 19a8 8 0 0 1 5-5.5" fill="none" stroke={SHINE} strokeWidth={2.2} strokeLinecap="round" />
        </>
      );
    case 'display':
      return (
        <>
          <Box x={16} y={1} w={32} h={42} fill={DARK} />
          <path d="M26 8H38M26 22H38M26 36H38M24 10V20M40 10V20M24 24V34M40 24V34" stroke="#ff5a4e" strokeWidth={3} strokeLinecap="round" />
          <circle cx={44.5} cy={37.5} r={1.6} fill="#ff5a4e" />
        </>
      );
    case 'buzzer':
      return (
        <>
          <Legs d="M26 34V43M38 34V40" />
          <Box x={13} y={10} w={38} h={26} r={4} fill={DARK} />
          <ellipse cx={32} cy={11} rx={19} ry={6.5} fill="#3d4256" />
          <ellipse cx={32} cy={11} rx={4} ry={1.8} fill="#0c0d14" />
          <path d="M18.5 24h7M22 20.5v7" stroke="#fff" strokeWidth={2} strokeLinecap="round" />
        </>
      );
    case 'dipswitch':
      // From above, a white slider in each window.
      return (
        <>
          <Box x={6} y={8} w={52} h={28} fill="#e0463e" />
          {[11.5, 22.5, 33.5, 44.5].map((x, i) => (
            <g key={x}>
              <rect x={x} y={13} width={8} height={17} rx={1.5} fill="#1b1836" />
              <rect x={x + 1.2} y={i % 2 ? 14.2 : 21.5} width={5.6} height={7.4} rx={1} fill="#fff" />
            </g>
          ))}
        </>
      );
    case 'relay':
      // From the side, its legs further apart at the coil end on the left.
      return (
        <>
          <Legs d="M19 34V42M31 34V42M38.5 34V42M46 34V42" />
          <Box x={11} y={4} w={42} h={32} r={3} fill="#2f6fd6" />
          <path d="M18 13H46M18 19H38M18 25H30" stroke="#dce7fd" strokeWidth={2} strokeLinecap="round" />
        </>
      );
    case 'speaker':
      return (
        <>
          <Legs d="M27 34V42M37 34V42" />
          <circle cx={32} cy={19} r={18} fill={DARK} stroke="var(--chip-edge)" />
          <circle cx={32} cy={19} r={13.5} fill="#565d75" />
          <circle cx={32} cy={19} r={6} fill="#1b1d28" />
          <path d="M22 17a10.5 10.5 0 0 1 6-7" fill="none" stroke={SHINE} strokeWidth={1.8} strokeLinecap="round" />
        </>
      );
    case 'zener':
      return <Axial fill="#e0703a" band="#1b1b1b" />;
    case 'diac':
      return <Axial fill="#3b74e6" />;
    case 'diode':
      return <Axial fill={DARK} band="#e3e6ef" />;
    case 'wire':
      return <Wire colour={item.colour} label={item.label} />;
  }
}

export function PartIcon({ item, size = 56 }: { item: Drawn; size?: number }) {
  return (
    <svg width={size} height={(size * 44) / 64} viewBox="0 0 64 44" aria-hidden="true">
      <Body item={item} />
    </svg>
  );
}
