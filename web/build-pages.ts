// Writes the static pages (src/static-pages.ts) into dist after the app is built: one for every
// part, one for every ready project, the list of parts, the schematic checker and the sitemap. Run by `npm run build`.
// Built with SITE_URL set to the site's address (https://…), every page says where it is, and there is a
// sitemap; without it both are left out, except on Cloudflare, where package.json's homepage stands in.
// Node reads the catalog and the examples itself, as Vite's import.meta.glob is only there in Vite.

import { appendFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import pkg from '../package.json' with { type: 'json' };
import { createCatalog } from '../core/src/catalog.ts';
import type { Circuit } from '../core/src/circuit.ts';
import { rulesChecked } from '../core/src/findings.ts';
import { placeCircuit } from '../core/src/place.ts';
import { toShareCode } from '../core/src/share.ts';
import { buildSteps } from '../core/src/steps.ts';
import type { Basic } from './src/data.ts';
import { EXAMPLES, MISTAKES } from './src/examples.ts';
import { groupsOf, libraryOf } from './src/parts/library.ts';
import { addressed, checkerPage, examplePage, partPage, partsIndex, sitemap } from './src/static-pages.ts';
import type { ExamplePage, Page } from './src/static-pages.ts';

const root = new URL('../', import.meta.url);
const json = (path: string): unknown => JSON.parse(readFileSync(new URL(path, root), 'utf8'));

// The pages, and every path for the sitemap: the app, the About page and the pages here.
export async function collect(): Promise<{ pages: Page[]; paths: string[]; examples: ExamplePage[] }> {
  const files = readdirSync(new URL('catalog/parts/', root))
    .filter((f) => f.endsWith('.json'))
    .map((f) => json(`catalog/parts/${f}`));
  const basics = json('catalog/basics.json') as Basic[];
  const library = libraryOf(basics, createCatalog(files, { minReviews: 0 }).entries());
  // The examples are built with the parts a person has checked too, as in the app (src/data.ts).
  const catalog = createCatalog(files, { minReviews: 2 });

  const examples: ExamplePage[] = [];
  const projects = readdirSync(new URL('projects/', root)).map((f) => json(`projects/${f}`) as { name: string; circuit: Circuit });
  const ready = [...EXAMPLES.map((e) => ({ name: e.name, circuit: json(`fixtures/circuits/${e.file}.json`) as Circuit })), ...projects];
  for (const { name, circuit } of ready) {
    const parts = circuit.parts.map((p) => (p.part ? catalog.entry(p.part)?.id : basics.find((b) => b.kind === p.kind)?.id)).filter((id): id is string => !!id);
    examples.push({
      name,
      title: circuit.title,
      steps: buildSteps(circuit, catalog, placeCircuit(circuit, catalog)),
      share: await toShareCode(circuit),
      parts: [...new Set(parts)],
    });
  }

  // The circuits with a mistake, as links that open them checked.
  const mistakes = await Promise.all(MISTAKES.map(async (m) => ({ name: m.name, share: await toShareCode(json(`fixtures/mistakes/${m.file}.json`) as Circuit) })));

  const pages = [
    partsIndex(groupsOf(library)),
    ...library.map((item) => partPage(item, examples.filter((e) => e.parts.includes(item.id)))),
    ...examples.map(examplePage),
    checkerPage(rulesChecked(), mistakes),
  ];
  return { pages, paths: ['', 'about', ...pages.map((p) => p.path)], examples };
}

async function main() {
  const dist = new URL('dist/', import.meta.url);
  // On Cloudflare (WORKERS_CI) the address is the homepage in package.json, unless SITE_URL says another.
  const site = (process.env.SITE_URL?.trim() || (process.env.WORKERS_CI ? pkg.homepage : ''))?.replace(/\/+$/, '');
  if (site && !/^https?:\/\/[^/\s]+$/.test(site)) throw new Error(`SITE_URL is not a site's address: ${site}`);
  const { pages, paths } = await collect();
  for (const page of pages) {
    const file = fileURLToPath(new URL(`${page.path}.html`, dist));
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, site ? addressed(page.html, page.path, site) : page.html);
  }
  if (site) {
    for (const [name, path] of [['index.html', ''], ['about.html', 'about']]) {
      const file = new URL(name, dist);
      writeFileSync(file, addressed(readFileSync(file, 'utf8'), path, site));
    }
    writeFileSync(new URL('sitemap.xml', dist), sitemap(paths, site));
    appendFileSync(new URL('robots.txt', dist), `\nSitemap: ${site}/sitemap.xml\n`);
  }
  console.log(`Static pages: ${pages.length}${site ? ', and the sitemap' : '. No sitemap, as SITE_URL is not set'}.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
