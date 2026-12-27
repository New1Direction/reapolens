# Porting RepoLens v3 to Blood

How the extension calls the Blood core, and which bugs of RepoLens 3.0.0 (`499881e`), where the port started, it
fixes. How it compares with the latest RepoLens is in [docs/FULL-PARITY.md](docs/FULL-PARITY.md). `extension/` keeps v3's files, names and exports; a ported file is a thin shim that
calls the Blood core, one WebAssembly file built from `core/`.

## How a call works

`call('module.fn', ...args)` in `extension/src/core/bridge.js` sends the arguments as a JSON array
and gets JSON back. If the Blood function fails, the bridge throws the `Error` v3 threw.

What stays in JavaScript: `chrome.*`, `fetch`, IndexedDB, the DOM, the clock, and callbacks.
Blood builds the requests and prompts, parses the replies and makes the decisions.

The checks are listed in [docs/FULL-PARITY.md](docs/FULL-PARITY.md#how-to-reproduce).

## Known differences from v3

- Cutting text in the middle of an emoji drops the half character. v3 kept a broken half.
- Repo names sort by ICU's root order for ASCII. Every supported platform only allows ASCII names.
  Collection names, which users type, still use the browser's locale.
- Stored timestamps are read as ISO 8601, the only format RepoLens writes.
- If a model reply repeats a JSON key, the first one wins; in v3 the last one did.

Bugs in v3 that the port fixes:

- Comparing repos in the Library crashed when one of them had changed fit level.
- GitHub READMEs and source files were decoded as Latin-1, so the AI saw garbled accents, dashes
  and non-English text.
- The Share button did nothing when the description or summary held a character such as a long
  dash or an emoji. Old share links still open.
- The daily check for repos not scanned in 14 days always counted zero, so its Library banner
  never appeared.
- A failed ChatGPT sign-in deleted the OpenAI key already saved, so any page that opened a forged
  callback address could remove it. Its error could also read "[object Object]".
- Batch Scan put the pasted URL and error text into the page as HTML. They are escaped now.
- In the Library:
  - "Select all" also picked repos hidden by a decision, language or collection filter, so "Delete
    selected" would have removed repos that weren't on screen.
  - "Auto-organize" always failed. The `o` key opened an empty GitHub search.
  - The stats bar showed HTML tags as text, and it and the decision counts went stale after a
    decision or a delete.
  - Decisions made on the Verdict tab had no date. Compact view was forgotten on reload.
  - The digest left language and license blank, and a quote near the 200th character of a blurb
    broke its CSV. Links for npm, PyPI and GitLab repos went to GitHub.
  - Shortcuts fired with Cmd or Ctrl held, so Cmd+C added a repo to the comparison.
- On the analysis page:
  - A scan that timed out stayed on the loading screen forever. It now shows the error and Retry.
  - The header's decision badge never appeared, and the "Clear" button for a decision only showed
    after a reload. Decisions made in the Library had no date here.
  - The "Run all lenses" counter stopped at 3 of 5. It counts all six lenses to the end.
  - Every lens update redrew all lens tabs and wiped a question being typed.
  - The command palette's button did nothing, its recent repos had no names, and typing in it failed.
  - "Copy" on the verdict gave no feedback, and copying twice left a button on "Copied".
  - The loading bar jumped back on every check, and the current Deep Dive step was marked as done.
  - Alternatives named without an owner linked to `github.com/<name>`. They open a GitHub search.

One more difference: scanning a right-clicked link with only a model chosen and no key now says so
at once, instead of after fetching the repo.

Speed is in [docs/BENCHMARKS.md](docs/BENCHMARKS.md).

Where each module stands today is in [docs/FULL-PARITY.md](docs/FULL-PARITY.md#where-each-module-stands).
