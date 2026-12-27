# Full parity with RepoLens

ReapoLens has to do everything the latest RepoLens does, and more. This file is the list to check it against.

- **Pinned upstream commit:** `4e8bb002ffeb1cc6a9fe37d38be396cae7c47675` (RepoLens 3.3.0, 2026-12-21)
- **Where the port started:** `499881e3a1bf5281e21ab05f70a8b6f18bde10bd` (RepoLens 3.0.0, 2026-06-13)

"Done" means done against the pinned commit. Moving the pin means redoing the audit.

## The baseline problem

The port was started from 3.0.0, and [PORT.md](../PORT.md) counted 67 of 69 modules done. That count was
right for 3.0.0 and says nothing about the current RepoLens. Between the two commits upstream made 179
commits touching 343 files (51,423 lines added, 8,313 removed). It also moved its sources into `src/`
and reformatted them, so a plain diff overstates the change. With formatting removed:

- 39 modules have the same logic as 3.0.0. Their Blood versions are current.
- 31 modules changed.
- 28 modules are new.

Every page and stylesheet except `mascot.css` changed too.

## Where each module stands

Generated from the code by `node extension/tools/parity-status.mjs --write`. "Blood" means the module's
logic runs in the Blood core and the JavaScript file only talks to the browser. A module that is still
upstream's JavaScript works, but isn't ported.

<!-- parity-status:start -->
| Part | Modules | Lines of code |
| --- | ---: | ---: |
| Portable logic in Blood (`core/`) | 92 | 16394 |
| JavaScript around those modules (host glue) | – | 7548 |
| Host-only modules | 5 | 373 |
| Still upstream JavaScript, to be ported | 0 | 0 |
| Left out on purpose | 1 | – |

