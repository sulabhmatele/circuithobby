<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/logo-dark.svg">
  <img src="docs/logo.svg" width="120" height="120" alt="">
</picture>

# CircuitHobbyHub

**Say it. Shop for it. Build it.**

Describe a gadget in your own words. You get a shopping list, then a 3D guide that shows where every part and wire
goes, with the circuit diagram beside it.

<img src="docs/start.png" width="960" alt="The start page: connect an AI, then say what you want to make, beside an example of how it helps">

Free, no account · open source · made by [Sulabh](https://github.com/sulabhmatele), based on
[CircuitPlan](https://github.com/boraiks/circuitplan.com) by boraiks

</div>

## Run it

You need [Node.js](https://nodejs.org) 22.18 or newer.

```
git clone https://github.com/sulabhmatele/circuithobby.git
cd circuithobby
npm install
npm run dev
```

Then open http://localhost:5173.

> [!TIP]
> **Use the AI plan you already pay for instead of an API key.** On your own computer, open http://localhost:5173 in a
> browser on that same computer and press **Connect AI**:
>
> - **ChatGPT Plus or Pro:** press **Continue with ChatGPT** and sign in at OpenAI.
> - **Claude:** install [Claude Code](https://code.claude.com/docs/en/setup) and run `claude auth login` once. The top
>   bar then says **AI is on**.
>
> This works only on a site you run yourself. See [Connect an AI](#connect-an-ai) for the details and for keys.

## How it works

1. **Say it.** Describe what you want to make, or start from the parts you have. Or pick a ready project, draw a
   circuit, or bring a schematic as a photo or an LTspice, KiCad or SPICE netlist file.
2. **Shop for it.** The list has every part, and you tick what you have. The circuit has passed the checks for
   mistakes that burn parts or leave it dead, and you can change it.
3. **Build it.** Placement starts at once, on the most common breadboard or the one you used last. **Edit board**
   changes it. The parts go in one by one in 3D, and the circuit diagram lights up what each part or wire connects.

<p align="center"><img src="docs/projects.png" width="270" alt="Ready projects on a phone, with the parts someone has ticked"> <img src="docs/build.png" width="270" alt="A step of the build on a phone, with the circuit diagram over the board and purple rings where the part goes"></p>

## What it knows

- **477 parts**, every pin from the maker's datasheet and read at least twice. The list is in
  [`catalog/`](catalog/).
- **36 modules** of starter kits: sensors, servos, motors, small screens. They have no maker's datasheet, so their
  labels and voltages are from photos and guides, each read at least twice.
- **Microcontroller boards:** Arduino Uno, Mega and Nano, BBC micro:bit, Raspberry Pi Pico, two ESP32 boards
  and the NodeMCU ESP8266.
- **Single-board computers:** Raspberry Pi 2, 3B, 4B, 5 and Zero 2 W and the Jetson Nano and Orin Nano developer kits,
  wired from their 40-pin header, or for a Pi through the breakout board of a CanaKit. There is a guide to connecting
  Raspberry Pi cameras.
- **Jumper or flat wires.** For a flat wire, each step says how long to cut it, in mm.
- **Checks before power:** a reversed LED or electrolytic, an LED without a resistor, a chip with no power.
- **Sharing.** A short link opens the whole circuit.

## How well photos are read

The original project, CircuitPlan, measured its reader in December 2026 on 33 schematics it had never seen: about
97% accurate, on hand-drawn and on computer-drawn ones alike. CircuitHobbyHub reads photos the same way and has not
measured it again.

<details>
<summary>Details</summary>

| | Hand-drawn | Computer-drawn |
| --- | --- | --- |
| Parts read right (F1) | 95.5% | 97.0% |
| Connections read right (F1) | 98.1% | 96.6% |

- The accuracy above is the average of the two F1 scores, against answers written by hand before the first
  read. F1 counts both sides: every part or connection that is there is found, and nothing is added that isn't.
  A chip the reader couldn't name is compared by the names printed at its legs.
- The 16 hand-drawn photos are from [CGHD](https://huggingface.co/datasets/lowercaseonly/cghd) (DFKI, CC BY).
  The 17 computer-drawn schematics were made in programs such as Proteus, KiCad, EasyEDA and Tinkercad, and
  come from Wikimedia Commons, GitHub and OSHWLab.
- The usual mistakes are a handwritten µ read as n, the moving contact of a switch taken for another of its
  legs, and lines that cross without a dot read as joined. Where the reads of a photo disagree on a value, a
  kind of part or a leg, the Check screen may ask you.
- The test sets are still growing: take the numbers as a guide, not a promise.

</details>

## With AI, or without

AI is used for reading photos, for planning a project from your words, for ideas, and
for looking into a fault when you ask it. Everything below works without it: no key, no account, all in your browser.

- **Ready projects.** Tick the parts you have, or your starter kit, and see what you can make, and what is missing for the rest: 36
  circuits for Raspberry Pi, Pico, Jetson Orin Nano, Arduino, ESP32, ESP8266, or no board at all, most with a
  program, some with a camera. They are in [`projects/`](projects/), and every one passes the checks. None has been tried on a real
  board yet.
- **Draw a circuit**, or open an LTspice, KiCad or netlist file.
- **Find out why a build doesn't work**: where to measure and what to read there, how to test each part, and small
  test programs for your board.

## Describe a project

On the start page, say what you want to make. Or choose **Start from my parts** and list what you have: tap the parts,
type them, or take a photo of them, several in one photo if you like. You confirm what the AI saw before it is used,
and can ask what these parts can become. An AI designs a circuit that comes as close as your parts allow. It says what you
still need, what would be nice to have, what
stands in for what, what it leaves out, and how to plug in what isn't on the breadboard, such as a camera.

- It looks its parts up in the catalog, and a circuit is only shown once every part and pin in it is real and it
  fits a breadboard. What the electrical checks still find is shown with it.
- It is an AI's design: nobody has tested that it does what you want, and the program it may give is not run.

## When a build doesn't work

At the end of a build, press **It doesn't work**. You get, worked out from your circuit and without AI:

- **Voltages to measure**, with what the meter should show. Type what you read, and it says what that means.
- **A test for each part**, with a multimeter.
- **Small test programs** for the Raspberry Pi and Pico, the Jetson Orin Nano, Arduino Uno and Nano, ESP32 and
  ESP8266: the board alone, each output, each input, I2C, and the camera on a Pi or Jetson. They use the pins of your
  circuit. None has been run on a real board yet.

You can also ask the AI, in words and with photos of your build. It gets the circuit, your program and what you
measured, and names the likeliest causes and how to check each one. It can be wrong: check before you swap parts.

## Connect an AI

Press **Connect AI** in the top bar. The first of these that is set up is used:

| | Where it works | What it takes |
| --- | --- | --- |
| **Your own key** | Everywhere, also on a phone | Choose the provider and paste its key: OpenRouter, Google Gemini, OpenAI, Anthropic, or any with an OpenAI-compatible API. Or sign in with [OpenRouter](https://openrouter.ai), without a key |
| **A model on your own computer** | In Chrome, Edge or Firefox on that computer | [Ollama](https://ollama.com) or [LM Studio](https://lmstudio.ai), set up as below |
| **Your ChatGPT plan** | Only on a site you run on your own computer | **Continue with ChatGPT**, once |
| **Your Claude plan** | Only on a site you run on your own computer | `claude auth login`, once |
| **The site's key** | On a site whose owner set one | `ANTHROPIC_API_KEY` in `.env.local`, or as a secret on Cloudflare |

- **Where a key is kept.** Only in the visitor's browser: until they close the tab, or for 30 days if they choose
  that. **Remove key** deletes it at once. It goes from the browser straight to the provider, never through this
  site's server.
- **Which model.** Each provider has a default for each task. Someone can pick another one, such as OpenRouter's free
  models, which are slower and make more mistakes. It has to see pictures and use tools.
- **Another provider or address.** Give the address of its API and pick a model. It must take OpenAI's Chat
  Completions format and allow requests from a web page.
- **A model on your own computer.** It has to let the site ask it. For Ollama, set `OLLAMA_ORIGINS` to the site's
  address (not needed for a site on `localhost`) and `OLLAMA_CONTEXT_LENGTH` to `32768`, as it otherwise forgets
  the start of a long question, and restart it. In LM Studio, turn on **Enable CORS** and load the model with that
  much context. Your browser may ask whether the site may reach apps on your device. Safari and all iPhone browsers
  block this. From a phone, give an `https` address that reaches your computer. Small models often can't plan a
  circuit that passes the checks.
- **The ChatGPT plan.** OpenAI [offers this to open-source apps](https://developers.openai.com/siwc/token-sharing-open-source)
  that run on your own computer. The sign-in is kept in `.circuithobbyhub/chatgpt.json` in your home folder, readable
  by you only, and **Sign out** removes it. A published site can't offer it:
  [OpenAI's terms](https://openai.com/policies/sign-in-with-chatgpt-terms/) want the sign-in kept where only you
  control it.
- **The Claude plan.** It plans circuits and reads photos within your plan's limits. The site never sees your
  sign-in: it starts the `claude` program, with no access to your files or commands. An API key in `.env.local` goes
  first, and `CLAUDE_CODE=off` there turns this off. A published site can't offer it:
  [Anthropic doesn't allow that](https://code.claude.com/docs/en/legal-and-compliance).
- **For whoever runs the site:** with the site's key, each plan counts as 30 cents towards its daily limits
  (`CENTS_PER_NETWORK`, 40 if not set, and `CENTS_PER_DAY`, 200). `PLAN_MODEL` picks another model.

## Use it from an AI chat (MCP)

A running site gives an AI chat or coding agent the same catalog, checks and breadboard layout at `/mcp`, so it
doesn't make up pins. On your own computer that is `http://localhost:5173/mcp`, while `npm run dev` runs.

<details>
<summary>Set it up</summary>

- **claude.ai and Claude Desktop:** Settings, Connectors, Add custom connector, with `https://<your site>/mcp`. This needs a published site.
- **ChatGPT** (on the web): in [Plugins](https://chatgpt.com/plugins), press + and Add custom MCP server. Give
  the same URL with No authentication, then Create as a plugin.
- **Claude Code:** `claude mcp add --transport http circuithobbyhub http://localhost:5173/mcp`
- **Cursor:** add it to `~/.cursor/mcp.json`, or to `.cursor/mcp.json` in a project:

  ```json
  { "mcpServers": { "circuithobbyhub": { "url": "http://localhost:5173/mcp" } } }
  ```

Then ask, for example, "Build this on a breadboard" with a photo of a schematic. The chat reads the photo with
its own model; the catalog decides which pin each number is.

| Tool | What it does |
| --- | --- |
| `find_part` | Looks a part up in the catalog: its pins by number and name, and the datasheet page they come from. |
| `import_schematic` | Turns an LTspice or KiCad file, a SPICE netlist, or the chat's own reading of a photo, into a circuit. |
| `check_circuit` | Runs the checks of the Check screen: unknown parts and pins, a reversed LED, a chip with no power. |
| `plan_breadboard` | Gives the hole of every leg, the build steps, and a link that opens the 3D build. |

</details>

## Limits

- The checks find common mistakes. They can't tell whether the circuit does what you want.
- Breadboards with 830 or 400 holes only. A circuit that doesn't fit the short one is shown on the long one.
- A photo can be read wrong, most often a hand drawing. Compare each step with your schematic before you power
  on.

## Privacy

LTspice, KiCad and netlist files never leave your browser. A photo goes to an AI service only when
you press Read, or ask for a plan or for help with your parts or your build, and we never keep it. Nothing you share
says who you are. All the
details: [docs/privacy.md](docs/privacy.md).

## Feedback

Got a wrong build? [Open an issue](https://github.com/sulabhmatele/circuithobby/issues) with the schematic.
Missing a part? Open one with its part number.

## Put it online for free

The site is made for Cloudflare's free plan. Fork this repository, then on [Cloudflare](https://dash.cloudflare.com):

1. **Workers & Pages**, **Create**, and connect the repository. Name the Worker `circuithobbyhub`, as in
   [`wrangler.jsonc`](wrangler.jsonc).
2. Build command `npm run build`, deploy command `npx wrangler deploy`.
3. Put your site's address in `homepage` in [`package.json`](package.json), or in `SITE_URL` under the build's
   variables. Search engines and link previews use it.
4. After the first deploy, add your domain in the Worker's settings, under **Domains & Routes**.

Nothing else is needed. Cloudflare makes the small database for shared links itself on the first deploy. No photos
are stored, so there is no R2 bucket.

- **What the free plan allows:** 100,000 requests a day, counted for the app's files too. Past that, the site
  stops answering until midnight UTC instead of costing money.
  ([Cloudflare's limits](https://developers.cloudflare.com/workers/platform/limits/))
- **AI:** without a key of the site's own, visitors use theirs, straight from their browser. To pay for theirs, add
  `ANTHROPIC_API_KEY` as a secret of the Worker.

## License and credit

CircuitHobbyHub is Copyright (C) 2026 Sulabh, and is a changed version of
[CircuitPlan](https://github.com/boraiks/circuitplan.com), Copyright (C) 2026 boraiks, who does not make or endorse
it. Free software under the [AGPL-3.0](LICENSE) (AGPL-3.0-only), with no warranty.

| If you… | You… |
| --- | --- |
| build a circuit or project with it | owe nothing. A credit is welcome: *Made with CircuitHobbyHub by Sulabh, https://github.com/sulabhmatele/circuithobby* |
| share it, changed or not | must keep the license, both copyright notices, and the line *Includes work by Sulabh, https://github.com/sulabhmatele* in the source and in the notices it shows, and give the source |
| run a changed version for other people | must do the same, and offer them your source |

The exact terms are in [NOTICE.md](NOTICE.md).
