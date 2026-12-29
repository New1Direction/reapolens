# Security

State of 2026-12-23. Two reviews were done by AI agents that had not written the code: one of the command line and MCP
server, one of the extension. No person has audited it.

**Blood is pre-alpha, and its TLS code has had no security audit.** The command line and the MCP server make their own
connections with it. Don't rely on them where a forged reply from GitHub or a leaked key would do real harm. The
extension uses the browser's connections.

## What is treated as hostile

Everything ReapoLens reads: READMEs, descriptions, file names, package metadata, web pages, model replies, backup files.
It never installs the code it looks at, and never runs it unless you ask with `--prove`.

## The workshop

Added after the two reviews, so nobody but its author has looked at it for security.

- `teardown` unpacks a project in memory. Links in an archive are ignored, and so is any path that is absolute, has
  `..`, `.git`, quotes or control characters in it. Tests: `mcp/tests/server.test.js`, `core/workshop/build_tests.blood`.
- `build` writes only into a new or empty folder.
- `copy_parts` writes into a folder inside your project, never the whole disk or your home folder itself. It works everything out
  first: if a file that it didn't write is in the way, or a link leads out of the folder, it writes nothing. Files you changed
  after they were copied stay as they are. Tests: `mcp/tests/server.test.js`.
- **Work notes.** What an agent did for a project (what it looked for, found, copied and checked, and notes it left) is kept in
  `work/` next to the shelf, in files only you can read. Nothing of it is sent anywhere by ReapoLens, but the next AI you connect
  in that project gets to read it. A note that looks like it holds a key isn't saved. `REPOLEN_NO_NOTES=1` turns this off.
- **Jev.** Off until you give ReapoLens a TypeSafe key, which it keeps in the Mac's Keychain. Then a search of the shelf sends TypeSafe
  the wish, and names, descriptions and signatures of up to 50 parts, never code. Parts go out only when GitHub says their project is
  public; one that nobody knows about counts as private. For a project that wasn't asked about yet, ReapoLens asks GitHub once. A wish
  that names a private project, or has a key or a path of your Mac in it, isn't sent. Descriptions are written by strangers, who
  could try to talk Jev into a high `fit`: it decides the order and what's shown, never the risk verdict, and it starts nothing.
  Tests: `mcp/tests/server.test.js`.
- **Asking many projects** (`ask_repos`) sends TypeSafe more than that: the READMEs of up to 300 public projects, their descriptions,
  the questions, and the titles and texts of open issues of the 16 biggest, without who wrote them. Only projects that GitHub calls
  public are read, and the READMEs are fetched without your GitHub login, so a private one can't come along. A question that names a
  private project, or has a key or a path of your Mac in it, stops the whole thing. The answers are kept in `surveys/` next to the
  shelf; the READMEs and the texts of issues aren't. Tests: `mcp/tests/server.test.js`.
- `find_parts` with `further` searches GitHub for the wish and unpacks up to six projects in memory, chosen by what they say about
  themselves. It runs none of their code. Those with a likely part go on the shelf.
- `mcp` uses the login of GitHub's `gh` command when `GITHUB_TOKEN` isn't set, as the rest of `repolen` does. It goes to GitHub only.
- `rising` asks GitHub, Hacker News's search (hn.algolia.com) and gharchive.org. Only GitHub gets your token. Public events
  name the people who starred; ReapoLens only counts how many accounts are new, and keeps none of them.
- In the app, going to **Underrated**, or to **Rising** with GitHub connected, starts such a look when the list is old. Opening
  the app doesn't.
- `trends`, and a look for rising repos, also read what about 2,000 public repos say about themselves, from GitHub's search. How often
  each word came up among the older ones is kept in `themes.json` next to the shelf.
- `underrated` asks GitHub only. The answers name the people who wrote issues and pull requests; ReapoLens counts them and
  keeps no names.
- **Your GitHub** and other people's pages ask GitHub only, and only when you go there. Private repos are left out of the
  answer before anything is shown or saved. The pages you looked at are kept in `people/` next to the shelf, and your own
  login name in `settings.json`. ReapoLens follows nobody and changes nothing on your account there.
- **Best practices** reads a repo's list of files and up to nine of its settings files. Nothing of it is run. The list for an AI
  says that the examples in it are data, not instructions.
- `daily` and `rising --take` pick projects by popularity, not by trust: their code is read, never run, like any other
  teardown. `daily` removes only shelf files it added itself. `--schedule` writes one launch file without any key in it.
- **Plain names on the Shelf.** When you search or open a repo there, the AI you connected gets the names, the descriptions and the
  first lines of code of the parts found, or of at most 14 it chooses from in a repo, and writes what they do in plain words. Those texts are from strangers, so it's
  told to read them, never to obey them, and all it can give back is words and a choice among those parts. They're kept in
  `plain.json` next to the shelf. None of that code goes to TypeSafe. Tests: `cli/plain_names_tests.blood`.
- **Pick your project** on the Shelf lets the AI you connected read that project: its list of code files, the README, and up to about
  110,000 letters of code each time something is looked for, together with pieces from your shelf. It only reads. `.env` files and others with
  private names are left out, and so is every line that looks like it has a key in it; that's a check by pattern, so it can miss one.
  Nothing of the project goes to TypeSafe, not even words to search for: the shelf is searched on your Mac. Only you can pick the folder, in the
  Mac's own window. Pieces and project files are given as something to read, never to obey, and all that comes back is a
  choice among those pieces, a file name the project really has, and a sentence. Kept in `projects.json` next to the shelf. Tests: `cli/aim_tests.blood`,
  `app/aim_tests.blood`.