| Module | Upstream lines | JavaScript lines here | Status |
| --- | ---: | ---: | --- |
| `ask-library` | 68 | 13 | Blood |
| `ask-repo` | 49 | 7 | Blood |
| `background` | 1808 | 1062 | Blood |
| `background-activity` | 36 | 20 | Blood |
| `backup` | 232 | 17 | Blood |
| `batch` | 127 | 84 | Blood |
| `blueprint-adapter` | 27 | 8 | Blood |
| `cache` | 62 | 58 | Blood |
| `canvas-engine` | 203 | 208 | Blood |
| `canvas-export` | 192 | 7 | Blood |
| `canvas-layout` | 79 | 10 | Blood |
| `coachmark` | 97 | 89 | Blood |
| `collections` | 66 | 32 | Blood |
| `combinator` | 117 | 12 | Blood |
| `combinator-prompt` | 40 | 7 | Blood |
| `compare-repos` | 66 | 7 | Blood |
| `concepts` | 99 | 21 | Blood |
| `content_script` | 117 | 117 | host (runs inside GitHub pages, without extension modules) |
| `decision-log` | 34 | 12 | Blood |
| `deep-dive-lifecycle` | 14 | 7 | Blood |
| `deepdive` | 260 | 65 | Blood |
| `demo-repo` | 72 | 28 | Blood |
| `diagram` | 89 | 7 | Blood |
| `diff-analysis` | 53 | 8 | Blood |
| `docs-quality` | 94 | 9 | Blood |
| `errors` | 103 | 18 | Blood |
| `estimate` | 17 | 7 | Blood |
| `evaluations` | 54 | 41 | Blood |
| `explainers` | 104 | 5 | Blood |
| `exporter` | 201 | 16 | Blood |
| `fetcher` | 190 | 92 | Blood |
| `fits-stack` | 52 | 8 | Blood |
| `format` | 26 | 10 | Blood |
| `graph` | 83 | 16 | Blood |
| `heuristics` | 70 | 11 | Blood |
| `icon-anim` | 99 | 76 | Blood |
| `icon-draw` | 63 | 63 | host (draws the toolbar icon with Canvas2D calls) |
| `ideate` | 110 | 11 | Blood |
| `layouts` | 86 | 16 | Blood |
| `lens-guide` | 102 | 5 | Blood |
| `lens-runs` | 21 | 16 | Blood |
| `library` | 3422 | 1818 | Blood |
| `library-data` | 163 | 62 | Blood |
| `library-filters` | 69 | 14 | Blood |
| `library-scene` | 58 | 5 | Blood |
| `license-compat` | 132 | 14 | Blood |
| `maintenance` | 121 | 18 | Blood |
| `mascot` | 41 | 23 | Blood |
| `mastery` | 60 | 18 | Blood |
| `migrate/velesdb-import` | 40 | 29 | Blood |
| `models` | 87 | 7 | Blood |
| `oauth-anthropic` | 163 | – | excluded (signs in as Claude Code; see "Intentional differences") |
| `oauth-openai` | 192 | 95 | Blood |
| `oauth-pkce` | 16 | 15 | Blood |
| `oauth-xai` | 124 | 72 | Blood |
| `onboarding` | 31 | 16 | Blood |
| `onboarding-copy` | 16 | 2 | Blood |
| `openrouter` | 19 | 11 | Blood |
| `openrouter-catalog` | 18 | 4 | Blood |
| `options` | 905 | 697 | Blood |
| `options-providers` | 351 | 217 | Blood |
| `output-acts` | 49 | 10 | Blood |
| `output-tab` | 3846 | 1316 | Blood |
| `palette` | 148 | 83 | Blood |
| `parser` | 209 | 4 | Blood |
| `prompt` | 69 | 7 | Blood |
| `providers` | 440 | 80 | Blood |
| `repair-graph` | 107 | 4 | Blood |
| `repoing` | 107 | 32 | Blood |
| `retry` | 24 | 24 | Blood |
| `routing` | 61 | 12 | Blood |
| `runner` | 48 | 43 | Blood |
| `safe-html` | 34 | 28 | Blood |
| `scene` | 46 | 14 | Blood |
| `settings-backup` | 58 | 10 | Blood |
| `share` | 43 | 6 | Blood |
| `share-card` | 41 | 12 | Blood |
| `sktpg` | 112 | 9 | Blood |
| `snapshots` | 85 | 20 | Blood |
| `stack-prompt` | 61 | 8 | Blood |
| `stack-scene` | 49 | 4 | Blood |
| `stack-tab` | 118 | 54 | Blood |
| `store` | 409 | 364 | Blood |
| `store/egograph` | 24 | 4 | Blood |
| `store/idb` | 71 | 71 | host (IndexedDB connection and transactions) |
| `store/search` | 61 | 18 | Blood |
| `synergies` | 33 | 7 | Blood |
| `systems` | 106 | 11 | Blood |
| `tag-prompt` | 26 | 7 | Blood |
| `taxonomy` | 126 | 18 | Blood |
| `theme` | 45 | 17 | Blood |
| `tone` | 32 | 12 | Blood |
| `tour` | 49 | 5 | Blood |
| `tour-runner` | 70 | 70 | host (builds and steps the tour card in the page) |
| `url-detector` | 25 | 4 | Blood |
| `verdict` | 74 | 11 | Blood |
| `versus` | 39 | 7 | Blood |
| `whats-new` | 52 | 52 | host (page events and scroll reveals) |
<!-- parity-status:end -->

## Features

**Works** = present and passing upstream's own tests. **In Blood** = its logic is ported and compared with upstream.
**Page tests** play the same clicks and keys in both extensions in Chrome and compare every state of the page.
**Pixel comparison** photographs both extensions in the same state and compares the pictures.
**Event replay** sends the same browser events to both background workers and compares everything they do.

### Interactive visualization

| Feature | Upstream source | Works | In Blood | Checked by |
| --- | --- | --- | --- | --- |
| Blueprint canvas from a Deep Dive | `scene`, `repair-graph`, `canvas-layout`, `blueprint-adapter` | yes | yes | `scene`, `repair-graph`, `canvas-layout`, `blueprint-adapter` tests |
| Drag, pan, zoom; layout kept between visits | `canvas-engine`, `store` (scenes) | yes | yes | `canvas-engine`, `store-scenes`, `idb` tests, page tests (`output`, `library`) |
| Corkboard for the whole library | `library-scene`, `canvas-layout`, `library` | yes | yes | `library-scene`, `corkboard-layout` tests, page tests (`library`) |
| Stack Studio | `stack-scene`, `canvas-layout`, `stack-tab` | yes | yes | `stack-scene`, `stack-layout` tests, page tests (`stack`) |
| Guided tour in dependency order | `tour`, `tour-runner` | yes | yes | `tour` test |
| Export to Excalidraw and SVG | `canvas-export` | yes | yes | `canvas-export` test |
| Tour keys (← → Esc), reduced motion | `tour-runner`, `themes.css` | yes | host | page tests (`output`) |

