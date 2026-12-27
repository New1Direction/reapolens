# Problem and Evidence Brief: Zero-Server Benchmark Drift and Flakiness Guard

Layer: **WHY** (Problem, verified evidence, and intended outcome)

## Problem

### PROB-1: Hidden rerun-to-pass flakes and gradual memory/latency creep in local CI

- **Statement**: Single-commit delta thresholds miss slow 5-8% per-commit latency and peak-RSS regressions, while retry-to-pass masks flaky tests as green without an offline zero-server guard.
- **Intended Outcome**: Flag every rerun flake as a failure and detect gradual multi-commit latency or RSS drift via one-sided CUSUM offline in <=50 ms.
- **Evidence IDs**: EV-001, EV-002

## Non-Goals

- Hosted cloud APM telemetry service
- Automated git bisect runner

## Supporting Evidence (Original Quotations Preserved Verbatim)

- **EV-001** (GitHub, 2026-12-06, verified; quotation establishes what was said, not underlying factual truth):
  > Tests that fail once and pass on retry mask regressions as a transient pass; hyperfine only times single runs without tracking multi-commit drift or peak RSS.
  Source: https://github.com/org/ci/issues/88
- **EV-002** (Hacker News, 2026-12-10, verified; quotation establishes what was said, not underlying factual truth):
  > Cloud APM requires sending internal logs off-device; we need a zero-server local drift and flakiness detector on Apple Silicon.
  Source: https://news.ycombinator.com/item?id=9512