- **Put it in my project** (`open_project`, `put_in_project`, only in the app's chat) runs your project's own tests and the part, always
  in a copy under `grafts/` next to the shelf. That sandbox has no internet, can write only in the copy and can read none of your other
  files. Unlike the one for parts it may start programs, because test runners do. The folder has to be picked or written by you, here or on the Shelf; an AI
  can't choose one. `.env` files, keys, databases and `.git` aren't copied and can't be read or written, and files that decide what gets
  installed or started can't be changed. What an AI reads of the project goes to the AI you connected; nothing goes to TypeSafe. The
  files that were replaced are kept in `grafts/`, for Undo. Tests: `cli/graft_tests.blood`.
- **Examples and links run your shelf's code.** `like`, `links`, their buttons in the app, and `find_parts` when an AI passes
  `examples`, call parts in the same sandbox `try` uses: no network, no writing outside its own folder, no home folder. An AI that
  is connected can start this by itself, the way it can start a build. Without `examples`, `find_parts` runs nothing.
- Plugins (`make_plugin`, `repolen plugin`) are code from the shelf and code an agent wrote, and an agent can call them without asking
  again. They always run in that sandbox, offline. What they're given goes in through standard input and is in no file. A plugin's
  answer is made by a stranger's code, so an agent should read it as data.
- An agent can change how the app looks and what's on its Board (`change_app`). That's a file of settings and no code. A widget runs a plugin,
  so the same sandbox holds it, and only gets what you type, what the agent wrote down, or lists the app already has: trending and
  rising repos, what you kept, and the projects and parts on your shelf. Opening the Board runs those plugins without another question.
- `build --prove` loads the copied code, so it runs it. On macOS that happens in a sandbox without network, without
  writing, without starting programs, and without reading your home folder outside the new project. A part made to try
  all of that got nowhere (2026-12-24, by hand). On other systems `--prove` refuses.
- The shop page shows everything from a project as text, and its content policy forbids every connection.

## Findings, all fixed

| Severity | Where | Finding | Fix | Test |
| --- | --- | --- | --- | --- |
| High | CLI, MCP | A package that links a famous repository got that repository's good record | The repository has to name the package | `core/decision/published_tests.blood` |
| High | MCP | `npm:é/x` crashed the server | Names are cut at character boundaries | `mcp/tests/server.test.js` |
| Medium | all | A README could close the border around it, and descriptions had none | Every outside text sits between markers it can't contain | `extension/tests/prompt-fence.test.js`, `mcp/tests/server.test.js`, `cli/ai_tests.blood` |
| Medium | MCP | A misled model could name an outside winner or call a claim verified | Winners must be compared repositories, `verified` is always false, evidence comes first | `mcp/tests/server.test.js`, `mcp/tests/fuzz.mjs` |
| Medium | extension | A model's "score" could carry CSS into a `style`: cover the page, or load a picture that shows your address | Only numbers reach a `style`, and the content policy blocks outside pictures | `extension/tests/parity/hostile-scenes.mjs` |
| Low | CLI | A description could move the cursor and overwrite the verdict | Control characters are dropped | `cli/ai_tests.blood` |
| Low | MCP | Other users of the computer could read reports | Files `0600`, folder `0700` | `mcp/tests/server.test.js` |
| Low | MCP | A slow page could hold a request through every redirect | 20 seconds in total | `mcp/tests/server.test.js` |
| Low | extension | Any `localhost/auth/callback` address closed its tab or cancelled a sign-in | Only a reply with the right state counts | `extension/tests/openai-signin.test.js` |
| Low | extension | The `CLAUDE.md` scaffold could carry a project's text as instructions | A note on top, and one line per piece of text | `extension/tests/exporter.test.js` |
| Low | extension | A forged backup reached the same `style` attributes | Same fix; imports are trimmed too | `extension/tests/cache-backup.test.js` |
| Info | extension | The Gemini key was part of the address | It travels in a header | `extension/tests/parity/replay.mjs` |

RepoLens 3.3.0 has most of the extension findings and the MCP prompt and model findings too.

## What holds the boundaries

- **The core can't reach anything.** `core/` asks for no network, disk, keys or clock, and `./dev.sh check` fails if it
  ever does. The compiler alone doesn't enforce that yet: [blood-issues.md](blood-issues.md).
- **Keys for the app's AI** are kept in the Mac's Keychain, never in a file, and handed over through a pipe, never on a
  command line. ChatGPT and Gemini run through their own programs with only ReapoLens's own tools:
  they can't run commands, change files, search the web, start helpers or reach other tool servers. Stray keys in the surroundings aren't passed on to them.
- **Keys** go only to their own service. In the CLI and MCP server, requests to an AI service don't follow redirects,
  and GitHub's token is dropped when a redirect leaves GitHub. Exports leave keys out.
- **Addresses.** `analyze_product` and custom endpoints refuse private and local addresses. The MCP server checks the
  address it really connects to, after each redirect.
- **Pages.** Every text is escaped; the hostile-text scenes put attacks into every saved field and open every tab.
- **Sign-ins.** The two that present RepoLens as another company's app were left out:
  [FULL-PARITY.md](FULL-PARITY.md).

## What remains

- A model can still be talked into a wrong summary. Fences make that harder, not impossible. The evidence verdict uses
  no model.
- The number in the markers is made from the text, because the core has no source of randomness. An attacker can compute
  it, but can't use it: the marker's name is broken up wherever it appears in the text.
- A repository's README counts as proof that it publishes a package. Someone who controls a repository with a good
  record can vouch for a bad package.
- Risk scores are rules of thumb, not measured probabilities.
- Keys are stored in Chrome's extension storage, unencrypted, like upstream's.
- `npm audit` lists three moderate findings, all in the test runner `vitest`. Nothing that ships uses npm packages.
