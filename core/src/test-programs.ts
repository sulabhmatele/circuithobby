// Small programs that test one thing each, for a finished build that does nothing: is the board alive,
// does each output come on, does each input change, is the camera seen. They are written here from
// the circuit's own pins, with no AI. A pin is only ever switched on when what it is wired to is
// something a pin drives, such as an LED or a transistor; any other is left alone.

import { withBoardPower } from './boards.ts';
import { cameraGuide } from './cameras.ts';
import type { Catalog, CatalogEntry } from './catalog.ts';
import type { Circuit } from './circuit.ts';
import { netInWords } from './describe.ts';

export interface TestProgram {
  id: 'board' | 'outputs' | 'inputs' | 'i2c' | 'camera' | 'camera-program';
  // The board it runs on.
  ref: string;
  title: string;
  // "Terminal" is commands to type, one by one.
  language: 'Terminal' | 'Python' | 'MicroPython' | 'Arduino C++';
  code: string;
  // What happens when all is well, and what else it may show.
  see: string;
  wrong: string[];
  links?: { title: string; url: string }[];
}

type Use = 'output' | 'input' | 'analog';
export interface UsedPin {
  name: string;
  // The number on the board's header.
  number: number;
  use?: Use;
  // An input whose button or switch joins it to ground, so it needs a pull-up.
  toGround?: boolean;
  to: string;
}

const DRIVEN = new Set(['transistor', 'mosfet', 'relay', 'buzzer', 'speaker', 'display', 'scr', 'triac']);
const PRESSED = new Set(['button', 'switch', 'dipswitch']);
const SENSED_KINDS = new Set(['photoresistor', 'thermistor', 'photodiode', 'phototransistor', 'microphone']);
const SENSED = new Set(['potentiometer', 'sensor']);

const WORDS: Record<string, string> = { led: 'LED', lamp: 'lamp', photoresistor: 'light sensor', thermistor: 'thermistor', microphone: 'microphone', button: 'button', switch: 'switch', potentiometer: 'knob', sensor: 'sensor', transistor: 'transistor', mosfet: 'MOSFET', relay: 'relay', buzzer: 'buzzer', speaker: 'speaker', display: 'display' };

const refOf = (pin: string) => pin.slice(0, pin.indexOf('.'));

// What each pin of a board is for, from what it reaches through resistors.
export function usedPins(drawn: Circuit, catalog: Catalog, ref: string): UsedPin[] {
  const c = withBoardPower(drawn, catalog);
  const entryOf = (r: string) => {
    const part = c.parts.find((p) => p.ref === r);
    return part?.part ? catalog.entry(part.part) : undefined;
  };
  const held = new Map(c.supplies.map((s) => [s.net, s.volts]));
  const netOf = (pin: string) => c.nets.find((n) => n.pins.includes(pin));
  const board = entryOf(ref);
  if (!board) return [];
  return board.pins.flatMap((pin): UsedPin[] => {
    const from = netOf(`${ref}.${pin.name}`);
    if (pin.type !== 'input-output' && pin.type !== 'input') return [];
    if (!from || from.pins.length < 2 || held.has(from.name)) return [];
    const found = new Set<Use | 'unknown'>();
    // What it reaches in the end: the LED, and not the resistor before it.
    const ends = new Set<string>();
    let toGround = false;
    const seen = new Set([from.name]);
    const nets = [from];
    for (const net of nets) {
      for (const p of net.pins) {
        const r = refOf(p);
        if (r === ref) {
          if (p !== `${ref}.${pin.name}` && net === from && board.pins.find((x) => `${ref}.${x.name}` === p)?.joined !== pin.name && pin.joined === undefined) found.add('unknown');
          continue;
        }
        const part = c.parts.find((x) => x.ref === r);
        if (!part) continue;
        if (part.kind === 'resistor') {
          const next = netOf(p.endsWith('.1') ? `${r}.2` : `${r}.1`);
          if (next && !seen.has(next.name) && !held.has(next.name)) {
            seen.add(next.name);
            nets.push(next);
          }
          continue;
        }
        ends.add(`${WORDS[part.kind === 'ic' ? (entryOf(r)?.family ?? '') : part.kind] ?? ''} ${r}`.trim());
        if (part.kind === 'led' || part.kind === 'lamp') found.add('output');
        else if (SENSED_KINDS.has(part.kind)) found.add('analog');
        else if (part.kind === 'ic') {
          const e = entryOf(r);
          const family = e?.family ?? '';
          if (PRESSED.has(family)) {
            found.add('input');
            toGround ||= c.nets.some((n) => held.get(n.name) === 0 && n.pins.some((x) => refOf(x) === r));
          } else if (SENSED.has(family)) found.add('analog');
          else if (DRIVEN.has(family)) found.add(/\.(B|G|COIL\d|\+|-|\d|[A-G]|DP)$/.test(p) ? 'output' : 'unknown');
          else found.add('unknown');
        }
      }
    }
    // Two things on one pin, one of them read: reading does no harm, so it is read.
    const use = found.has('unknown') ? undefined : found.has('analog') ? 'analog' : found.has('input') ? 'input' : found.has('output') ? 'output' : undefined;
    const to = ends.size ? [...ends].join(', ') : netInWords(drawn, catalog, from.name, `${ref}.${pin.name}`).join(', ');
    return [{ name: pin.name, number: pin.number, ...(use ? { use } : {}), ...(toGround ? { toGround } : {}), to }];
  });
}

