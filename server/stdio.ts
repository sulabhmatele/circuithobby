// CircuitHobbyHub's MCP server on standard input and output, for `node mcp/cli.ts mcp` on one's own
// computer: the AI client starts it and the two talk one JSON-RPC message a line. What each message
// gets is decided in rpc.ts, the same as at /mcp on the site. Nothing goes over the network: the
// catalog is read from disk, and the links it gives open CircuitHobbyHub only when the user follows
// one. Standard output carries nothing but the answers.

import { createInterface } from 'node:readline';
import type { Readable, Writable } from 'node:stream';
import { answerMessage, failure, INVALID, MAX_MESSAGE, PARSE } from './rpc.ts';
import type { Offer, Reply } from './rpc.ts';
import type { Library } from './tools.ts';

// Where its links open: the site's address if SITE_URL is set, or the site run on this computer.
export const SITE = process.env.SITE_URL?.replace(/\/+$/, '') || 'http://localhost:5173';

async function answerLine(line: string, library: () => Promise<Library>, offer?: Offer): Promise<Reply> {
  if (line.length > MAX_MESSAGE) return failure(null, INVALID, 'The message is too large.', 413);
  let message: unknown;
  try {
    message = JSON.parse(line);
  } catch {
    return failure(null, PARSE, 'The message is not JSON.', 400);
  }
  // On the user's own computer there is no day's limit to take from.
  return answerMessage(message, { library, offer, take: async () => true, site: SITE });
}

// Answers until the input ends, one message after the other.
export async function serveStdio(input: Readable, output: Writable, library: () => Promise<Library>, offer?: Offer): Promise<void> {
  for await (const line of createInterface({ input, crlfDelay: Infinity })) {
    if (!line.trim()) continue;
    const { message } = await answerLine(line, library, offer);
    if (message !== undefined) output.write(`${JSON.stringify(message)}\n`);
  }
}
