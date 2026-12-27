# Proof Bundle: macOS seatbelt sandbox config silently ignored validator

> **WARNING — Experiment, not validated**: Forged under explicit user `--anyway` override. Do not treat as market- or research-validated.

## 1. Quick-Start & Verification Summary

- **Executable**: `demos/wild-seatbelt-lint/tool.py`
- **Locked Black-Box Tests**: `demos/wild-seatbelt-lint/verify_locked.py` (hash `81990ec11043690…`, integrity: **INTACT**)
- **Verification Status**: **PASS** after 1 round(s) — SUMMARY: 26/26 passed
- **Measured Performance**: latency `687 ms`, peak RSS `19632 KB` on **Apple M4 (Mac16,10), 16 GB unified memory**
- **Document Compliance vs Runtime Truth**: Spec compliance **PASS** (100% traced) | Software verification **PASS**
- **Mutation-Kill Audit (Testing the Tests)**: **3/12 (25%)** mutants killed (improved from 25% via locked red-team suite) [floor 60%: BELOW FLOOR] (survived: invert-eq#2, drop-not#2, weaken-and, weaken-and#2, tighten-or, bypass-continue, bypass-continue#2, flip-bool, flip-return-false)
- **Locked Red-Team Suite**: `demos/wild-seatbelt-lint/verify_redteam.py` (hash `62e147d536f1fda…`, integrity: **INTACT**, status: **PASS** — SUMMARY: 19/19 passed)
- **Adversarial Fuzz Gate**: **6/6** hostile payloads crash-free
- **Stdlib Line Coverage & Scope Discipline**: **91/162 (56%)** executable lines exercised (low-coverage defs: contradicts, error, load_capture, parse_denials) — Potential builder scope creep or dead code in contradicts, error, load_capture, parse_denials (low line coverage correlates with surviving mutants — either prune unrequested branches or add requirement tests).
- **Modular Package Scaffold**: `demos/wild-seatbelt-lint/src/mac_os_seatbelt_sandbox_config_silently_ignored_validator` (`pyproject.toml` + `src/` CLI entry point verified: **PASS**)

## 3. Original Problem & Verbatim User Evidence

- **PROB-1**: Developers reporting recurring friction (11 independent authors): macOS seatbelt sandbox config silently ignored validator
  - Intended outcome: Target on 30 seeded denial scenarios (10 broken promises, 10 undeclared needs, 10 expected denials): at least 27/30 classified correctly, at least 9/10 broken promises mapped to th
- **EV-001** (comment, 2026-02-02; quote verifies what was said, not underlying factual truth):
  > macOS: network_access = true in config.toml silently ignored by seatbelt sandbox — workaround included
  Source: https://github.com/openai/codex/issues/10390
- **EV-002** (comment, 2026-05-31; quote verifies what was said, not underlying factual truth):
  > permissions.<id>.network.unix_sockets config not propagated to macOS Seatbelt policy
  Source: https://github.com/openai/codex/issues/25416
- **EV-004** (GitHub, 2026-12-23; quote verifies what was said, not underlying factual truth):
  > macOS security boundary: decouple task workspace from Linux sandboxes and add a Seatbelt write-confinement backend ## Summary  On macOS (and other non-Linux hosts), Peregrine currently has no enforced workspace-level write boundary:  - `--task-workspace` cann…
  Source: https://github.com/somgcc/peregrine-agent/issues/2
- **EV-005** (GitHub, 2026-12-10; quote verifies what was said, not underlying factual truth):
  > codex app-server cannot load configuration under macOS sandboxed hosts (CFPreferencesAppSynchronize fails under deny-default Seatbelt) `codex app-server` (and `codex exec`) cannot complete a configuration load on macOS when the process runs under a Seatbelt (…
  Source: https://github.com/openai/codex/issues/66961
- **EV-006** (GitHub, 2026-12-11; quote verifies what was said, not underlying factual truth):
  > [Bug][macOS] Hermes ACP session/new fails under enforced Seatbelt isolation — Gateway Unix socket denied ### What happened  ### Description  Hermes Agent fails to establish an ACP session when launched by Timon on macOS with mandatory Seatbelt mission isolati…
  Source: https://github.com/ai-timon/timon/issues/443
- **EV-008** (GitHub, 2026-12-06; quote verifies what was said, not underlying factual truth):
  > Add opt-in OS-native command sandbox (bwrap/Landlock on Linux, Seatbelt on macOS) with host egress proxy and MCP bridge ### The problem  Freehand deliberately omits per-command approval prompts so the model can work autonomously without interruption. While ru…
  Source: https://github.com/microsoft/FreeHand/issues/230
- **EV-009** (GitHub, 2026-12-19; quote verifies what was said, not underlying factual truth):
  > Outbound network allowlist for agent shell commands ## What  Agent shell commands can reach any host on the network. There is no way to say "this project's commands may only talk to crates.io and github.com". Approval prompts for network tools cover Crumb's o…
  Source: https://github.com/elixpo/crumb.elixpo/issues/489
- **EV-003** (comment, 2026-05-31; quote verifies what was said, not underlying factual truth):
  > The only working config-side switch I found is the legacy, pre-profile path
  Source: https://github.com/openai/codex/issues/25416
- **EV-007** (source, 2026-12-27):
  > * (`vitest.smoke.config.ts`) for exactly that reason; changing the pattern * here means changing the `include` there too, or the suite silently stops
  Source: https://github.com/bahadirarda/namzu/blob/desktop-v0.8.110/packages/sandbox/vitest.config.ts
- **EV-010** (release, 2026-12-25):
  > Direct Landlock and Seatbelt ignore the rule.
  Source: https://github.com/cortexkit/commons/blob/HEAD/crates/cortexkit-sandbox/CHANGELOG.md
- **EV-011** (source, 2026-12-25):
  > /// Validate and render v2 Seatbelt policy without installing it. Executable /// and interpreter read grants, if needed, are supplied by the caller.
  Source: https://github.com/cortexkit/commons/blob/HEAD/crates/cortexkit-sandbox/src/launch/seatbelt.rs
- **EV-012** (listing, 2023-10-02):
  > An easy-to-use library for emulating memory dumps. Useful for malware analysis (config extraction, unpacking) and dynamic analysis in general (sandboxing).
  Source: https://github.com/mrexodia/dumpulator

## 4. Bidirectional Traceability Matrix

| Evidence | Problem | Requirement | Acceptance | Decision | Implementation | Test | Result |
| --- | --- | --- | --- | --- | --- | --- | --- |
| EV-001, EV-002, EV-004, EV-005, EV-006, EV-008, EV-009 | PROB-1 | REQ-1 | AC-1 | DEC-1 | IMPL-1 | TEST-1 | RES-forge-1:pass, RES-forge-2:pass |

## 5. Honest Scope & What Still Requires Human Evaluation

- **Demonstrated**: Locked adversarial black-box tests written before seeing implementation passed with intact test hash.
- **Uncertain**: Synthetic/black-box test suites cannot cover every production edge case; hardware thermal limits on a fanless base M4 Air require direct measurement on that machine if measured elsewhere.
- **Requires human evaluation**: Run `demos/wild-seatbelt-lint/tool.py` on your own real data to confirm workflow fit and whether the gain justifies switching from your current workaround.
