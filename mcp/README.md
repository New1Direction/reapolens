# ReapoLens MCP server

Lets a coding agent check a dependency before it installs or recommends it. It runs on your computer, talks
over standard input and output, and is part of the `repolen` command:

    repolen mcp

It is a Blood port of the RepoLens MCP server: same six tools, same inputs and answers, same HTML reports, no
Node and no npm packages. It adds a verdict based on evidence instead of a model's opinion, and five tools for the
[workshop](../docs/WORKSHOP.md), which let an agent take projects apart and build new ones from the parts.

## Tools

| Tool | What it answers | AI key |
| --- | --- | --- |
| `check_dependency` | Should I depend on this? Use, caution, avoid or unknown, with the evidence, the risk behind each of five hazards and what to check first. | no |
| `scan_repo` | What is this, how healthy is it, what are the pros, cons and red flags? | yes |
| `compare_repos` | Which of these two to five fits my use case? | yes |
| `evaluate_for_goal` | Does it fit this goal and these constraints? Adopt, trial, hold or reject, with a trial plan. | yes |
| `deep_dive` | How does it work inside, and what is weak? | yes |
| `blueprint_scene` | A map of its parts and how they connect. | yes |
| `analyze_product` | What does this public web page claim, and what would prove it? | yes |

| `take_apart` | What parts is this project made of, and what goes in and out of each? Puts them on your shelf. | no |
| `find_parts` | Which parts on my shelf do this? | no |
| `fit_parts` | How do these parts plug together, and where is a piece missing? | no |
| `spark_ideas` | What could I build from my shelf? Nine thinking strategies, with rules for working an idea out. | no |
| `build_project` | Copies parts and what they need into a new or empty folder, with their licenses and a first draft. | no |

`scan_repo`, `compare_repos` and `evaluate_for_goal` also carry the evidence verdict, as `evidence_verdict`. It
comes from the same engine as `repolen` on the command line. The model never writes it: a reply that contains
that field has it replaced.

Risk scores are a ranking aid built from hand-set weights. They are not measured probabilities.

### Inputs

    { "repo": "honojs/hono" }

`repo` takes `owner/name`, `github:owner/name`, `gitlab:group/name`, `npm:package`, `pypi:package`, or the
address of one of those pages. `check_dependency` also takes `profile`, `production` (the default) or
`prototype`. It reads GitHub, npm and PyPI; for GitLab it says it can't tell.

`compare_repos` takes `repos` and `useCase`, `evaluate_for_goal` takes `repo`, `goal` and `constraints`, and
`analyze_product` takes `url` and `goal`.

Every tool but `check_dependency` writes an HTML report and opens it. `"openReport": false` only writes it,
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
| `GITHUB_TOKEN` | Lifts GitHub's limit from 60 to 5,000 requests an hour. One check makes several. |
| `REPOLENS_MCP_REPORT_DIR` | Where reports go |
| `REPOLENS_MCP_OPEN_REPORT=0` | Never open reports |

## Safety

- Everything fetched is untrusted. Whatever a project wrote (README, description, file names, license, page text)
  reaches a model between two markers the text can't contain, with a note that it is data. Everything is escaped
  in reports. A model can still be misled, which is one reason the evidence verdict doesn't use one.
- When the evidence says anything but "use", the answer opens with that, before the model's words. A model can't
  name a winner you didn't ask about, and nothing it claims is passed on as verified.
- Reports can only be read by you: files are `0600`, and the default folder is `0700`.
- It never runs or installs the code it looks at. `take_apart` unpacks a project in memory only. `build_project` is
  the one tool that writes code from a project to disk: into a folder you name, which has to be new or empty.
  Running it is up to you, and `repolen build --prove` does it in a sandbox.
- Each key goes only to its own service. Requests that carry an AI key don't follow redirects.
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
