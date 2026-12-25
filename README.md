<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/logo-dark.svg">
  <img src="docs/logo.svg" width="120" height="120" alt="">
</picture>

# CircuitHobby

**Got parts? Make something.**

Pick a project for the board on your desk, describe your own idea, or draw a circuit. It is checked, tried out
and built on a breadboard with you, step by step.

<img src="docs/start.png" width="960" alt="The start page: ready projects and drawing without AI, describing a project with AI, and a row of boards to start from">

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
> **Developers: use your Claude plan instead of an API key.** On your own computer the site can work through the
> [Claude Code](https://code.claude.com/docs/en/setup) you are signed in to, so AI costs nothing on top of your plan:
>
> 1. Install Claude Code and run `claude auth login` once.
> 2. Run `npm run dev` and open http://localhost:5173 in a browser on that same computer.
> 3. The top bar says **AI is on**. There is nothing else to set.
>
> This works only on a site you run yourself. See [Connect an AI](#connect-an-ai) for the details and for keys.

## How it works

1. **Start.** Tick the parts you have and pick a ready project, describe what you want to make, draw a circuit, or
   bring a schematic as a photo or an LTspice, KiCad or SPICE netlist file.
2. **Check.** See the mistakes that burn parts or leave a circuit dead, and try the circuit before you own a part.
3. **Build.** Every leg gets a hole. The parts go in one by one in 3D, and a checklist comes before the power goes on.

<p align="center"><img src="docs/projects.png" width="270" alt="Ready projects on a phone, with the parts someone has ticked"> <img src="docs/try.png" width="270" alt="Trying a circuit on a phone: a button pressed, with voltages and currents"> <img src="docs/build.png" width="270" alt="A step of the build on a phone, with purple rings where the part goes"></p>

## What it knows

- **470 parts**, every pin from the maker's datasheet and read at least twice. The list is in
  [`catalog/`](catalog/).
- **Microcontroller boards:** Arduino Uno and Nano, Raspberry Pi Pico and two ESP32 boards.
- **Single-board computers:** Raspberry Pi 3B, 4B and 5 and the Jetson Orin Nano developer kit, wired from their
  40-pin header, with a guide to connecting Raspberry Pi cameras.
- **Jumper or flat wires.** For a flat wire, each step says how long to cut it, in mm.
- **A simulation** of steady voltages, currents and heat, to try a circuit before you build it.
- **Checks before power:** a reversed LED or electrolytic, an LED without a resistor, a chip with no power.
- **Sharing.** A short link opens the whole circuit, and on the
  community page you can open, check and build what others posted.

## How well photos are read

The original project, CircuitPlan, measured its reader in December 2026 on 33 schematics it had never seen: about
97% accurate, on hand-drawn and on computer-drawn ones alike. CircuitHobby reads photos the same way and has not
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

The start page offers both. Only reading a photo and describing a project in words use AI. Everything below works
without it: no key, no account, all in your browser.

- **Ready projects.** Tick the parts you have and see what you can make, and what is missing for the rest: 18
  circuits for the Raspberry Pi 3B, 4B, 5 and Pico, the Jetson Orin Nano, Arduino, or no board at all, most with a
  program. They are in [`projects/`](projects/), and every one passes the checks. None has been tried on a real
  board yet.
- **Draw a circuit**, or open an LTspice, KiCad or netlist file.
- **Try it before you build it.** Press the buttons, set the pins, turn the knob, and read the voltage of every
  wire and the current and heat of every part, as a meter would.
- **More checks from it:** a resistor, transistor, regulator or board pin that takes too much, a transistor that is
  only half on, a divider that gives a pin too much voltage, a button that shorts the supply.

The simulation ([`core/src/simulate.ts`](core/src/simulate.ts)) works out the steady state with typical parts. It
doesn't run a board's program or show anything over time. It knows the common parts, not all: one it has no model
of is named, and wires that depend on it read "Not known".

## Describe a project

No schematic? Press **Describe a project**, say what you want to make and which parts you have, and add photos of
them if you like. An AI designs a circuit that comes as close as your parts allow. It says what is missing, what
stands in for what, what it leaves out, and how to plug in what isn't on the breadboard, such as a camera.

- It looks its parts up in the catalog, and a circuit is only shown once every part and pin in it is real and it
  fits a breadboard. What the electrical checks still find is shown with it.
- It is an AI's design: nobody has tested that it does what you want, and the program it may give is not run.

## Connect an AI

Press **Connect AI** in the top bar. There are three ways, and the first one that is set up is used:

| | Where it works | What it takes |
| --- | --- | --- |
| **Your own key** | Everywhere, also on a phone | Sign in with [OpenRouter](https://openrouter.ai), or paste a key from OpenRouter, Google Gemini, OpenAI, Anthropic, or any provider with an OpenAI-compatible API |
| **Your Claude plan** | Only on a site you run on your own computer | `claude auth login`, once |
| **The site's key** | On a site whose owner set one | `ANTHROPIC_API_KEY` in `.env.local`, or as a secret on Cloudflare |

- **Where a key is kept.** Only in the visitor's browser: until they close the tab, or for 30 days if they choose
  that. **Remove key** deletes it at once. It goes from the browser straight to the provider, never through this
  site's server.
- **Which model.** Each provider has a default for each task. Someone can pick another one, such as OpenRouter's free
  models, which are slower and make more mistakes. It has to see pictures and use tools.
- **Another provider, or a model on your own computer.** Give the address of its API and the model's name. It must
  take OpenAI's Chat Completions format and allow requests from a web page.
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
- **Claude Code:** `claude mcp add --transport http circuithobby http://localhost:5173/mcp`
- **Cursor:** add it to `~/.cursor/mcp.json`, or to `.cursor/mcp.json` in a project:

  ```json
  { "mcpServers": { "circuithobby": { "url": "http://localhost:5173/mcp" } } }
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

- The simulation leaves out programs and anything that changes over time, and nothing can tell whether the circuit
  does what you want.
- Full-size (830-hole) breadboards only for now.
- A photo can be read wrong, most often a hand drawing. Compare each step with your schematic before you power
  on.

## Privacy

LTspice, KiCad and netlist files never leave your browser. A photo goes to an AI service only when
you press Read or Plan my circuit, and we keep it only if you tick the box for that. Nothing you share says who you are. All the
details: [docs/privacy.md](docs/privacy.md).

## Feedback

Got a wrong build? [Open an issue](https://github.com/sulabhmatele/circuithobby/issues) with the schematic.
Missing a part? Open one with its part number.

## Put it online

`npm run build` writes the site to `web/dist`, and [`wrangler.jsonc`](wrangler.jsonc) sets it up for Cloudflare
Workers. Set `SITE_URL` to the site's address when you build, for search engines and link previews. Shared links
need a database of your own, as the comment in that file says.

## License and credit

CircuitHobby is Copyright (C) 2026 Sulabh, and is a changed version of
[CircuitPlan](https://github.com/boraiks/circuitplan.com), Copyright (C) 2026 boraiks, who does not make or endorse
it. Free software under the [AGPL-3.0](LICENSE) (AGPL-3.0-only), with no warranty.

| If you… | You… |
| --- | --- |
| build a circuit or project with it | owe nothing. A credit is welcome: *Made with CircuitHobby by Sulabh, https://github.com/sulabhmatele/circuithobby* |
| share it, changed or not | must keep the license, both copyright notices, and the line *Includes work by Sulabh, https://github.com/sulabhmatele* in the source and in the notices it shows, and give the source |
| run a changed version for other people | must do the same, and offer them your source |

The exact terms are in [NOTICE.md](NOTICE.md).
