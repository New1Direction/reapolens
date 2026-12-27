# Technical Design: macOS seatbelt sandbox config silently ignored validator

Layer: **HOW** (Architecture, design decisions, and rejected alternatives)

## Context

- PROB-1: Developers reporting recurring friction (11 independent authors): macOS seatbelt sandbox config silently ignored validator

## Non-Goals

- Hosted cloud backend or user accounts

## Design Decisions

### DEC-1: Primary local-first architecture

- **Approach**: Instead of predicting which settings to test, treat kernel denials from a real agent run as failing assertions and trace them back to configuration, much as a source map traces compiled code to source. The tool launches the user's normal command, records its process tree, and reads macOS unified-log Sandbox denial events for the run window. It normalizes eac
- **Rationale**: Target on 30 seeded denial scenarios (10 broken promises, 10 undeclared needs, 10 expected denials): at least 27/30 classified correctly, at least 9/10 broken promises mapped to the exact config key, and at least 80% of 
- **Rejected Alternatives**: Use claude-code-sandbox unmodified (verified capability gap remains); Cloud-hosted service (adds server dependency, latency, and privacy exposure)
- **Traces to**: REQ-1

## Traceability

| Decision ID | Requirement ID |
| --- | --- |
| DEC-1 | REQ-1 |
