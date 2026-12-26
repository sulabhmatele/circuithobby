# Privacy

CircuitHobbyHub needs no account. This is everything it keeps, and for how long.

## Files and photos

LTspice, KiCad and netlist files never leave your browser. A photo is sent to an AI only when you press
Read. With this site's own AI that is Claude (Anthropic): our server keeps nothing, and Anthropic normally deletes it
within 30 days without training on it. With your own key it is the provider you chose, on its terms (see below).

## Ready projects

They work in your browser and use no AI. The parts you tick are kept in your browser until you clear them, and are
never sent anywhere.

## Describing a project

Photos of your parts are sent to an AI as soon as you take or choose them. Your list of parts is sent when you ask what
you can make with them, and with what you typed when you press Get my shopping list. They go to the provider of your own key,
or else this site's own AI, Claude (Anthropic). Our server keeps nothing. What you typed and the plan you got stay in
your browser until you close the tab.

## The free AI on the start page

Without a key you can ask a small AI for a first idea. What you type there goes through our server to Cloudflare, which
runs the model, when you press Ask or pick an idea. Our server keeps nothing of it. To share out the free answers of a day, it
counts what each network used under the keyed hash described under Daily limits, deleted a day later.

## When a build doesn't work

The voltages, the part tests and the test programs are worked out in your browser, and what you type there stays there
until you ask the AI. When you press Find the fault with AI, your words, your circuit, its program, what you measured and
the photos you added are sent to the same AI as above. Our server keeps nothing.

## Your own AI key

Your key is kept in your browser only: until you close the tab, or for 30 days if you choose that. After 30 days it is
no longer used, and it is deleted the next time you open the site. Remove key deletes it at once. (A browser set to
reopen your last tabs may bring back a key kept for the tab.)

Your browser sends the key, your words and your photos straight to the provider you chose, photos of schematics too.
None of it goes through our server. The provider's terms for your own account apply. Some, such as Google's free tier,
may use what you send to improve their products. OpenRouter passes what you send on to the company that runs the model.

If you sign in with OpenRouter, it sends you back here with a one-time code in the page's address, so our server can see
that code. It can't be used without a secret that only your browser has, and your browser trades it for the key directly
with OpenRouter.

## A model on your own computer

If you connect Ollama, LM Studio or another model on your computer or network, your browser asks it directly. Nothing
goes through our server. An `http` address on your own network isn't encrypted there.

## On your own computer

If you run this site on your own computer and sign in with your ChatGPT plan there, your words and photos go from that
computer to OpenAI, under your own account. The sign-in is kept in a file on that computer that only you can read, and
includes an account number but not your password. Sign out deletes it and tells OpenAI.

If you run this site on your own computer and are signed in to Claude Code there, your words and photos go to
Anthropic through Claude Code, under your own account. The site starts that program and never sees your sign-in.

## Shared links

When you press Share, the circuit (not the photo) is kept on our server under its short link, with the day it
was first shared and nothing that says who shared it.

## Daily limits

To allow at most 50 links a day from one network, the server keeps a count under a keyed hash of the date and
your network's address, never the address itself, and deletes it a day later. "It works" and reports count once
a day per network, kept under the same kind of keyed hash and deleted a day later.

## How much it is used

To know how much CircuitHobbyHub is used, and to show people who might support it, the server counts for each day
and country how many times each thing was done: the app opened, a photo read, a project planned, an idea sketched by the free AI, a file opened, a build started or
finished, a circuit shared, posted or said to work, a tool of the MCP server called. It also counts how many
networks used the app that day, each once, under the same keyed hash as the daily limits, deleted a day later.
The country comes from Cloudflare. The page tells the server only which thing was done, and for a build what
it was made from (a photo, a file, an example, a shared link, a drawing or a described project) and for a file which kind it was;
the counts keep no address, no circuit, no photo and nothing that says who did what.

## The MCP server

The MCP server calls no AI and keeps no circuit, schematic or part it is sent. Each network can make 500 tool
calls a day: to count them, it keeps a number for the day under the same kind of keyed hash, deleted a day
later. It also logs each call's tool, how it ended and how long it took. None of the
[tools](../README.md#use-it-from-an-ai-chat-mcp) change anything: they only look things up and work things out.