type Kind = 'pi' | 'jetson' | 'jetson-4' | 'microbit' | 'pico' | 'arduino' | 'esp32' | 'esp8266';
const KINDS: Record<string, Kind> = {
  'RPI-2B': 'pi',
  'RPI-3B': 'pi',
  'RPI-4B': 'pi',
  'RPI-5': 'pi',
  'RPI-ZERO-2W': 'pi',
  'RPI-BREAKOUT': 'pi',
  'JETSON-ORIN-NANO': 'jetson',
  // The first Jetson Nano, whose last software is JetPack 4.
  'JETSON-NANO': 'jetson-4',
  'MICROBIT-V2': 'microbit',
  'RPI-PICO': 'pico',
  'ARDUINO-UNO': 'arduino',
  'ARDUINO-NANO': 'arduino',
  'ARDUINO-MEGA': 'arduino',
  'ESP32-DEVKITC': 'esp32',
  'ESP32-DEVKIT-V1': 'esp32',
  'NODEMCU-ESP8266': 'esp8266',
};

const digits = (name: string) => name.replace(/\D/g, '');
const lines = (...l: (string | false | undefined)[]) => l.filter((x) => typeof x === 'string').join('\n');
const quote = (s: string) => JSON.stringify(s);
const isAnalog: Record<Kind, (p: UsedPin) => boolean> = {
  pi: () => false,
  jetson: () => false,
  'jetson-4': () => false,
  microbit: (p) => p.use === 'analog',
  pico: (p) => p.use === 'analog' && ['26', '27', '28'].includes(digits(p.name)),
  arduino: (p) => p.use === 'analog' && /^A\d+$/.test(p.name),
  esp32: (p) => p.use === 'analog' && Number(digits(p.name)) >= 32,
  esp8266: (p) => p.use === 'analog' && p.name === 'A0',
};

const C_LANGUAGE = 'Arduino C++' as const;
const SERIAL = { arduino: 9600, esp32: 115200, esp8266: 115200 };
// The name of a pin in an Arduino sketch: 13 for D13, 25 for GPIO25, A0 as it is. D1 of an ESP8266 board is
// not its GPIO1, and stays D1.
const inSketch = (p: UsedPin, kind: Kind) => (kind !== 'esp8266' && /^(D|GPIO)\d+$/.test(p.name) ? digits(p.name) : p.name);

type Written = Omit<TestProgram, 'ref'>;

