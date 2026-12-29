# ReapoLens MCP server

Lets a coding agent check a dependency before it installs or recommends it. It runs on your computer, talks
over standard input and output, and is part of the `repolen` command:

    repolen mcp

It is made for the agent's situation: the agent does the thinking, so it gets evidence and not a second opinion. It pays for
every word it reads, so an answer holds what the next step needs. It forgets, so the work is written down. And every answer,
also a failure, names the call that comes next.

## Tools

In the order an agent needs them. None of these needs an AI key.

| Tool | What it answers |
| --- | --- |
| `check_dependency` | Should I depend on this? Use, caution, avoid or unknown, with the evidence, the risk behind each of five hazards and what to check first. |
| `find_parts` | Is there working code on the shelf for these pieces? Up to twelve in one call, each with what does it, or with what comes nearest, for the agent to judge. With `examples` it runs the shelf's parts and gives back those that did exactly that. With `further` it looks on GitHub for what the shelf doesn't have. |
| `read_part` | What's the code? Exactly what `copy_parts` would write, main file first, with its import line, packages and license. |
| `copy_parts` | Puts parts into the project you're working on, with everything they need and their licenses. |
| `take_apart` | What's in this project? Puts its parts on your shelf. With `want` you only get the ones for that. |
| `open_up` | What's all of it made of? Its features, the pieces of one, and their steps down to the code. With `take` any piece becomes a part, also one the author didn't export. |
| `make_plugin` | Turns parts into a tool of the agent's own, there at once. Also changes one, goes back a version, or takes it away. |
| `change_app` | Changes the ReapoLens app while it's open: its colors, the widgets on its board, buttons and words on the first page, and which pages it shows. |
| `ask_repos` | Asks up to twelve yes-or-no questions about hundreds of GitHub projects at once, and what people ask them for. Needs a TypeSafe key. |
| `pick_up` | Where did the work in this project stop? With `note` it leaves word for whoever goes on. |
| `scan_repo` | What is this, how risky is it, and how does its README begin? |
| `compare_repos` | The same facts and verdict for two to five projects, side by side. |
| `deep_dive` | How does it work inside, worked out from its code? |
| `fit_parts` | How do these parts plug together, and where is a piece missing? |
| `build_project` | Starts a new project from parts, in a new or empty folder, with a first draft. |
| `spark_ideas`, `challenge_assumptions`, `research_problem`, `consult_memory`, `check_spec`, `verify_quote` | The [workshop](../docs/WORKSHOP.md): finding a problem worth solving, and checking what's claimed about it. |

**With an AI key** `scan_repo`, `compare_repos` and `deep_dive` ask that AI and answer the way the RepoLens MCP server did, and
three more are offered: `evaluate_for_goal` (adopt, trial, hold or reject, with a trial plan), `blueprint_scene` (a map of the
parts) and `analyze_product` (what a public web page claims, and what would prove it). `scan_repo`, `compare_repos` and
`evaluate_for_goal` then also carry the evidence verdict, as `evidence_verdict`. It comes from the same engine as `repolen` on
the command line. The model never writes it: a reply that contains that field has it replaced.

### Jev, the judge

Words can't tell a part that does something from one that only talks about it. With a [TypeSafe](https://console.typesafe.ai/keys)
key, `find_parts`, `take_apart` and `open_up` ask [Jev](https://docs.typesafe.ai), a small model that doesn't write but says how likely "yes"
is. Each part then has a `fit`, in percent, and the best ones come first. Set `TYPESAFE_API_KEY`, or give the key to ReapoLens once,
in the app's Settings or with `pbpaste | repolen jev key`. `repolen jev` says whether it's on. `REPOLEN_NO_JEV=1` keeps it off.

- **How good is it?** On 120 questions in four wordings the right part came first 91 times instead of 34, and was among the first
  five 97 times instead of 56 (2026-12-28, a shelf of 15 projects). It sees at most 50 parts per wish, and the right one was among
  those 98 times. Of 22 things agents really asked for, on a shelf of 191 projects, it put the right part first 21 times.
- **`further: true`** looks on GitHub when nothing on the shelf is likely: Jev picks up to six projects out of those that GitHub finds,
  ReapoLens takes them apart, and Jev judges their parts. Only a project that has a likely part goes on the shelf. Of twelve things
  the shelf didn't have, it found something for eight, in 4 to 36 seconds each, and said for the other four that nothing looked
  likely. Say the `language`, too, or you may get a part you can't use.
- **What `fit` doesn't say:** anything about the code itself, which Jev never sees, or about risk. A low `fit` isn't proof that the
  shelf has nothing. A stranger's description can make a part look better than it is, so read a part before you use it.
- **What goes out:** the wish and its other wordings, and for each part its name, project, language, description and up to four
  signatures. Only for projects that GitHub says are public. Parts from folders on your Mac and private repos are shown without a
  `fit`. A wish with a private project's name, a key or a path of your Mac in it isn't sent, and then only words are compared.
- When Jev is down, slow or out of credit, `find_parts` answers by words and says so.

### Asking hundreds of projects at once

`ask_repos` is for what a search can't tell: what exists already, which of 200 tools does all you need, and what people beg for.
The agent writes the GitHub searches and the questions, Jev answers them for every README, and the agent gets the counts and the best twelve:

```json
{ "name": "dictation_apps", "about": "voice dictation apps", "is": "Is this a program that types what a person says? Not a library or a list.",
  "searches": ["voice dictation", "speech to text app"], "questions": [{ "name": "offline", "ask": "Does it work without the internet?" }],
  "wishes": [{ "name": "models", "ask": "choosing speech models" }] }
```

- **`wishes`** sorts the open issues of the 16 biggest projects by what they ask for, at most the 100 most discussed ones of each.
- **It's kept** under its name. `must: ["offline"]` narrows it down for nothing, `repos` adds projects (your own, too, if it's public), and
  `again` asks everything once more. In the Mac app it's a table on the **Board**.
