# User Stories & Requirements: Apple Silicon Local RL Watchdog

Layer: **WHY / WHAT** (Observable behavior only; no implementation details)

## User Stories

- **REQ-1** (US-1): Identify and count every fallback event with operator name and step index from JSONL trace streams or PyTorch stderr logs.
  - Traces to: PROB-1 | Evidence: EV-001
- **REQ-2** (US-2): Compare observed RSS against the configured memory ceiling and emit a warning at >=80% and critical pre-OOM alert at >=90%.
  - Traces to: PROB-1 | Evidence: EV-002
- **REQ-3** (US-3): Compare trailing step-time median against initial baseline median and report sustained slowdown >=1.5x while ignoring single-step GC spikes.
  - Traces to: PROB-1 | Evidence: EV-001, EV-002

## Acceptance Criteria Summary

- **AC-1** (for REQ-1): Output reports fallback_count=2 listing both operator names and step indices with exit code 2 — Metric: 100% recall on injected fallback events in <=50 ms
- **AC-2** (for REQ-2): Output reports memory_status='critical' and peak_pct>=92.0 with actionable pre-OOM recommendation — Metric: 0 missed critical alerts >=90% ceiling; 0 false alerts <80% ceiling
- **AC-3** (for REQ-3): Output reports throttle_detected=true with ratio>=1.8 while single-step outliers produce throttle_detected=false — Metric: 100% detection on >=1.5x sustained slowdown; 0 false positives on isolated spikes