### Repository intelligence

| Feature | Upstream source | Works | In Blood | Checked by |
| --- | --- | --- | --- | --- |
| Structured scans: recommendation, confidence, evidence, action plan | `prompt`, `parser` | yes | yes | `prompt`, `parser` tests |
| Mental model, risk register, adoption simulation, learning path | `parser`, `output-tab` | yes | yes | `parser` test, page tests (`output`) |
| Next action and trial plan in shared text | `verdict` | yes | yes | `verdict` test |
| Four-act navigation (Decide, Understand, Go Deeper, Act) | `output-acts`, `output-tab` | yes | yes | `output-acts` test, page tests (`output`) |
| Scan ledger: history, trend, sparkline | `snapshots`, `store` | yes | yes | `snapshots`, `store-snapshot-lifecycle` tests |
| Mastery self-check, levels, library filter | `mastery`, `store`, `library`, `output-tab` | yes | yes | `mastery`, `store-mastery` tests, page tests (`library`, `output`) |
| Concepts shared between repos, with optional embeddings | `concepts`, `store`, `background` | yes | yes | `concepts`, `concepts-embeddings`, `store-concepts` tests, event replay |
| Review queue | `library-filters`, `library` | yes | yes | `library-filters` test, page tests (`library`) |
| Graph evidence from the local runner in Deep Dive | `deepdive` | yes | yes | `deepdive` test |
| Goal evaluation, product and website analysis | `mcp/` | yes | yes | see MCP below |

### Providers

| Feature | Upstream source | Works | In Blood | Checked by |
| --- | --- | --- | --- | --- |
| 5 first-class and 17 registry providers, custom endpoints | `providers`, `models`, `background` | yes | yes | `providers`, `models` tests, event replay |
| Live model lists; only free structured models for OpenRouter | `options`, `openrouter-catalog` | yes | yes | `openrouter-catalog` test, page tests (`settings`) |
| Old model names corrected | `models`, `routing` | yes | yes | `models`, `routing` tests |
| Per-task routing and fallback | `routing`, `background` | yes | yes | `routing` test, event replay |
| OpenRouter JSON mode, limits, truncation errors | `openrouter`, `background` | yes | yes | `openrouter` test, event replay |
| Native Ollama calls and the 403 explanation | `providers`, `errors`, `background` | yes | yes | `providers`, `errors` tests, event replay |
| HTTPS-only custom endpoints, private hosts refused | `providers` | yes | yes | `providers` test |
| Scans survive long calls (keepalive, stall watchdog) | `deep-dive-lifecycle`, `background-activity`, `output-tab` | yes | yes | `deep-dive-lifecycle`, `background-activity` tests, page tests (`output`) |
| Sign-in: OpenRouter, xAI, ChatGPT | `options`, `oauth-xai`, `oauth-openai` | yes | yes | `oauth-openai`, `oauth-pkce`, `openai-signin` tests, event replay, page tests (`settings`) |
| Sign-in with a Claude or ChatGPT subscription | `oauth-anthropic`, `background` | left out | – | see below |

### Everything else in the extension

| Feature | Upstream source | Works | In Blood | Checked by |
| --- | --- | --- | --- | --- |
| Onboarding, demo repo, power tour | `onboarding`, `onboarding-copy`, `demo-repo`, `coachmark` | yes | yes | `onboarding*`, `demo-repo`, `coachmark` tests, page tests (`library`, `output`) |
| All 21 themes; Mono Ink by default | `theme`, `themes.css` | yes | yes | `theme` test, pixel comparison of every page |
| Animated toolbar icon during a scan | `icon-anim`, `icon-draw` | yes | yes | `icon-anim`, `icon-draw` tests |
| Vee mascot | `mascot`, `mascot.css` | yes | yes | `mascot` test |
| Loading stages, view transitions, scroll kept per tab | `output-tab` | yes | yes | page tests (`output`) |
| repo.ing fees strip on GitHub | `repoing`, `content_script`, `background` | yes | yes | `repoing` test, event replay |
| Backup and restore, old backups included | `backup`, `store`, `settings-backup` | yes | yes | `backup`, `backup-scenes`, `store-backup` tests, fuzzed save and import sequences, `test:migrate` |
| Libraries from RepoLens 3.0.0 and 3.3.0 | `store`, `store/idb` | yes | – | `test:migrate`: files swapped in place, and Export there, Import here |
| Share card, What's New | `share`, `whats-new` | yes | yes | page tests (`share`, `news`) |
| Store package, release checks | `tools/` | yes | tooling | `package-extension` test |

