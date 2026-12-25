# mcp

Not published. A running CircuitHobbyHub site has the same MCP server at `/mcp`; see
[the main README](../README.md#use-it-from-an-ai-chat-mcp) for how to add it to an AI chat.

This folder runs the same four tools on standard input and output instead, for an AI client that starts
its MCP servers itself, with the catalog read from disk and nothing sent anywhere. It is the server's code
under the AGPL, for anyone who wants to run it on their own computer from this repository:

- From the source, with Node.js 22.18 or newer: `node mcp/cli.ts mcp`, for example
  `claude mcp add circuithobbyhub-local -- node /path/to/circuithobby/mcp/cli.ts mcp`.
- Built as one plain JavaScript file with the catalog beside it: `npm run build:mcp`, then
  `node mcp/dist/circuithobbyhub.js mcp` (Node.js 20 or newer).

`package.json` is marked private, so it can't be published by accident.

| Tool | What it does |
| --- | --- |
| `find_part` | Looks a part up in the catalog: its pins by number and name, and the datasheet page they come from. |
| `import_schematic` | Turns an LTspice or KiCad file, a SPICE netlist, or the chat's own reading of a photo, into a circuit. |
| `check_circuit` | Runs CircuitHobbyHub's checks: unknown parts and pins, a reversed LED, a chip with no power. |
| `plan_breadboard` | Gives the hole of every leg, the build steps, and a link that opens the 3D build at CircuitHobbyHub. |
