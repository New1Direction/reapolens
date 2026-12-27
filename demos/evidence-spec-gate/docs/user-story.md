# User Stories & Requirements: Evidence and Spec Integrity Gate

Layer: **WHY / WHAT** (Observable behavior only; no implementation details)

## User Stories

- **REQ-1** (US-1): Verify every English and Japanese direct quotation against its source text and fail whenever any number, unit, currency, or polarity qualifier differs.
  - Traces to: PROB-1 | Evidence: EV-001
- **REQ-2** (US-2): Validate every ID in a traceability matrix against the known registry so nonexistent IDs like US-999 fail, and return UNKNOWN or FAIL whenever a required traceability check is skipped.
  - Traces to: PROB-1 | Evidence: EV-002
- **REQ-3** (US-3): Flag unmeasurable English and Japanese acceptance phrases outside code blocks and direct quotations.
  - Traces to: PROB-1 | Evidence: EV-002

## Acceptance Criteria Summary

- **AC-1** (for REQ-1): Audit exits with code 2 reporting status='numeric-mismatch' on the altered quote — Metric: 0 accepted altered numeric or polarity quotes across all test fixtures
- **AC-2** (for REQ-2): Audit rejects US-999 with FAIL and never reports PASS when required traceability is SKIPPED — Metric: 0 accepted nonexistent IDs and 0 PASS verdicts on skipped required checks
- **AC-3** (for REQ-3): Audit reports FAIL with exact matched vague terms while leaving verbatim quoted text untouched — Metric: 100% detection on English and Japanese vague AC fixtures in <=50 ms
