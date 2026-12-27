# Implementation Plan: Apple Silicon Local RL Watchdog

Layer: **HOW** (Build ordering and component map)

## Components

1. **IMPL-1** (`demos/mps-rl-watchdog/mps_watchdog.py`): Streaming offline CLI watchdog detecting fallback events, unified memory ceiling pressure, and sustained step-time throttling.
   - Decisions: DEC-1 | Requirements: REQ-1, REQ-2, REQ-3

## Traceability

| Implementation ID | Decision ID | Requirement ID |
| --- | --- | --- |
| IMPL-1 | DEC-1 | REQ-1, REQ-2, REQ-3 |
