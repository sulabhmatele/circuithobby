// Draws the pictures of the ready projects (web/public/projects) from the site's own 3D view. Run it after
// adding or changing a project, with the site running (npm run dev) and Playwright installed:
//   node scripts/project-pictures.mjs [project id ...]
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
for (const id of ids.filter((x) => !only.length || only.includes(x))) {
  const url = await page.evaluate(async (id) => {
    const [{ projects }, { prepare }, { BoardScene }] = await Promise.all([import('/src/projects/all.ts'), import('/src/data.ts'), import('/src/scene/BoardScene.ts')]);
    const { placement, steps } = prepare(projects.find((p) => p.id === id).circuit);
    const host = document.createElement('div');
    host.style.cssText = 'position: fixed; left: 0; top: 0; width: 480px; height: 320px;';
    document.body.append(host);
    const scene = new BoardScene(host);
    scene.setDemoMode(true);
    scene.setPlacement(placement);
    scene.showStep(steps, steps.length - 1);
    scene.setView('tilted');
    await new Promise((done) => setTimeout(done, 1500));
    const image = new Image();
    image.src = scene.still();
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = 640;
    canvas.getContext('2d').drawImage(image, 0, 0, 960, 640);
    scene.dispose();
    host.remove();
    return canvas.toDataURL('image/webp', 0.82);
  }, id);
  writeFileSync(new URL(`${id}.webp`, out), Buffer.from(url.split(',')[1], 'base64'));
  console.log(id);
}
await browser.close();
