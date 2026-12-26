// The ready projects in a small file of the built site, for the worker, which has no files to read (taste.ts).

import { readdirSync, readFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import { READY_FILE } from './taste.ts';
import type { Ready } from './taste.ts';

export function readReady(dir = new URL('../projects/', import.meta.url)): Ready[] {
  const files = readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
  return [
    { id: 'first-light', name: 'First light', about: 'One LED that lights. The place to start.' },
    ...files.map((f) => {
      const { name, about } = JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as Ready;
      return { id: f.replace(/\.json$/, ''), name, about };
    }),
  ];
}

export function readyInBuild(): Plugin {
  return {
    name: 'circuithobbyhub-ready-file',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: READY_FILE, source: JSON.stringify(readReady()) });
    },
  };
}