- **What it costs:** two real ones, with 280 projects, 11 and 12 questions and 476 and 810 issues, took about half a minute and 5 and 7 cents (2026-12-28).
- **What a yes is worth:** the README says so; nothing was tried. A no mostly means that the README doesn't say so, and some are wrong.
  Where few say yes, the answer names those that came `closest`, so the agent can look before it calls something missing.
- **What goes out** is in [SECURITY.md](../docs/SECURITY.md): public READMEs and issues go to TypeSafe, without who wrote them.

### Plugins: tools an agent makes itself

A plugin is code from the shelf that says what it's given. `make_plugin` with a part, a function in it and an example is enough:

```json
{ "name": "smooth_stroke", "about": "Leaves out the points of a line that don't change its shape.",
  "part": "owner/repo#simplify", "use": "simplify", "example": { "points": [[0, 0], [1, 0.1], [2, 0]], "tolerance": 0.5 } }
```

- **It's a tool right away.** The server tells the agent that its list of tools has changed. Later sessions have it, too, and in the
  terminal it's `repolen plugin smooth_stroke tolerance=1 points="[[0,0],[1,1]]"`.
- **It fits into others.** With `bricks` several run from top to bottom: parts, a few lines of the agent's own, and other plugins.
- **It can change at any time.** Each is a readable file in `~/.repolen/plugins`, looked up again at every call, so a change counts
  everywhere at once, also one you make by hand.
- **What works stays.** A new version first runs with its example, and so does every plugin that uses it. If one of them breaks, nothing
  is changed. `undo` goes back, up to 30 versions. A change by hand isn't checked first.
- **It's kept in.** A plugin runs in the sandbox builds use, without network, and can't write files or read yours. So it can't fetch
  a page or change a project: the agent hands it what it works on, up to 2 MB, and gets up to 60,000 characters back.

The example only shows that it runs, not that it's right: look at the answer. There can be 60 plugins, since an agent reads the whole list.
Packages from npm or PyPI are only fetched when the agent says that you agreed.

### Changing the app itself

`change_app` changes the Mac app while it's open, also when the agent runs somewhere else. "Make ReapoLens look like the deep sea" is
three colors:

```json
{ "look": { "name": "Deep sea", "back": "#071a2b", "text": "#e3f1ff", "accent": "#2fb7ff" } }
```

- **A look** is worked out from those three, or up to eight, colors. When words couldn't be read, ReapoLens moves a color until they can,
  and says so. `{ "name": "normal" }` brings back the app's own.
- **A widget** shows what a plugin gives: text, a number, a list, a table, bars, a line or an SVG picture. What the plugin takes is a
  value, a field for the user (`{ "ask": "Your text" }`), or what the app knows (`{ "app": "rising" }`: also `trending`, `kept`,
  `projects` and `parts`). One that can't show anything isn't added, and neither is an empty picture. Up to 12 stand on the
  app's **Board** page.
- **A picture** can have shapes, words and straight gradients. `currentColor` is the app's own text color, so it fits every look. Filters,
  masks, clips, round gradients, images and animation aren't drawn, and the agent is told when its picture has any.
- **`buttons`, `greeting` and `hide`** change the first page and put pages away. Chat, Shelf and Settings always stay.
- **`undo`** takes back the last change, up to 40 times.

It's all in one readable file, `~/.repolen/app.json`. Nothing in it is code: widgets are worked out by plugins, in the sandbox.

### Going on

