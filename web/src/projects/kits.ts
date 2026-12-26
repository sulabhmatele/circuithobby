// Well-known starter kits, and which of the parts asked about are in them. Read from each maker's own list
// or lesson book (2026-12-26). The makers have nothing to do with this site.

export interface Kit {
  id: string;
  name: string;
  // The maker's page or book with what is in it.
  url: string;
  // As in PARTS.
  parts: string[];
  // The resistors in it, with how many of each. Left out where the maker's list doesn't say.
  resistors?: Record<string, number>;
  // What someone needs beside the kit.
  add?: string;
  // The board and what it runs on, with no electronic parts: by itself nothing here can be made with it.
  boardOnly?: true;
}

const BASICS = ['resistor', 'led', 'B3F-1000', '3296W'];

export const KITS: Kit[] = [
  {
    id: 'arduino-starter',
    name: 'Arduino Starter Kit',
    url: 'https://store.arduino.cc/collections/kits/products/arduino-starter-kit-multi-language',
    parts: ['ARDUINO-UNO', ...BASICS],
    resistors: { '220': 20, '560': 5, '1k': 5, '4.7k': 5, '10k': 20, '1M': 5, '10M': 5 },
  },
  {
    // Its page has no full list. The parts are those of the maker's lesson book (V1.0.2017.7.9), and how many
    // resistors there are is from a university's inventory of the kit.
    id: 'elegoo-super',
    name: 'ELEGOO UNO R3 Super Starter Kit',
    url: 'https://elegoo.com/collections/materials/products/elegoo-uno-r3-super-starter-kit',
    parts: ['ARDUINO-UNO', ...BASICS, 'photoresistor', 'AI-1223-TWT-5V-2-R', 'PN2222A', 'HC-SR04', 'SG90', 'DHT11'],
    resistors: { '10': 10, '100': 10, '220': 30, '330': 10, '1k': 10, '2k': 10, '5.1k': 10, '10k': 10, '100k': 10, '1M': 10 },
  },
  {
    id: 'sunfounder-raphael',
    name: 'SunFounder Raphael Kit',
    url: 'https://docs.sunfounder.com/projects/raphael-kit',
    parts: [...BASICS, 'photoresistor', 'AI-1223-TWT-5V-2-R', 'HC-SR501', 'HC-SR04', 'DHT11', 'SG90', 'LCD1602-I2C', 'RC522'],
    add: 'It has a camera but no Raspberry Pi, so tick yours too.',
  },
  // The plain CanaKit starter kits have a case, a card and a power supply, but nothing to build with.
  {
    id: 'canakit-pi-4-ultimate',
    name: 'CanaKit Raspberry Pi 4 Ultimate Kit',
    url: 'https://www.canakit.com/raspberry-pi-4-ultimate-kit.html',
    parts: ['RPI-4B', 'RPI-BREAKOUT', 'resistor', 'led', 'B3F-1000'],
    resistors: { '220': 10, '10k': 5 },
    add: 'CanaKit’s plain Starter Kit has none of the electronic parts.',
  },
  {
    id: 'canakit-pi-3-ultimate',
    name: 'CanaKit Raspberry Pi 3 Ultimate Kit',
    url: 'https://www.canakit.com/raspberry-pi-3-ultimate-kit.html',
    parts: ['RPI-3B', 'RPI-BREAKOUT', 'resistor', 'led', 'B3F-1000'],
    resistors: { '220': 10, '10k': 5 },
    add: 'CanaKit’s plain Starter Kit has none of the electronic parts.',
  },
  {
    id: 'jetson-orin-nano',
    name: 'Jetson Orin Nano Developer Kit',
    url: 'https://docs.nvidia.com/jetson/orin-nano-devkit/user-guide/latest/quick_start.html',
    parts: ['JETSON-ORIN-NANO'],
    add: 'It has no electronic parts, so tick those you have too.',
    boardOnly: true,
  },
  {
    id: 'jetson-nano',
    name: 'Jetson Nano Developer Kit',
    url: 'https://developer.nvidia.com/embedded/learn/get-started-jetson-nano-devkit',
    parts: ['JETSON-NANO'],
    add: 'It has no electronic parts, so tick those you have too.',
    boardOnly: true,
  },
];