function boardTest(kind: Kind, pins: UsedPin[]): Written {
  const one = { id: 'board', title: 'Is the board running?' } as const;
  switch (kind) {
    case 'pi': {
      const gpio = pins.filter((p) => /^GP\d+$/.test(p.name)).map((p) => digits(p.name));
      return {
        ...one,
        language: 'Terminal',
        code: lines('vcgencmd get_throttled', gpio.length > 0 && `pinctrl get ${gpio.join(',')}`),
        see: `The first answers throttled=0x0.${gpio.length ? ' The second shows what each pin you use is doing: op is an output, ip an input, hi has voltage, lo has none.' : ''}`,
        wrong: ['Any other number after 0x: the power supply is or was too weak, or the board too hot. Use the supply made for this board.', 'Nothing on the screen at all: try the board with every wire to the breadboard taken off.'],
      };
    }
    case 'jetson':
      return {
        ...one,
        language: 'Terminal',
        code: lines('cat /etc/nv_tegra_release', 'python3 -c "import Jetson.GPIO as GPIO; print(GPIO.model)"'),
        see: 'The first says which software the board has, the second the name of the board.',
        wrong: [
          '"Could not determine Jetson model": run export JETSON_MODEL_NAME=JETSON_ORIN_NANO first, or update Jetson.GPIO.',
          'A pin that stays at 0 V on JetPack 6: it may need to be set up as an output first, or a newer JetPack. See the link.',
        ],
        links: [
          { title: 'NVIDIA forum: could not determine Jetson model', url: 'https://forums.developer.nvidia.com/t/gpio-in-orin-nano-dev-board-with-jp-6-2-1-doesnt-work-by-default-how-to-use-it/342968' },
          { title: 'NVIDIA forum: GPIO output on JetPack 6', url: 'https://forums.developer.nvidia.com/t/gpio-output-not-working-on-jetson-orin-nano-super-p3766-jetpack-6-2/363258' },
        ],
      };
    case 'jetson-4':
      return {
        ...one,
        language: 'Terminal',
        code: lines('cat /etc/nv_tegra_release', 'sudo python3 -c "import Jetson.GPIO as GPIO; print(GPIO.model)"'),
        see: 'The first says which software the board has, the second JETSON_NANO.',
        wrong: [
          'No module named Jetson: sudo apt install python3-pip, then sudo pip3 install Jetson.GPIO.',
          'It switches off by itself: the power supply is too weak. Use 5 V, 4 A in the round socket, with jumper J48 on.',
        ],
        links: [{ title: 'NVIDIA: Jetson.GPIO, how to set it up', url: 'https://github.com/NVIDIA/jetson-gpio' }],
      };
    case 'microbit':
      return {
        ...one,
        language: 'MicroPython',
        code: lines('from microbit import *', '', 'while True:', '    display.show(Image.HEART)', '    print("running")', '    sleep(500)', '    display.clear()', '    sleep(500)'),
        see: 'A heart blinks on its lights.',
        wrong: ['No board found: many USB cables only charge. Try another one.', 'A sad face and a number: there is a mistake in the program, at the line that scrolls past.'],
        links: [{ title: 'The micro:bit Python editor', url: 'https://python.microbit.org' }],
      };
    case 'pico':
      return {
        ...one,
        language: 'MicroPython',
        code: lines('from machine import Pin', 'from time import sleep', '', 'led = Pin("LED", Pin.OUT)', 'while True:', '    led.toggle()', '    print("running")', '    sleep(0.5)'),
        see: 'The small LED on the board blinks, and "running" appears again and again.',
        wrong: ['No board found: many USB cables only charge. Try another one.', 'Still nothing: hold BOOTSEL while you plug it in, and put MicroPython on it again.'],
      };
    case 'arduino':
    case 'esp32':
    case 'esp8266':
      return {
        ...one,
        language: C_LANGUAGE,
        code: lines(
          'void setup() {',
          `  Serial.begin(${SERIAL[kind]});`,
          kind === 'arduino' && '  pinMode(LED_BUILTIN, OUTPUT);',
          '}',
          '',
          'void loop() {',
          '  Serial.println("running");',
          kind === 'arduino' && '  digitalWrite(LED_BUILTIN, HIGH);',
          '  delay(500);',
          kind === 'arduino' && '  digitalWrite(LED_BUILTIN, LOW);',
          kind === 'arduino' && '  delay(500);',
          '}',
        ),
        see: `${kind === 'arduino' ? 'The small LED on the board blinks, and' : 'With'} the Serial Monitor ${kind === 'arduino' ? 'shows' : 'open at'} ${kind === 'arduino' ? `"running" at ${SERIAL[kind]} baud` : `${SERIAL[kind]} baud, "running" appears again and again`}.`,
        wrong: ['The upload fails: check the board and the port under Tools. Many USB cables only charge, so try another one.', 'Strange signs instead of words: the Serial Monitor is set to another speed.'],
      };
  }
}

