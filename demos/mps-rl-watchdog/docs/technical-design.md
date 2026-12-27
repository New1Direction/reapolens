# Technical Design: Apple Silicon Local RL Watchdog

Layer: **HOW** (Architecture, design decisions, and rejected alternatives)

## Context

- PROB-1: Developers training RL agents locally on 16 GB Apple Silicon hit silent MPS-to-CPU dispatch, unified memory swap cliffs, and step-time throttling while heavy profilers distort training throughput.

## Non-Goals

- Hosted SaaS experiment tracking dashboard
- Custom Metal kernel compilation

## Design Decisions

### DEC-1: Zero-server single-pass streaming trace watchdog

- **Approach**: Implement a deterministic stdlib Python CLI scanner parsing JSONL traces and raw PyTorch stderr fallback warnings in O(n) time and O(1) rolling memory.
- **Rationale**: Avoids the 15-40% training overhead of full PyTorch profiling and stays well under 32 MB RSS on 16 GB Apple Silicon.
- **Rejected Alternatives**: Full torch.profiler trace capture on every step; Cloud SaaS telemetry agent
- **Traces to**: REQ-1, REQ-2, REQ-3

## Traceability

| Decision ID | Requirement ID |
| --- | --- |
| DEC-1 | REQ-1, REQ-2, REQ-3 |
