# User Stories & Requirements: Zero-Server Benchmark Drift and Flakiness Guard

Layer: **WHY / WHAT** (Observable behavior only; no implementation details)

## User Stories

- **REQ-1** (US-1): Identify any test that fails and then passes on rerun for the same commit and exit nonzero naming the flaky test and commit.
  - Traces to: PROB-1 | Evidence: EV-001
- **REQ-2** (US-2): Apply industrial SPC upper one-sided CUSUM over a rolling baseline window to detect sustained +5% to +10% per-commit drift in latency_ms or peak_rss_kb.
  - Traces to: PROB-1 | Evidence: EV-001, EV-002
- **REQ-3** (US-3): Produce zero false drift alerts on stationary noisy series or isolated single-commit spikes while safely skipping malformed JSONL records.
  - Traces to: PROB-1 | Evidence: EV-002

## Acceptance Criteria Summary

- **AC-1** (for REQ-1): Output reports flaky_count=1 naming test_sync at commit c42 and exits with code 2 — Metric: 100% detection of rerun flakes; 0 rerun flakes reported green
- **AC-2** (for REQ-2): Output flags sustained drift on peak_rss_kb with onset commit <=15 and exits with code 2 — Metric: 100% detection of gradual >=6%/commit drift; naive >20% delta detector catches 0%
- **AC-3** (for REQ-3): Output reports drift_alerts=0 and exits with code 0 — Metric: 0 false positives on stationary noise and isolated single-point spikes in <=50 ms