function outputTest(kind: Kind, all: UsedPin[]): Written | undefined {
  const pins = all.filter((p) => p.use === 'output');
  if (!pins.length) return undefined;
  const base: Pick<Written, 'id' | 'title' | 'see' | 'wrong'> = {
    id: 'outputs',
    title: 'Does each output come on?',
    see: 'Each pin comes on by itself for two seconds, and the screen says which.',
    wrong: ['Nothing comes on: measure that pin against ground while it is on. With voltage there, the fault is on the breadboard. Without, it is the pin, its number or the program.', 'The wrong thing comes on: two wires are swapped.'],
  };
  const table = (key: (p: UsedPin) => string) => pins.map((p) => `    ${key(p)}: ${quote(p.to)},`);
  switch (kind) {
    case 'pi':
      return {
        ...base,
        language: 'Python',
        code: lines('from time import sleep', 'from gpiozero import DigitalOutputDevice', '', '# GPIO number, and what it goes to', 'PINS = {', ...table((p) => digits(p.name)), '}', 'outputs = {n: DigitalOutputDevice(n) for n in PINS}', '', 'while True:', '    for n, to in PINS.items():', '        print(f"GPIO {n} on: {to}")', '        outputs[n].on()', '        sleep(2)', '        outputs[n].off()', '        sleep(0.5)'),
      };
    case 'jetson':
    case 'jetson-4':
      return {
        ...base,
        language: 'Python',
        code: lines('from time import sleep', 'import Jetson.GPIO as GPIO', '', '# Pin number on the header, and what it goes to', 'PINS = {', ...table((p) => String(p.number)), '}', 'GPIO.setmode(GPIO.BOARD)', 'GPIO.setup(list(PINS), GPIO.OUT, initial=GPIO.LOW)', 'try:', '    while True:', '        for n, to in PINS.items():', '            print(f"Pin {n} on: {to}")', '            GPIO.output(n, GPIO.HIGH)', '            sleep(2)', '            GPIO.output(n, GPIO.LOW)', '            sleep(0.5)', 'finally:', '    GPIO.cleanup()'),
      };
    case 'microbit':
      return {
        ...base,
        language: 'MicroPython',
        code: lines('from microbit import *', '', '# Each pin, and what it goes to', 'PINS = [', ...pins.map((p) => `    (pin${digits(p.name)}, ${quote(`${digits(p.name)}: ${p.to}`)}),`), ']', '', 'while True:', '    for pin, to in PINS:', '        print("On:", to)', '        pin.write_digital(1)', '        sleep(2000)', '        pin.write_digital(0)', '        sleep(500)'),
      };
    case 'pico':
      return {
        ...base,
        language: 'MicroPython',
        code: lines('from machine import Pin', 'from time import sleep', '', '# GP number, and what it goes to', 'PINS = {', ...table((p) => digits(p.name)), '}', 'outputs = {n: Pin(n, Pin.OUT, value=0) for n in PINS}', '', 'while True:', '    for n, to in PINS.items():', '        print("GP", n, "on:", to)', '        outputs[n].on()', '        sleep(2)', '        outputs[n].off()', '        sleep(0.5)'),
      };
    case 'arduino':
    case 'esp32':
    case 'esp8266':
      return {
        ...base,
        language: C_LANGUAGE,
        code: lines(
          `const int PINS[] = {${pins.map((p) => inSketch(p, kind)).join(', ')}};`,
          `const char* TO[] = {${pins.map((p) => quote(`${p.name}: ${p.to}`)).join(', ')}};`,
          `const int COUNT = ${pins.length};`,
          '',
          'void setup() {',
          `  Serial.begin(${SERIAL[kind]});`,
          '  for (int i = 0; i < COUNT; i++) pinMode(PINS[i], OUTPUT);',
          '}',
          '',
          'void loop() {',
          '  for (int i = 0; i < COUNT; i++) {',
          '    Serial.println(TO[i]);',
          '    digitalWrite(PINS[i], HIGH);',
          '    delay(2000);',
          '    digitalWrite(PINS[i], LOW);',
          '    delay(500);',
          '  }',
          '}',
        ),
      };
  }
}

