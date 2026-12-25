// The mark as path data, for the logo on the page (Logo.tsx) and for pictures drawn on a canvas: a C
// and an h drawn as the traces of a circuit board, with a lit LED over the h. In a square of 100.

export const MARK = {
  size: 100,
  width: 10,
  // The C, open to the right, and the h inside it.
  c: 'M79.7 23.2A40 40 0 1 0 79.7 76.8',
  h: 'M38 27V71M38 56A12 12 0 0 1 62 56V71',
  led: { x: 62, y: 31, r: 7 },
} as const;

const INK = '#16191d';
const ACCENT = '#5b3fc4';
const LED = '#f59e0b';

// The mark, size pixels square with its top left at (x, y), in the colours of the light theme.
export function drawMark(g: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  g.save();
  g.translate(x, y);
  g.scale(size / MARK.size, size / MARK.size);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.lineWidth = MARK.width;
  g.strokeStyle = INK;
  g.stroke(new Path2D(MARK.c));
  g.strokeStyle = ACCENT;
  g.stroke(new Path2D(MARK.h));
  g.fillStyle = LED;
  g.beginPath();
  g.arc(MARK.led.x, MARK.led.y, MARK.led.r, 0, 2 * Math.PI);
  g.fill();
  g.restore();
}
