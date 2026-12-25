// The start page's LED project, in the words of the page. The holes are those the build guide gives for
// the same circuit (fixtures/circuits/first-light.json): web/test/first-led.test.ts holds the two together.

export interface LedStep {
  title: string;
  // The holes, for the steps that have any.
  at?: string;
  why: string;
}

export const LED_STEPS: LedStep[] = [
  { title: 'Get your parts', why: 'One green LED, a 330 Ω resistor, two jumper wires, a breadboard and a 5 V supply.' },
  { title: 'Place the resistor', at: 'b5 and b9', why: "It keeps the current small, about 9 mA, so the LED doesn't burn out. Either way round works." },
  { title: 'Place the LED', at: 'e5 and e6', why: 'The long leg goes in e5, under the resistor. An LED works only one way round.' },
  { title: 'Wire it to ground', at: 'a6 and the blue rail', why: "The five holes of a column are joined inside the board, so this wire meets the LED's short leg." },
  { title: 'Wire it to 5 V', at: 'a9 and the red rail', why: "This wire meets the resistor's other leg. Look over every hole before the power goes on." },
  { title: 'Power on', at: '5 V on red, ground on blue', why: 'Current runs through the resistor, then the LED, and back to ground. It lights!' },
];