function inputTest(kind: Kind, all: UsedPin[]): Written | undefined {
  const pins = all.filter((p) => p.use === 'input' || p.use === 'analog');
  if (!pins.length) return undefined;
  const volts = pins.filter(isAnalog[kind]);
  const plain = pins.filter((p) => !volts.includes(p));
  const base: Pick<Written, 'id' | 'title' | 'see' | 'wrong'> = {
    id: 'inputs',
    title: 'Does each input change?',
    see: `Press, turn or cover each part: its line changes.${volts.length ? ' A voltage goes up and down with it.' : ''}`,
    wrong: ['A line that never changes: that part is in the wrong holes, or its wire to ground or to the supply is missing. A button that always reads pressed is turned a quarter.', 'It jumps about by itself: nothing holds the pin. A resistor or a wire is loose.'],
  };
  switch (kind) {
    case 'pi':
      return {
        ...base,
        language: 'Python',
        // GPIO 2 and 3 have a pull-up on the board itself, and gpiozero takes nothing else there.
        code: lines('from time import sleep', 'from gpiozero import DigitalInputDevice', '', '# What each GPIO goes to, and if it is pulled up', 'PINS = {', ...pins.map((p) => `    ${digits(p.name)}: (${quote(p.to)}, ${p.toGround || ['2', '3'].includes(digits(p.name)) ? 'True' : 'False'}),`), '}', 'inputs = {n: DigitalInputDevice(n, pull_up=up) for n, (to, up) in PINS.items()}', '', 'while True:', '    print("   ".join(f"GPIO {n} ({PINS[n][0]}): {\'on\' if d.is_active else \'off\'}" for n, d in inputs.items()))', '    sleep(0.3)'),
      };
    case 'jetson':
    case 'jetson-4':
      return {
        ...base,
        language: 'Python',
        code: lines('from time import sleep', 'import Jetson.GPIO as GPIO', '', '# Pin number on the header, and what it goes to', 'PINS = {', ...pins.map((p) => `    ${p.number}: ${quote(p.to)},`), '}', 'GPIO.setmode(GPIO.BOARD)', 'GPIO.setup(list(PINS), GPIO.IN)', 'try:', '    while True:', '        print("   ".join(f"Pin {n} ({to}): {GPIO.input(n)}" for n, to in PINS.items()))', '        sleep(0.3)', 'finally:', '    GPIO.cleanup()'),
      };
    case 'microbit':
      return {
        ...base,
        language: 'MicroPython',
        code: lines(
          'from microbit import *',
          '',
          ...plain.map((p) => `pin${digits(p.name)}.set_pull(pin${digits(p.name)}.PULL_${p.toGround ? 'UP' : 'DOWN'})  # ${p.to}`),
          'while True:',
          ...plain.map((p) => `    print("${digits(p.name)}:", "on" if pin${digits(p.name)}.read_digital() == ${p.toGround ? 0 : 1} else "off")`),
          ...volts.map((p) => `    print("${digits(p.name)}:", round(pin${digits(p.name)}.read_analog() * 3.3 / 1023, 2), "V")  # ${p.to}`),
          '    sleep(300)',
        ),
      };
    case 'pico':
      return {
        ...base,
        language: 'MicroPython',
        code: lines(
          `from machine import ${[...(volts.length ? ['ADC'] : []), 'Pin'].join(', ')}`,
          'from time import sleep',
          '',
          ...plain.map((p) => `p${digits(p.name)} = Pin(${digits(p.name)}, Pin.IN, Pin.PULL_${p.toGround ? 'UP' : 'DOWN'})  # ${p.to}`),
          ...volts.map((p) => `p${digits(p.name)} = ADC(Pin(${digits(p.name)}))  # ${p.to}`),
          '',
          'while True:',
          ...plain.map((p) => `    print("${p.name}:", ${p.toGround ? `"on" if p${digits(p.name)}.value() == 0 else "off"` : `"on" if p${digits(p.name)}.value() else "off"`})`),
          ...volts.map((p) => `    print("${p.name}:", round(p${digits(p.name)}.read_u16() * 3.3 / 65535, 2), "V")`),
          '    sleep(0.3)',
        ),
      };
    case 'arduino':
    case 'esp32':
    case 'esp8266':
      return {
        ...base,
        language: C_LANGUAGE,
        code: lines(
          'void setup() {',
          `  Serial.begin(${SERIAL[kind]});`,
          ...plain.map((p) => `  pinMode(${inSketch(p, kind)}, ${p.toGround ? 'INPUT_PULLUP' : 'INPUT'});  // ${p.to}`),
          '}',
          '',
          'void loop() {',
          ...plain.flatMap((p) => [`  Serial.print("${p.name} ");`, `  Serial.print(digitalRead(${inSketch(p, kind)}) == ${p.toGround ? 'LOW' : 'HIGH'} ? "on   " : "off   ");`]),
          ...volts.flatMap((p) => [`  Serial.print("${p.name} ");  // ${p.to}`, `  Serial.print(analogRead(${inSketch(p, kind)}) * ${kind === 'esp32' ? '3.3 / 4095' : kind === 'esp8266' ? '3.3 / 1023' : '5.0 / 1023'});`, '  Serial.print(" V   ");']),
          '  Serial.println();',
          '  delay(300);',
          '}',
        ),
      };
  }
}