What an agent found, copied, checked and took apart is kept for each project in `~/.repolen/work`, one line for each step. The
next session is told that there is something, and `pick_up` says where things stand: what was copied and whether it was changed
since, what was found but not used, what the shelf had no clear answer to, and the notes. Only you can read these files, they never
leave your computer, and deleting one forgets it. `REPOLEN_NO_NOTES=1` keeps ReapoLens from writing any.

`copy_parts` keeps a `parts.json` next to what it copied: which part from which commit, under which license, and how each file
looked. With it more parts can go into the same folder later. A file you changed stays the way you made it. If a file is in the
way that ReapoLens didn't write, nothing is written at all.

Risk scores are a ranking aid built from hand-set weights. They are not measured probabilities.

### Inputs

    { "repo": "honojs/hono" }

`repo` takes `owner/name`, `github:owner/name`, `gitlab:group/name`, `npm:package`, `pypi:package`, or the
address of one of those pages. `check_dependency` also takes `profile`, `production` (the default) or
`prototype`. It reads GitHub, npm and PyPI; for GitLab it says it can't tell.

An argument that doesn't exist is refused, with the names that do. What an agent plainly meant is put right: one text where a
list belongs, or a list written down as text.

With an AI key, the tools that use it write an HTML report and open it. `"openReport": false` only writes it,
`"report": false` skips it.

## Setup

Build the command once with `./dev.sh build`, then point your agent at it. For Claude Desktop, in
`claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "repolens": {
      "command": "/absolute/path/to/repolen",
      "args": ["mcp"],
      "env": { "ANTHROPIC_API_KEY": "sk-ant-...", "GITHUB_TOKEN": "ghp_..." }
    }
  }
}
```

| Variable | Meaning |
| --- | --- |
| `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `OPENROUTER_API_KEY`, `GOOGLE_API_KEY` | One is enough. The first one set wins, in this order. |
| `ANTHROPIC_MODEL`, `OPENAI_MODEL`, `OPENROUTER_MODEL`, `GOOGLE_MODEL` | Use another model. The defaults are `claude-sonnet-5-6`, `gpt-6-luna`, `anthropic/claude-sonnet-5.6` and `gemini-helium`. |
| `REPOLENS_MCP_PROVIDER` | Force `anthropic`, `openai`, `openrouter` or `google` |
| `REPOLENS_MCP_TIMEOUT_MS` | How long to wait for the model (default: 180000, 3 minutes) |
| `GITHUB_TOKEN` | Lifts GitHub's limit from 60 to 5,000 requests an hour. One check makes several. Without it, the login of GitHub's `gh` command is used if there is one. |
| `REPOLENS_MCP_REPORT_DIR` | Where reports go |
| `REPOLENS_MCP_OPEN_REPORT=0` | Never open reports |
| `TYPESAFE_API_KEY` | Has Jev judge which parts fit |
| `REPOLEN_NO_JEV=1` | Never ask Jev, even when there's a key |
| `REPOLEN_NO_NOTES=1` | Don't write down what was done for a project |

## Safety

- Everything fetched is untrusted. Whatever a project wrote (README, description, file names, license, page text)
  reaches a model between two markers the text can't contain, with a note that it is data. Everything is escaped
  in reports. A model can still be misled, which is one reason the evidence verdict doesn't use one.
- When the evidence says anything but "use", the answer opens with that, before the model's words. A model can't
  name a winner you didn't ask about, and nothing it claims is passed on as verified.
- Reports can only be read by you: files are `0600`, and the default folder is `0700`.
- It installs nothing, and it runs a part only for `find_parts` with `examples`, in a sandbox without network. `take_apart`
  unpacks a project in memory only. Two tools write code from a project to disk: `build_project` into a new or empty folder, and
  `copy_parts` into a folder in your project, where it never writes over a file it didn't write, or through a link to somewhere
  else. Running that code is up to you, and `repolen build --prove` does it in a sandbox.
- Each key goes only to its own service. Requests that carry an AI key or the TypeSafe key don't follow redirects.
- `analyze_product` refuses private and local addresses, also after a redirect or a name lookup.
- Blood is pre-alpha and its TLS code has had no security audit. Don't rely on this where a forged reply from
  GitHub or a leaked key would do real harm.

## Tests

    ./dev.sh mcp                    # the original's own tests, plus protocol, evidence and safety tests
    node mcp/tests/fuzz.mjs         # random input to each function, compared with the original
    MCP_ORACLE=<dir> node mcp/tests/wire.mjs

The last one runs the original server and this one side by side on the same made-up internet and compares every
answer, model prompt and report. `<dir>` is a copy of the original's `mcp/` folder after `npm install`;
only its packages are used.
