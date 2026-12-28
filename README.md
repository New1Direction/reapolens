<div align="center">

<img src="site/img/icon.svg" width="104" alt="A hooded reaper with a lens for a face">

# ReapoLens

**Reap any repo. Keep the parts that work.**

<img src="docs/images/reapolens.gif" width="860" alt="A filter is taken out of a drone autopilot and clicked into a build that finds the right speed for old tapes">

```sh
curl -fsSL https://new1direction.github.io/reapolens/install | sh
```

For Macs with an M chip and macOS 15 or newer. Free, MIT, written in [Blood](https://github.com/anomalyco/blood).

[Website](https://new1direction.github.io/reapolens/) · [How it works](docs/WORKSHOP.md) · [Examples](examples/)

</div>

## What it does

1. **Takes a repo apart.** Give it a GitHub repo. You get its parts, each with what goes in and what comes out.
2. **Finds the ones that work.** It runs the parts in a sandbox on your Mac and marks the ones that run.
3. **Clicks them together.** Snap parts from different repos into something new, by hand or with your AI.

![The shelf: parts from six public repos, each with what goes in and what comes out](docs/images/shelf.jpg)

## Use it from Claude Code

Open **Settings** in the app and press **Connect** next to "ReapoLens inside Claude Code". Or run:

```sh
claude mcp add --scope user reapolens -- /Applications/ReapoLens.app/Contents/MacOS/ReapoLens mcp
```

Then ask things like:

- *Should I depend on Marak/colors.js?*
- *Take rough-stuff/rough apart and find the part that draws a curve.*
- *Which parts on my shelf turn text into a list?*

It works with every program that speaks MCP. The parts, the shelf and the dependency check need no AI key.

**In the next download, and already in the code here:** your agent can use every main tool without an AI key, and Rust and Rattle
parts run, too. With a [TypeSafe](https://console.typesafe.ai/keys) key, a small model called Jev says how well each
part fits what you asked. On 120 test questions the right part came first 91 times instead of 34. It can also look on GitHub for
what your shelf doesn't have. A search costs about 0.03 cents. Paste the key in **Settings**.

## Good to know

- **It stays on your Mac.** The app goes online only for what you ask, and has no account and no tracking.
  If you switch Jev on, TypeSafe gets what you search for and descriptions of public parts, never code or anything private.
- **Licences stay with the code.** Every part remembers its repo, its commit and its licence.
- **Parts run from** JavaScript, TypeScript, Python, C, C++, Java and Go. Many more languages can be taken apart and read.
- **It's early.** Blood is brand new and nobody has audited its network code. "Runs" means a part ran, not that its answer is right. See [Security](docs/SECURITY.md).
- **Apple hasn't signed it.** The install line checks the download before it puts it in Applications.

## Build it yourself

```sh
git clone https://github.com/New1Direction/reapolens.git && cd reapolens
./dev.sh doctor    # says what's missing
blood pkg fetch
./dev.sh app       # makes ReapoLens.app
./dev.sh build     # makes the command line tool, ./repolen
```

`./dev.sh test` runs the tests. Bugs and ideas are welcome in [Issues](https://github.com/New1Direction/reapolens/issues).

## Also in here

- [`extension/`](extension/): RepoLens for Chrome, which this grew out of
- [`demos/`](demos/): five small tools it helped to make, with their tests
- [`docs/`](docs/): how the workshop, the research and the benchmarks work
- [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md): the projects it learned from

[MIT](LICENSE)