### MCP server

`repolen mcp` is a native server in Blood, with no Node and no npm packages. Setup and tools are described in
[mcp/README.md](../mcp/README.md).

| Tool | Upstream source | Blood | Status |
| --- | --- | --- | --- |
| `scan_repo` | `mcp/scan-repo.js` | `cli/mcp_run`, `core/mcp_prompts` | works |
| `deep_dive` | `mcp/deep-dive.js` | same | works |
| `blueprint_scene` | `mcp/blueprint-scene.js` | same, `core/canvas` | works |
| `compare_repos` | `mcp/compare-repos.js` | same | works |
| `evaluate_for_goal` | `mcp/evaluate-for-goal.js` | same | works |
| `analyze_product` | `mcp/analyze-product.js` | same, `cli/mcp_fetch` | works |
| Local HTML reports | `mcp/report.js` | `core/mcp_report` | works |
| Protocol, over stdio | `@modelcontextprotocol/sdk` | `cli/mcp_server` | works |
| `check_dependency` | – | `cli/mcp_run`, `core/decision` | new |

Evidence, all against the pinned upstream:

| Check | Result |
| --- | --- |
| Upstream's own MCP tests, unmodified (`mcp/tests/upstream`) | 38 of 38 pass |
| Random input to 15 functions (`mcp/tests/fuzz.mjs`) | 45,000 comparisons, 0 different |
| Both servers side by side (`mcp/tests/wire.mjs`), two seeds | 1,200 requests, 554 of them failures, 0 different |
| Protocol, evidence, untrusted content, secrets, network (`mcp/tests/server.test.js`) | 31 of 31 pass |

The side-by-side run compares answers, model prompts and reports. It sets aside the differences listed under
"Intentional differences", clock times, and the wording of JSON parser errors. The model in these tests is a
stand-in; no paid model has been called.

### Test results

The last full run, on 2026-12-24. "Different" means apart from the differences listed below, which the tests apply
by name.

| Check | Result |
| --- | --- |
| Upstream's own suite, on upstream | 1,005 of 1,005 pass |
| The extension's unit tests, upstream's included | 1,031 of 1,031 pass |
| Blood tests (`./dev.sh test`) | 63 of 63 pass |
| MCP tests (`./dev.sh mcp`) | 69 of 69 pass |
| Every exported function, random input (`test:parity`) | 96,948 comparisons, 0 different; upstream crashes on 77 more |
| Browser events replayed into both (`test:replay`) | 4,800 runs, 66,302 events, 0 different |
| Pages clicked through in both (`test:pages`) | every page, 0 different |
| Pages photographed in both, all 21 themes (`test:visual`) | 224 views, 0 different |
| Libraries moved from 3.0.0 and 3.3.0 (`test:migrate`) | 8 of 8, nothing lost |
| Evaluation set of 31 labeled repositories (`repolen eval`) | 26 right, miss cost 6 of 73, as before the port |

One unit test, a canvas with a million parts, needs about 2 seconds and can pass its 5-second limit when the
computer is busy.

### Only in ReapoLens, and staying

| Feature | Where | Status |
| --- | --- | --- |
| Native command-line tool | `cli/` | works |
| Evidence-based verdicts: five hazards, expected loss, two risk profiles | `core/decision/decision.blood` | works in the CLI, MCP server and extension |
| OSV, registry deprecation and maintainer evidence | `core/decision/evidence.blood`, `core/decision/gather.blood` | works in the CLI, MCP server and extension |
| Which missing evidence would change the verdict | `core/decision/decision.blood` | works in the CLI, MCP server and extension |
| Capability boundaries: the core can't reach network, disk, keys or clock | `core/` declares no `needs`; `./dev.sh check` | works, with a [compiler gap](blood-issues.md) worked around |
| Offline evaluation set | `eval/` | works |
| One decision engine for CLI, extension and MCP server | `core/decision` | works: one set of rules and one list of what to read, for all three |

