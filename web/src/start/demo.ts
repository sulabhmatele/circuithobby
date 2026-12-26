// The example on the start page: how the hello LED goes from words to a lit LED, scene by scene. It is
// written by hand and nothing in it asks an AI, and the page says so. The holes and the parts are the real
// ones: a test holds them against the build of the project (web/test/demo.test.ts). Its pictures are made by
// scripts/project-pictures.mjs.

export const DEMO_PROJECT = 'first-light';

export type Scene = {
  // The short name under the picture, and how long the scene stays, in ms.
  name: string;
  lasts: number;
} & (
  | { kind: 'say'; want: string; have?: string[] }
  | { kind: 'plan'; steps: string[] }
  | { kind: 'list'; items: { name: string; have: boolean }[] }
  // `step`: which step of the build the picture shows.
  | { kind: 'build'; step: number; title: string; text: string }
  | { kind: 'help'; ask: string; answer: string }
);

const WANT = "I've never built anything. I want to light up an LED.";

export const SCENES: Scene[] = [
  { kind: 'say', name: 'You say what you want to make', lasts: 7000, want: WANT },
  { kind: 'say', name: 'You add the parts you have', lasts: 6500, want: WANT, have: ['Breadboard', 'Green LED', '330 Ω resistor'] },
  { kind: 'plan', name: 'AI plans it and checks the wiring', lasts: 8500, steps: ['Thinking it through', 'Looking up the parts', 'Checking the wiring'] },
  {
    kind: 'list',
    name: 'You see what is still missing',
    lasts: 8000,
    items: [
      { name: 'Breadboard', have: true },
      { name: 'Green LED', have: true },
      { name: '330 Ω resistor', have: true },
      { name: 'Jumper wires', have: false },
      { name: '5 V battery or power supply', have: false },
    ],
  },
  { kind: 'build', name: 'You build it one part at a time', lasts: 8000, step: 1, title: 'Place the resistor', text: 'One leg in b5, the other in b9. Either way round works.' },
  { kind: 'build', name: 'You build it one part at a time', lasts: 8000, step: 2, title: 'Place the LED', text: 'Long leg in e5, short leg in e6.' },
  { kind: 'build', name: 'You build it one part at a time', lasts: 8000, step: 4, title: 'Add two wires', text: 'Black from a6 to the blue rail. Red from a9 to the red rail.' },
  { kind: 'help', name: 'Stuck? AI helps you find out why', lasts: 14_000, ask: "It's all in, but my LED stays dark.", answer: 'Most likely the LED is the wrong way round. Take the power off, then check that its long leg is in e5. If it is in e6, turn the LED round.' },
  { kind: 'build', name: 'It works', lasts: 7000, step: 7, title: 'Your first light', text: 'The LED lights up and stays on.' },
];

export const pictureOf = (step: number): string => `/demo/${DEMO_PROJECT}-${step}.webp`;

// How much of a text has been typed `t` ms into it.
export const typedBy = (text: string, t: number, each = 65): string => text.slice(0, Math.max(0, Math.floor(t / each)));
