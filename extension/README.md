# RepoLens for Chrome

![Version](https://img.shields.io/badge/version-3.3.0-c2691c)

Open a GitHub, GitLab, npm or PyPI page, click the icon, and get a straight answer: should you use this? This is
RepoLens 3.3.0 with its logic rewritten in Blood. It looks and works the same, and keeps its name and version so your
data and settings carry over.

## Install

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and pick this folder. There is nothing to build.
3. Settings open the first time. Connect one model, or pick **Ollama** to run one on your computer without a key.

## What you get

|                                                 |                                                                                                                          |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| **Evidence check**                              | Use, caution or avoid from public records, without AI. It appears while the model is still reading. New in this version. |
| **Verdict**                                     | How well it fits, the next step to take, the evidence, and a 30-minute trial plan                                        |
| **Deep Dive**                                   | The parts, how they build on each other, and a plain-English explanation with a self-check                               |
| **Canvas**                                      | A map of the repo you can drag and zoom, a guided tour in dependency order, export to Excalidraw or SVG                  |
| **Library**                                     | Everything you scanned: search, sort, boards, notes, decisions, a tech radar, a review queue, side-by-side comparison    |
| **Corkboard**                                   | Your whole library as one map of related repos                                                                           |
| **Discover**                                    | GitHub search and recommendations based on what you adopted                                                              |
| **Synergies, Versus, Combinator, Stack Studio** | What goes with it, what beats it, and what you could build                                                               |
| **21 themes**                                   | And Vee, the mascot, who can be turned off                                                                               |

## Models

Bring your own key. Claude, Grok, OpenRouter, Gemini and Nous come first and back each other up; if one fails, the next
one takes over. OpenAI, DeepSeek, Groq, Azure, Ollama and a dozen more work too, and so does any compatible address.
Each part of a scan can use a different model.

You can sign in to OpenRouter, xAI and ChatGPT instead of pasting a key. ChatGPT sign-in needs a plan with API access.
Signing in with a Claude subscription isn't supported; use a Console API key.

## Your data

Your library lives in this browser. There is no account and no RepoLens server. **Library → Export** saves everything
to one file, without your API keys. [PRIVACY.md](PRIVACY.md) lists what is stored, what is sent, and to whom.

## Develop

```sh
npm ci --ignore-scripts
npm test                 # unit tests
npm run test:chrome      # the core runs in a real extension page
npm run lint && npm run format:check && npm run check:release
npm run package          # the zip for the Chrome Web Store, in dist/
```

The logic is in [`../core`](../core). After changing it, run `../wasm/build.sh`, which writes
`src/core/wasm-bytes.js`. The tests that compare this extension with the original are described in
[docs/FULL-PARITY.md](../docs/FULL-PARITY.md#how-to-reproduce).

Deep Dive can also use the optional RepoLens runner on `localhost:9191`, which measures a repo's code without
running it.