## Intentional differences

**Claude subscription sign-in is left out.** Upstream signs in with Claude Code's client ID, sends its
beta headers, and opens each request with "You are Claude Code, Anthropic's official CLI for Claude" so
that subscription tokens are accepted. That presents RepoLens as another product. Anthropic works with a
Console API key.

**ChatGPT subscription requests are left out.** Since 3.1.1 upstream sends them to
`chatgpt.com/backend-api/codex/responses`, an endpoint for OpenAI's Codex CLI. ReapoLens keeps the 3.0.0
flow: the sign-in is exchanged for an ordinary API key. OpenAI only allows that on accounts with API
access, which most Plus and Pro plans lack, so those users have to paste a key.

Because of these two, the extension doesn't ask for access to `chatgpt.com` or `console.anthropic.com`.

**WebAssembly.** The manifest allows `wasm-unsafe-eval`, which Chrome requires to run the bundled core. The
package check still refuses every other relaxation.

**Things the analysis page gets right that upstream 3.3.0 does not.** Each has a check in
`extension/tests/parity/output-scenes.mjs`:

- Arrow and number keys reach every tab. Since upstream's move to four acts they do nothing on Decide, and
  the arrows can't leave an act.
- Tabs that "Worth noting" points to have their dot again. Upstream puts the dots on buttons that don't
  exist yet.
- A half-finished understanding check survives another lens finishing. Upstream starts it over.

Bugs in 3.0.0 that the port fixes are listed in [PORT.md](../PORT.md). These are still in the pinned
upstream; each has a test in `extension/tests/port-fixes.test.js`:

- A Deep Dive part of kind "constructor" broke the canvas. A model or concept with that name broke too.
- The guided tour crashed on an edge to a missing part.
- Custom endpoints could point at private addresses written as `[::ffff:127.0.0.1]`, `[fe90::1]` or
  `localhost.`, and a key would have been sent there. Hosts with non-ASCII letters now need their `xn--` form.
- Sparklines put the stroke color into the page unescaped.

**The evidence check on the analysis page.** New, and the only addition to that page. It runs beside the AI scan,
needs no key, and is there on the loading screen and after a failed scan. It judges for production or a
prototype. Before it starts it asks GitHub how many anonymous requests are left (asking is free) and waits for a
click when there are fewer than 20, so scans never run out because of it. It needs no new permissions. Tested in
`extension/tests/evidence.test.js` and `extension/tests/parity/evidence-scenes.mjs`; every other part of the page
is still compared with upstream.

**Text from outsiders is fenced in every prompt.** Upstream pastes a repository's description, README and file names
into its prompts, and only the scan's README has a (fixed) border that a README can imitate. Here all of it sits
between two markers with a number made from the text itself, and the text can't contain the marker. The rest of
each prompt is upstream's to the character. Scans grow by about 50 tokens. Tested for every prompt in
`extension/tests/prompt-fence.test.js`; the comparison tests take the markers off first
(`extension/tests/parity/intended.mjs`).

**Current models.** Upstream's model lists date from RepoLens 3.3.0 and many of those models are gone. The lists,
defaults and requests here were updated on 2026-12-24 from the providers' own documentation and public model lists.
No request was sent with a real key, so the new models are untested against the live services.

- Claude Sonnet 5.6 is the default in the extension, the command line and the MCP server. Its reply starts with a
  thinking block, which upstream would read as an empty answer. A declined request says so, and Anthropic may pass it
  to another Claude model first (`fallbacks`, a beta feature).
- Thinking counts toward the length limit, so replies get up to 16,000 tokens instead of 4,096 (8,192 on OpenRouter),
  and more time: 2 minutes in the extension, 3 in the command line and the MCP server. Azure, custom endpoints and
  replaced addresses keep 4,096, because the model behind them may be small.
- OpenAI gets the limit under its current name, `max_completion_tokens`. The Kimi Coding Plan address was wrong.
- A saved model that its provider has retired is replaced by a current one. A saved model that still works is kept,
  and Settings shows it even when the menu no longer offers it. The local Ollama list is unchanged.

