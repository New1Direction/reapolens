# User Stories & Requirements: macOS seatbelt sandbox config silently ignored validator

Layer: **WHY / WHAT** (Observable behavior only; no implementation details)

## User Stories

- **REQ-1** (US-1): macOS seatbelt sandbox config silently ignored validator
  - Traces to: PROB-1 | Evidence: EV-001, EV-002, EV-004, EV-005, EV-006, EV-008, EV-009

## Acceptance Criteria Summary

- **AC-1** (for REQ-1): Output satisfies "macOS seatbelt sandbox config silently ignored validator" with deterministic verifiable values — Metric: On a Codex version that has both reported bugs, it flags 2 of 2 ignored settings (network_access and permissions.<id>.network.unix_sockets), and gives 0 false warnings on a config whose settings all take effect.
