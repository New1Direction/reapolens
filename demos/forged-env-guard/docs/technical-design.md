# Technical Design: Offline Env Secret and Placeholder Leak Guard

Layer: **HOW** (Architecture, design decisions, and rejected alternatives)

## Context

- PROB-1: Developers disable local secret scanners because naive keyword regexes flag obvious placeholder tokens while missing real high-entropy live secrets inside JSON and env files.

## Non-Goals

- Hosted cloud secret vault service
- Automatic git history rewriting

## Design Decisions

### DEC-1: Single-pass prefix + Shannon entropy + placeholder allowlist CLI

- **Approach**: Parse KEY=VALUE lines and JSON key/value trees, exempting normalized placeholder tokens while flagging provider prefixes (sk-, ghp_, AKIA, xoxb-) and high Shannon entropy (>=3.6 bits/char, len>=20) on sensitive key names, redacting all reported values to first 4 chars + '***'.
- **Rationale**: Zero dependencies, deterministic <30 ms runtime, never echoes leaked secrets back into CI logs.
- **Rejected Alternatives**: Naive grep for API_KEY/SECRET; Cloud scanning API
- **Traces to**: REQ-1, REQ-2, REQ-3

## Traceability

| Decision ID | Requirement ID |
| --- | --- |
| DEC-1 | REQ-1, REQ-2, REQ-3 |
