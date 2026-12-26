// Draws the pictures of the ready projects (web/public/projects) from the site's own 3D view. Run it after
// adding or changing a project, with the site running (npm run dev) and Playwright installed:
//   node scripts/project-pictures.mjs [project id ...]
// It also draws the steps that the example on the start page shows (web/public/demo).
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const only = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ deviceScaleFactor: 2 });
await page.goto('http://localhost:5173/#/parts');
// The first visit of a new dev server may load the page again.
await page.waitForTimeout(4000);
const ids = await page.evaluate(async () => (await import('/src/projects/all.ts')).projects.map((p) => p.id));
const out = new URL('../web/public/projects/', import.meta.url);
mkdirSync(out, { recursive: true });
// One step of a project's build, or its last, as a webp in base64. `close` leaves out most of the empty board.
const picture = (id, step, close = false) =>
  page.evaluate(
    async ([id, step, close]) => {
      const [{ projects }, { prepare }, { BoardScene }] = await Promise.all([import('/src/projects/all.ts'), import('/src/data.ts'), import('/src/scene/BoardScene.ts')]);
      const { placement, steps } = prepare(projects.find((p) => p.id === id).circuit);
      const host = document.createElement('div');
      host.style.cssText = 'position: fixed; left: 0; top: 0; width: 480px; height: 320px;';
      document.body.append(host);
      const scene = new BoardScene(host);
      scene.setDemoMode(true, close);
      scene.setPlacement(placement);
      scene.showStep(steps, step ?? steps.length - 1);
      scene.setView('tilted');
      await new Promise((done) => setTimeout(done, step === undefined ? 1500 : 4000));
      const image = new Image();
      image.src = scene.still();
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = 960;
      canvas.height = 640;
      canvas.getContext('2d').drawImage(image, 0, 0, 960, 640);
      scene.dispose();
      host.remove();
      return canvas.toDataURL('image/webp', 0.82).split(',')[1];
    },
    [id, step, close],
  );
for (const id of ids.filter((x) => !only.length || only.includes(x))) {
  writeFileSync(new URL(`${id}.webp`, out), Buffer.from(await picture(id), 'base64'));
  console.log(id);
}
const { DEMO_PROJECT, SCENES } = await page.evaluate(() => import('/src/start/demo.ts').then(({ DEMO_PROJECT, SCENES }) => ({ DEMO_PROJECT, SCENES })));
if (!only.length || only.includes(DEMO_PROJECT)) {
  const shown = new URL('../web/public/demo/', import.meta.url);
  mkdirSync(shown, { recursive: true });
  for (const { step } of SCENES.filter((s) => s.kind === 'build')) {
    writeFileSync(new URL(`${DEMO_PROJECT}-${step}.webp`, shown), Buffer.from(await picture(DEMO_PROJECT, step, true), 'base64'));
    console.log(`${DEMO_PROJECT}, step ${step}`);
  }
}
await browser.close();