`extension/tests/parity/models.patch` makes the same change to a copy of upstream before the comparison tests run, so
everything is still compared to the character. Also tested in `extension/tests/ai-models.test.js` and
`cli/ai_tests.blood`.

**Smaller safety changes in the extension.** See [SECURITY.md](SECURITY.md):

- Scores and percentages in a `style` are always numbers. Upstream puts a model's or a backup's text there, which
  can cover the page or load an outside picture (`extension/tests/parity/hostile-scenes.mjs`).
- The pages' content policy also limits pictures, fonts, forms and `<base>` to the extension itself.
- Only the reply to a ChatGPT sign-in that RepoLens started is handled. Upstream reacts to any
  `localhost/auth/callback` address: it closes the tab, and an error there cancels a running sign-in
  (`extension/tests/openai-signin.test.js`).
- The scaffold for `CLAUDE.md` opens with a note that it is information, not instructions, and keeps each piece of a
  project's text on one line (`extension/tests/exporter.test.js`).
- An imported cache entry is trimmed like one RepoLens saved itself (`extension/tests/cache-backup.test.js`).
- The Gemini key travels in a header, not in the address.

**The command line judges packages too**: `repolen npm:react`, `repolen pypi:requests`.

**The MCP server.** Tested in `mcp/tests/server.test.js` unless noted:

- `scan_repo`, `compare_repos` and `evaluate_for_goal` carry an `evidence_verdict` from the decision engine, and
  the model sees it when it compares or evaluates. `check_dependency` returns that verdict alone, without an AI key.
- Reports for `evaluate_for_goal` and `analyze_product` show their results. Upstream puts both through the scan
  template, which has no place for them.
- READMEs and files from GitHub are read as UTF-8. Upstream reads them byte by byte, so "naïve" reaches the model
  as "naÃ¯ve".
- The Google key travels in a header. Upstream puts it in the address, where logs and proxies can keep it.
- Repository names that could change the request, such as `a/..` or `a/b?x=1`, are refused.
- `analyze_product` checks the address it actually connects to, and a name with no address is refused.
- A package only gets a repository's record when that repository names the package: in npm's signed build record, a
  manifest, or its README's install command. Anyone can link a famous repository from their own package.
- An answer opens with what the evidence says when that is anything but "use". A comparison's winner,
  recommendations and risks can only be repositories that were compared, and no claim of a model is marked
  `verified`. Upstream passes on whatever the model says. The comparison tests apply exactly this change to
  upstream's answers (`mcp/tests/fuzz.mjs`).
- Report files can only be read by you, and a product page with all its redirects gets 20 seconds in total.
- `opened` in the answer says whether the report really opened.
- Invalid parameters get a short message. Upstream sends its validation library's full report.

## Blockers

None so far that stop a feature. Limits of Blood 0.0.22 that shape the work:

- A WebAssembly core can't call back into JavaScript and wait for a promise in every browser ReapoLens
  supports, so network, storage and page access stay in JavaScript. Blood builds the requests and reads the replies.
- `std.io.StdinLineReader` can't skip a line that is too long, so the MCP server reads standard input itself.
  A program that shows it is in [blood-issues.md](blood-issues.md).
- `caps` in a package manifest aren't enforced between workspace members, so a check in `./dev.sh check` keeps the
  core from asking for anything. A program that shows it is in [blood-issues.md](blood-issues.md).
- Blood is pre-alpha and its TLS code has had no security audit. That matters for the CLI and the
  MCP server, which make their own connections. The extension uses the browser's.

## How to reproduce

    git clone https://github.com/New1Direction/RepoLens.git ~/code/RepoLens-upstream
    git -C ~/code/RepoLens-upstream checkout 4e8bb002ffeb1cc6a9fe37d38be396cae7c47675
    cd extension && npm ci --ignore-scripts
    npm test                  # upstream's tests, plus the port's own
    npm run test:parity       # fuzz every export against upstream
    npm run test:replay       # replay browser events into both background workers
    npm run test:pages        # click through both extensions in Chrome
    npm run test:visual       # compare every page pixel by pixel
    npm run test:migrate      # move a library from RepoLens 3.0.0 and 3.3.0 to the port
    npm run test:chrome       # the core runs in a real extension page
    npm run package:check     # Chrome Web Store rules
