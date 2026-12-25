> [!NOTE]
> This is a changed version of [CircuitPlan](https://github.com/boraiks/circuitplan.com) by boraiks, changed by
> [Sulabh](https://github.com/sulabhmatele) from 25 December 2026 on. It isn't connected with the original site,
> and circuitplan.com doesn't have these changes. License and credits: [NOTICE.md](NOTICE.md).

<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/logo-dark.svg">
  <img src="docs/logo.svg" width="120" height="120" alt="">
</picture>

# CircuitPlan

Turns a schematic into a breadboard layout you can build one step at a time.

<a href="https://circuitplan.com"><img src="docs/hero.webp" width="960" alt="A schematic is read and its parts are placed on a 3D breadboard, one by one, with jumper wires or flat wires."></a>

**[circuitplan.com](https://circuitplan.com)** · free, no account · open source · [looking for sponsors](#sponsors-wanted)

<a href="https://news.ycombinator.com/item?id=50818495"><img src="docs/hacker-news.svg" width="280" height="56" alt="Featured on Hacker News: front page, 108 points, 11 December 2026"></a>&nbsp;
<a href="https://fabscene.com/new/make/circuitplan-schematic-photo-to-breadboard-web-app/"><img src="docs/fabscene.svg" width="280" height="56" alt="Featured on FabScene, Japan, 6 December 2026"></a>

English · [Deutsch](docs/translations/README.de.md) · [Español](docs/translations/README.es.md) · [Français](docs/translations/README.fr.md) · [Português](docs/translations/README.pt-BR.md) · [Türkçe](docs/translations/README.tr.md) · [日本語](docs/translations/README.ja.md) · [简体中文](docs/translations/README.zh-CN.md)

</div>

## How it works

<table>
  <tr>
    <th width="33%">1. Snap</th>
    <th width="33%">2. Check</th>
    <th width="33%">3. Build</th>
  </tr>
  <tr>
    <td><img src="docs/snap.png" alt="The start page on a phone: a 555 schematic and a button to take a photo of yours"></td>
    <td><img src="docs/check.png" alt="A photo of a schematic above the redrawn one. Capacitor C1 is marked in both, with the question: same on your schematic?"></td>
    <td><img src="docs/build.png" alt="Step 8 of 20: a capacitor stands over holes c9 and c10, with its minus and plus legs marked"></td>
  </tr>
  <tr>
    <td valign="top">Take a photo of your schematic, open an LTspice <code>.asc</code>, KiCad <code>.kicad_sch</code> or SPICE netlist (<code>.cir</code>, <code>.net</code>) file, or draw it in the app.</td>
    <td valign="top">See what was read next to your photo, one part at a time. Same? Go on. Different? Fix it.</td>
    <td valign="top">Every leg gets a hole. The parts go in one by one in 3D, and a checklist comes before the power goes on.</td>
  </tr>
</table>

Files are read in your browser, without AI. Photos are read with AI, and you check each part against your
photo before you build.

## What it knows

- **470 parts**, every pin from the maker's datasheet and read at least twice. The list is in
  [`catalog/`](catalog/).
- **Microcontroller boards:** Arduino Uno and Nano, Raspberry Pi Pico and two ESP32 boards.
- **Single-board computers:** Raspberry Pi 3B, 4B and 5 and the Jetson Orin Nano developer kit, wired from their
  40-pin header, with a guide to connecting Raspberry Pi cameras.
- **Jumper or flat wires.** For a flat wire, each step says how long to cut it, in mm.
- **Checks before power:** a reversed LED or electrolytic, an LED without a resistor, a chip with no power.
- **Sharing.** A short link opens the whole circuit, and on the
  [community page](https://circuitplan.com/#/community) you can open, check and build what others posted.

## How well photos are read

**About 97% accurate, on hand-drawn and on computer-drawn schematics alike.** Measured in December 2026 on 33
schematics the reader had never seen.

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
- **Your own API key.** You can use your own [Anthropic API key](https://platform.claude.com/settings/keys), for
  this and for reading photos. It stays in your browser and goes only to Anthropic. A site without a key of its
  own (`ANTHROPIC_API_KEY`) works this way too.
- **Claude Code instead of a key.** On your own computer the site can use the
  [Claude Code](https://code.claude.com/docs/en/setup) you are signed in to, with your Claude plan. Run
  `claude auth login` once, then `npm run dev`, and open `http://localhost:5173/#/make` in a browser on that
  computer. It plans circuits and reads photos of schematics within your plan's limits. An API key in `.env.local`
  goes first, and `CLAUDE_CODE=off` there turns this off. The site never sees your sign-in: it starts the
  `claude` program, with no access to your files or commands. A published site can't offer this:
  [Anthropic doesn't allow it](https://code.claude.com/docs/en/legal-and-compliance), so visitors there use their
  own API key or the site's.
- **For whoever runs the site:** with the site's key, each plan counts as 30 cents towards its daily limits
  (`CENTS_PER_NETWORK`, 40 if not set, and `CENTS_PER_DAY`, 200). `PLAN_MODEL` picks another model.

## Use it from an AI chat (MCP)

`https://circuitplan.com/mcp` gives an AI chat or coding agent the same catalog, checks and breadboard layout, so
it doesn't make up pins. Nothing to install and no account.

<details>
<summary>Set it up</summary>

- **claude.ai and Claude Desktop:** Settings, Connectors, Add custom connector, with the URL above.
- **ChatGPT** (on the web): in [Plugins](https://chatgpt.com/plugins), press + and Add custom MCP server. Give
  the URL above with No authentication, then Create as a plugin.
- **Claude Code:** `claude mcp add --transport http circuitplan https://circuitplan.com/mcp`
- **Cursor:** add it to `~/.cursor/mcp.json`, or to `.cursor/mcp.json` in a project:

  ```json
  { "mcpServers": { "circuitplan": { "url": "https://circuitplan.com/mcp" } } }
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

- Not a simulator: it can't tell whether the circuit does what you want.
- Full-size (830-hole) breadboards only for now.
- A photo can be read wrong, most often a hand drawing. Compare each step with your schematic before you power
  on.

## Privacy

LTspice, KiCad and netlist files never leave your browser. A photo goes to an AI service (Anthropic) only when
you press Read or Plan my circuit, and we keep it only if you tick the box for that. Nothing you share says who you are. All the
details: [docs/privacy.md](docs/privacy.md).

## Feedback

Got a wrong build? [Open an issue](https://github.com/boraiks/circuitplan.com/issues) with the schematic.
Missing a part? Open one with its part number.

## Sponsors wanted

CircuitPlan is free and has no ads. It is made for students in their first electronics labs, their teachers and
makers. If you sell parts, boards or tools to them, your logo can be on every page of the site and here.

**[What sponsors get](docs/sponsors.md)** · **[hello@circuitplan.com](mailto:hello@circuitplan.com)**

## License

Copyright (C) 2026 boraiks. Free software under the [AGPL-3.0](LICENSE) (AGPL-3.0-only): use it, change it,
share it. If you run a changed version for other people, share your changes too. The name and logo are not part
of the license: a changed version needs a name of its own.
