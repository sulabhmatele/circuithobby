// The helper's tools for Claude Code, which starts this file and talks to it on standard input and
// output (claude-code.ts): find_part, check_circuit and give_plan, with the same checks as
// everywhere. It reads the catalog from disk and sends nothing over the network.

import { readCatalogFiles } from './catalog-files.ts';
import { planTools } from './plan.ts';
import { serveStdio } from './stdio.ts';
import { libraryFrom } from './tools.ts';

const library = libraryFrom(readCatalogFiles());
const { tools, use } = planTools(library);

await serveStdio(process.stdin, process.stdout, async () => library, {
  tools: tools.map((t) => ({ name: t.name, description: t.description, inputSchema: t.input_schema })),
  use: async (name, args) => {
    const { plan, said, bad } = await use(name, args);
    return { text: plan ? 'The user has the plan. You are done.' : typeof said === 'string' ? said : JSON.stringify(said), bad };
  },
});
