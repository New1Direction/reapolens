# Acceptance Criteria: Evidence and Spec Integrity Gate

Layer: **WHAT / PROOF** (Observable, measurable criteria only)

## Acceptance Scenarios

### AC-1

- **Requirement ID**: REQ-1
- **Given**: A Markdown report quoting '10,000 agents' against a source text stating '10 agents'
- **When**: spec_gate.py audits the report and source bundle
- **Then**: Audit exits with code 2 reporting status='numeric-mismatch' on the altered quote
- **Measurable Metric**: 0 accepted altered numeric or polarity quotes across all test fixtures

### AC-2

- **Requirement ID**: REQ-2
- **Given**: A Markdown spec table referencing US-999 or a prose-only skipped Traceability section
- **When**: spec_gate.py validates the spec against known IDs ['US-1', 'REQ-1']
- **Then**: Audit rejects US-999 with FAIL and never reports PASS when required traceability is SKIPPED
- **Measurable Metric**: 0 accepted nonexistent IDs and 0 PASS verdicts on skipped required checks

### AC-3

- **Requirement ID**: REQ-3
- **Given**: An acceptance document containing 'displays properly' or '適切に表示されるなど'
- **When**: spec_gate.py runs bilingual vocabulary checks
- **Then**: Audit reports FAIL with exact matched vague terms while leaving verbatim quoted text untouched
- **Measurable Metric**: 100% detection on English and Japanese vague AC fixtures in <=50 ms

## Traceability

| Acceptance ID | Requirement ID |
| --- | --- |
| AC-1 | REQ-1 |
| AC-2 | REQ-2 |
| AC-3 | REQ-3 |