function i2cTest(kind: Kind): Written | undefined {
  // Its two I2C pins are among the small strips, which a crocodile clip can't hold.
  if (kind === 'microbit') return undefined;
  const base: Pick<Written, 'id' | 'title' | 'see' | 'wrong'> = {
    id: 'i2c',
    title: 'Is a module found over I2C?',
    see: 'A number such as 3c, 68 or 76: the address of your module.',
    wrong: ['Nothing found: check the power of the module first, then that SDA goes to SDA and SCL to SCL.', 'Another address than your program uses: change it in the program.'],
  };
  if (kind === 'pi') return { ...base, language: 'Terminal', code: lines('sudo raspi-config nonint do_i2c 0', 'sudo apt install -y i2c-tools', 'i2cdetect -y 1') };
  // The bus on pins 3 and 5 of the header: 7 on an Orin Nano, 1 on the first Nano.
  if (kind === 'jetson' || kind === 'jetson-4') return { ...base, language: 'Terminal', code: lines('sudo apt install -y i2c-tools', `sudo i2cdetect -y -r ${kind === 'jetson' ? 7 : 1}`) };
  if (kind === 'pico')
    return { ...base, language: 'MicroPython', code: lines('from machine import I2C, Pin', '', '# Change the two pins if you used others', 'bus = I2C(0, sda=Pin(4), scl=Pin(5), freq=100000)', 'print([hex(a) for a in bus.scan()] or "nothing found")') };
  return {
    ...base,
    language: C_LANGUAGE,
    code: lines('#include <Wire.h>', '', 'void setup() {', `  Serial.begin(${SERIAL[kind as 'arduino' | 'esp32' | 'esp8266']});`, '  Wire.begin();', '}', '', 'void loop() {', '  int found = 0;', '  for (int a = 1; a < 127; a++) {', '    Wire.beginTransmission(a);', '    if (Wire.endTransmission() == 0) {', '      Serial.println(a, HEX);', '      found++;', '    }', '  }', '  if (!found) Serial.println("nothing found");', '  delay(3000);', '}'),
  };
}

