#!/usr/bin/env node
// `node mcp/cli.ts mcp`: CircuitHobbyHub's MCP server on this computer, for an AI client that starts it
// (Claude Desktop, Claude Code, Cursor). The same four tools as at /mcp on the site, on standard input
// and output, with nothing sent over the network. Not published (see README.md).
//
// Built into one plain JavaScript file by build.ts, it reads the catalog from the file beside it. Run
// from the repository as it is, it reads catalog/ instead.

import { existsSync, readFileSync } from 'node:fs';
import { readCatalogFiles } from '../server/catalog-files.ts';
import { serveStdio } from '../server/stdio.ts';
import { libraryFrom } from '../server/tools.ts';
import type { CatalogFiles, Library } from '../server/tools.ts';
import pkg from './package.json' with { type: 'json' };

const USAGE = `CircuitHobbyHub ${pkg.version}: a schematic, laid out on a breadboard step by step.

Usage:
  circuithobbyhub mcp    Serve CircuitHobbyHub's MCP tools on standard input and output, for an AI client.
                     find_part, check_circuit, plan_breadboard, import_schematic.

Add it to Claude Code:  claude mcp add circuithobbyhub-local -- node /path/to/circuithobby/mcp/cli.ts mcp
Or use the server at /mcp on a running site: https://github.com/sulabhmatele/circuithobby#use-it-from-an-ai-chat-mcp`;

function catalogFiles(): CatalogFiles {
  const built = new URL('./catalog.json', import.meta.url);
  if (existsSync(built)) return JSON.parse(readFileSync(built, 'utf8')) as CatalogFiles;
  return readCatalogFiles(new URL('../catalog/', import.meta.url));
}

const [command] = process.argv.slice(2);
if (command === 'mcp') {
  let library: Library | undefined;
  await serveStdio(process.stdin, process.stdout, async () => (library ??= libraryFrom(catalogFiles())));
} else if (command === '--version' || command === '-v') {
  console.log(pkg.version);
} else {
  console.log(USAGE);
  if (command !== undefined && command !== '--help' && command !== '-h') process.exitCode = 1;
}
