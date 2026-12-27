# Technical Design: Evidence and Spec Integrity Gate

Layer: **HOW** (Architecture, design decisions, and rejected alternatives)

## Context

- PROB-1: AI-authored reports and specifications silently alter numbers or polarity in quotations, pass nonexistent requirement IDs like US-999, treat skipped traceability checks as PASS, and accept vague English acceptance criteria.

## Non-Goals

- Automated LLM rewriting of rejected specifications
- Cloud document hosting

## Design Decisions

### DEC-1: Deterministic zero-token pre-commit gate with native ReapoLens cross-check

- **Approach**: Combine exact canonical token/number/polarity comparison, registry-backed Markdown traceability table parsing, bilingual vocabulary checks, and optional native ./repolen spec cross-validation.
- **Rationale**: Eliminates LLM token cost for deterministic integrity checks and closes all 6 verified weaknesses in imozuru-x and seihon.
- **Rejected Alternatives**: SequenceMatcher >= 0.85 fuzzy matching; LLM-only document review
- **Traces to**: REQ-1, REQ-2, REQ-3

## Traceability

| Decision ID | Requirement ID |
| --- | --- |
| DEC-1 | REQ-1, REQ-2, REQ-3 |