function cameraTests(kind: Kind, board: CatalogEntry): Written[] {
  const guide = cameraGuide(board.id);
  if (!guide) return [];
  const links = guide.sources;
  if (kind === 'pi') {
    return [
      {
        id: 'camera',
        title: 'Is the camera seen?',
        language: 'Terminal',
        code: lines('rpicam-hello --list-cameras', 'rpicam-jpeg -o test.jpg', 'sudo dmesg | grep -i imx'),
        see: 'The first lists your camera by its sensor: imx708 is Camera Module 3, imx219 is Camera Module 2. The second takes a photo.',
        wrong: [
          `"No cameras available!": shut down, unplug, and put the flat cable in again at both ends, straight and all the way. ${guide.cable}`,
          'Still none: bring Raspberry Pi OS up to date, and see that /boot/firmware/config.txt has camera_auto_detect=1.',
          'A camera from another maker: set camera_auto_detect=0 there and add its own line, such as dtoverlay=imx708, then restart.',
          'The camera is busy: another program is using it. Close that one first.',
        ],
        links,
      },
      {
        id: 'camera-program',
        title: 'Can Python use the camera?',
        language: 'Python',
        code: lines('from time import sleep', 'from picamera2 import Picamera2', '', 'camera = Picamera2()', 'print(camera.camera_properties["Model"])', 'camera.start()', 'sleep(2)', 'camera.capture_file("test.jpg")', 'print("Saved test.jpg")'),
        see: 'The name of the sensor, then a photo in test.jpg.',
        wrong: ['No module named picamera2: sudo apt install python3-picamera2. In a virtual environment, make it with --system-site-packages.', 'It works in the terminal and not here: another program still has the camera.'],
      },
    ];
  }
  return [
    {
      id: 'camera',
      title: 'Is the camera seen?',
      language: 'Terminal',
      code: lines('ls /dev/video*', 'sudo dmesg | grep -i imx', 'sudo systemctl restart nvargus-daemon', 'gst-launch-1.0 nvarguscamerasrc num-buffers=30 ! nvvidconv ! nvjpegenc ! multifilesink location=test.jpg'),
      see: '/dev/video0 is there, and the last command leaves a photo in test.jpg.',
      wrong: [
        ...(kind === 'jetson' ? [`No /dev/video0: ${guide.steps.slice(1, 3).join(' ')}`] : []),
        `${kind === 'jetson' ? 'Still none' : 'No /dev/video0'}: shut down, unplug, and put the cable in again. ${guide.cable}`,
        ...guide.cameras.filter((c) => c.works === 'driver').map((c) => `${c.camera} (${c.sensor}): ${c.note}`),
        `dmesg shows error -121: the board gets no answer from the camera. It is the cable${kind === 'jetson' ? ', or the wrong camera was picked in jetson-io' : ''}.`,
      ],
      links,
    },
  ];
}

// For every board of the circuit that runs a program, the simplest test first. Camera tests come for
// boards with a camera connector; whether there is a camera, the circuit doesn't say.
export function testPrograms(c: Circuit, catalog: Catalog): TestProgram[] {
  return c.parts.flatMap((p) => {
    const kind = p.part ? KINDS[p.part] : undefined;
    const entry = kind && catalog.entry(p.part!);
    if (!kind || !entry) return [];
    const pins = usedPins(c, catalog, p.ref);
    const all = [boardTest(kind, pins), outputTest(kind, pins), inputTest(kind, pins), i2cTest(kind), ...cameraTests(kind, entry)];
    return all.filter((t) => !!t).map((t) => ({ ref: p.ref, ...t }));
  });
}
