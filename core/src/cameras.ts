// Camera modules that plug into a board's own camera connector, with a flat cable and not with
// jumper wires. A camera is no part of the breadboard circuit, so nothing here is placed or checked:
// it says which cable a camera needs on a board, and what to do on the board before it works.

export type CameraAnswer = 'yes' | 'driver';

export interface CameraFit {
  camera: string;
  sensor: string;
  // Works with what the board's maker ships, or needs a driver from someone else.
  works: CameraAnswer;
  note?: string;
}

export interface CameraGuide {
  connector: string;
  cable: string;
  cameras: CameraFit[];
  steps: string[];
  sources: { title: string; url: string }[];
}

const PLUG_IN = 'Shut the board down and unplug it. Lift the clip of the camera connector, slide the cable in straight, and press the clip down again.';
const PI_CAMERAS = { title: 'Raspberry Pi camera documentation', url: 'https://www.raspberrypi.com/documentation/accessories/camera.html' };

// Every Raspberry Pi here takes the same cameras; only the connector and so the cable differ.
const raspberryPi = (connector: string, cable: string): CameraGuide => ({
  connector,
  cable,
  cameras: [
    { camera: 'Camera Module 2', sensor: 'IMX219, or IMX355 if made from November 2026', works: 'yes', note: 'The newer one needs an up-to-date Raspberry Pi OS.' },
    { camera: 'Camera Module 3', sensor: 'IMX708', works: 'yes' },
    { camera: 'High Quality Camera', sensor: 'IMX477', works: 'yes' },
  ],
  steps: [PLUG_IN, 'Start it, bring Raspberry Pi OS up to date, and run rpicam-hello to see a picture.'],
  sources: [PI_CAMERAS],
});

// By catalog id.
const GUIDES: Record<string, CameraGuide> = {
  'RPI-2B': raspberryPi('One camera connector, 15 pins', 'A 15-pin camera cable, the same at both ends.'),
  'RPI-3B': raspberryPi('One camera connector, 15 pins', 'A 15-pin camera cable, the same at both ends.'),
  'RPI-4B': raspberryPi('One camera connector, 15 pins', 'A 15-pin camera cable, the same at both ends.'),
  'RPI-5': raspberryPi('Two camera connectors, 22 pins each', 'A 15-pin to 22-pin camera cable, the narrow end on the Raspberry Pi 5.'),
  'RPI-ZERO-2W': raspberryPi('One small camera connector, 22 pins', 'A 15-pin to 22-pin camera cable, the narrow end on the Raspberry Pi Zero.'),
  'JETSON-NANO': {
    connector: 'One camera connector on the first version (A02), two on the later one (B01), 15 pins each',
    cable: 'A 15-pin camera cable, the same at both ends, its contacts towards the heatsink.',
    cameras: [
      { camera: 'Camera Module 2', sensor: 'IMX219', works: 'yes', note: "One made from November 2026 may have an IMX355 sensor instead, which NVIDIA's software for this board doesn't know." },
      { camera: 'High Quality Camera', sensor: 'IMX477', works: 'driver', note: "It isn't found by itself. Arducam publishes a driver for this sensor." },
      { camera: 'Camera Module 3', sensor: 'IMX708', works: 'driver', note: "NVIDIA's software has no driver for it." },
    ],
    steps: [PLUG_IN, 'Start it and run nvgstcapture-1.0 to see a picture. Type j and Enter for a photo, q and Enter to stop.'],
    sources: [
      { title: 'NVIDIA: your first picture', url: 'https://developer.nvidia.com/embedded/learn/tutorials/first-picture-csi-usb-camera' },
      { title: 'JetsonHacks on the Camera Module 2', url: 'https://jetsonhacks.com/2019/04/02/jetson-nano-raspberry-pi-camera/' },
      { title: 'Arducam: cameras for Jetson boards', url: 'https://docs.arducam.com/Nvidia-Jetson-Camera/Native-Camera/Quick-Start-Guide/' },
    ],
  },
  'JETSON-ORIN-NANO': {
    connector: 'Two camera connectors, CAM0 and CAM1, 22 pins each',
    cable: 'A 15-pin to 22-pin camera cable. The one that comes with a Raspberry Pi camera may not fit.',
    cameras: [
      { camera: 'Camera Module 2', sensor: 'IMX219', works: 'yes', note: "One made from November 2026 may have an IMX355 sensor instead, which this setting doesn't cover." },
      { camera: 'High Quality Camera', sensor: 'IMX477', works: 'yes' },
      { camera: 'Camera Module 3', sensor: 'IMX708', works: 'driver', note: "NVIDIA's software has no driver for it. People have used one from RidgeRun, built into the kernel." },
    ],
    steps: [
      PLUG_IN,
      'Start it and run: sudo python /opt/nvidia/jetson-io/jetson-io.py',
      'Choose to configure the CSI connector for compatible hardware, pick your camera, then save and restart.',
      'Run ls /dev/video* to check that the camera is there.',
    ],
    sources: [
      { title: 'NVIDIA developer kit guide', url: 'https://docs.nvidia.com/jetson/orin-nano-devkit/user-guide/latest/hardware_layout.html' },
      { title: 'JetsonHacks on Raspberry Pi cameras', url: 'https://jetsonhacks.com/2025/03/04/jetson-orin-nano-super-with-the-raspberry-pi-v2-and-v3-cameras/' },
      PI_CAMERAS,
    ],
  },
};

export const cameraGuide = (id: string): CameraGuide | undefined => GUIDES[id];
