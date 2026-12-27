# Problem and Evidence Brief: macOS seatbelt sandbox config silently ignored validator

Layer: **WHY** (Problem, verified evidence, and intended outcome)

## Problem

### PROB-1: macOS seatbelt sandbox config silently ignored validator

- **Statement**: Developers reporting recurring friction (11 independent authors): macOS seatbelt sandbox config silently ignored validator
- **Intended Outcome**: Target on 30 seeded denial scenarios (10 broken promises, 10 undeclared needs, 10 expected denials): at least 27/30 classified correctly, at least 9/10 broken promises mapped to th
- **Evidence IDs**: EV-001, EV-002, EV-004, EV-005, EV-006, EV-008, EV-009, EV-003

## Non-Goals

- Hosted cloud backend or user accounts

## Supporting Evidence (Original Quotations Preserved Verbatim)

- **EV-001** (comment, 2026-02-02, verified; quotation establishes what was said, not underlying factual truth):
  > macOS: network_access = true in config.toml silently ignored by seatbelt sandbox — workaround included
  Source: https://github.com/openai/codex/issues/10390
- **EV-002** (comment, 2026-05-31, verified; quotation establishes what was said, not underlying factual truth):
  > permissions.<id>.network.unix_sockets config not propagated to macOS Seatbelt policy
  Source: https://github.com/openai/codex/issues/25416
- **EV-004** (GitHub, 2026-12-23, verified; quotation establishes what was said, not underlying factual truth):
  > macOS security boundary: decouple task workspace from Linux sandboxes and add a Seatbelt write-confinement backend ## Summary  On macOS (and other non-Linux hosts), Peregrine currently has no enforced workspace-level write boundary:  - `--task-workspace` cann…
  Source: https://github.com/somgcc/peregrine-agent/issues/2
- **EV-005** (GitHub, 2026-12-10, verified; quotation establishes what was said, not underlying factual truth):
  > codex app-server cannot load configuration under macOS sandboxed hosts (CFPreferencesAppSynchronize fails under deny-default Seatbelt) `codex app-server` (and `codex exec`) cannot complete a configuration load on macOS when the process runs under a Seatbelt (…
  Source: https://github.com/openai/codex/issues/66961
- **EV-006** (GitHub, 2026-12-11, verified; quotation establishes what was said, not underlying factual truth):
  > [Bug][macOS] Hermes ACP session/new fails under enforced Seatbelt isolation — Gateway Unix socket denied ### What happened  ### Description  Hermes Agent fails to establish an ACP session when launched by Timon on macOS with mandatory Seatbelt mission isolati…
  Source: https://github.com/ai-timon/timon/issues/443
- **EV-008** (GitHub, 2026-12-06, verified; quotation establishes what was said, not underlying factual truth):
  > Add opt-in OS-native command sandbox (bwrap/Landlock on Linux, Seatbelt on macOS) with host egress proxy and MCP bridge ### The problem  Freehand deliberately omits per-command approval prompts so the model can work autonomously without interruption. While ru…
  Source: https://github.com/microsoft/FreeHand/issues/230
- **EV-009** (GitHub, 2026-12-19, verified; quotation establishes what was said, not underlying factual truth):
  > Outbound network allowlist for agent shell commands ## What  Agent shell commands can reach any host on the network. There is no way to say "this project's commands may only talk to crates.io and github.com". Approval prompts for network tools cover Crumb's o…
  Source: https://github.com/elixpo/crumb.elixpo/issues/489
- **EV-003** (comment, 2026-05-31, verified; quotation establishes what was said, not underlying factual truth):
  > The only working config-side switch I found is the legacy, pre-profile path
  Source: https://github.com/openai/codex/issues/25416
- **EV-007** (source, 2026-12-27, verified):
  > * (`vitest.smoke.config.ts`) for exactly that reason; changing the pattern * here means changing the `include` there too, or the suite silently stops
  Source: https://github.com/bahadirarda/namzu/blob/desktop-v0.8.110/packages/sandbox/vitest.config.ts
- **EV-010** (release, 2026-12-25, verified):
  > Direct Landlock and Seatbelt ignore the rule.
  Source: https://github.com/cortexkit/commons/blob/HEAD/crates/cortexkit-sandbox/CHANGELOG.md
- **EV-011** (source, 2026-12-25, verified):
  > /// Validate and render v2 Seatbelt policy without installing it. Executable /// and interpreter read grants, if needed, are supplied by the caller.
  Source: https://github.com/cortexkit/commons/blob/HEAD/crates/cortexkit-sandbox/src/launch/seatbelt.rs
- **EV-012** (listing, 2023-10-02, verified):
  > An easy-to-use library for emulating memory dumps. Useful for malware analysis (config extraction, unpacking) and dynamic analysis in general (sandboxing).
  Source: https://github.com/mrexodia/dumpulator
