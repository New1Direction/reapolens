# Technical Design: Zero-Server Benchmark Drift and Flakiness Guard

Layer: **HOW** (Architecture, design decisions, and rejected alternatives)

## Context

- PROB-1: Single-commit delta thresholds miss slow 5-8% per-commit latency and peak-RSS regressions, while retry-to-pass masks flaky tests as green without an offline zero-server guard.

## Non-Goals

- Hosted cloud APM telemetry service
- Automated git bisect runner

## Design Decisions

### DEC-1: Cross-domain transfer from industrial SPC (Page's one-sided CUSUM)

- **Approach**: Use a zero-server stdlib Python CLI combining deterministic rerun-flake detection with upper one-sided CUSUM (k=0.5 sigma, h=4.0 sigma, winsorized isolated spike guard).
- **Rationale**: Catches small cumulative leaks that step-to-step thresholds miss while running entirely offline on local Mac CI with <20 MB RSS.
- **Rejected Alternatives**: Naive >20% commit-over-commit delta; Cloud APM SaaS ingestion
- **Traces to**: REQ-1, REQ-2, REQ-3

## Traceability

| Decision ID | Requirement ID |
| --- | --- |
| DEC-1 | REQ-1, REQ-2, REQ-3 |
