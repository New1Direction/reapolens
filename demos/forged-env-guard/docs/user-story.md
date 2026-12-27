# User Stories & Requirements: Offline Env Secret and Placeholder Leak Guard

Layer: **WHY / WHAT** (Observable behavior only; no implementation details)

## User Stories

- **REQ-1** (US-1): Identify known provider key prefixes (such as sk-, ghp_, AKIA) and high-entropy secret assignments in both KEY=VALUE env lines and JSON key/value payloads, reporting line/key and redacted prefix without printing full secret values.
  - Traces to: PROB-1 | Evidence: EV-001, EV-002
- **REQ-2** (US-2): Produce zero findings for explicit placeholder tokens (YOUR_API_KEY, REPLACE_ME, example_token, changeme, dummy, xxx) so template .env.example files exit 0.
  - Traces to: PROB-1 | Evidence: EV-001
- **REQ-3** (US-3): Emit valid sorted JSON to stdout with exit code 0 when clean and exit code 2 when any live secret is detected, surviving empty or malformed lines without crashing.
  - Traces to: PROB-1 | Evidence: EV-002

## Acceptance Criteria Summary

- **AC-1** (for REQ-1): Output reports findings_count>=1 with key name, redacted value (never full secret), and exits with code 2 — Metric: 100% recall on injected live-shaped secrets with 0 unredacted secrets in output in <=50 ms
- **AC-2** (for REQ-2): Output reports findings_count=0 and exits with code 0 — Metric: 0 false positives on documented placeholder tokens
- **AC-3** (for REQ-3): Both runs exit 0 with byte-identical valid JSON output and zero unhandled tracebacks — Metric: 100% byte-identical repeatability and 0 crashes on malformed inputs
