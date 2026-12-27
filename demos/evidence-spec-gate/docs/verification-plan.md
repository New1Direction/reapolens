# Verification Plan: Evidence and Spec Integrity Gate

Layer: **PROOF** (Independent tests, measurements, and observed results)

## Scope

Verify all requirements independently from specifications and evidence prior to relying on implementation.

## Exit Criteria

- 100% of acceptance criteria covered by independent tests with observable assertions.
- Zero stale verification results.
- Document compliance reported separately from demonstrated runtime correctness.

## Test Specifications

- **TEST-1** (Independent citation tamper, US-999, skipped-check, bilingual AC, and baseline differential suite):
  - Covers: AC-1, AC-2, AC-3 | Requirements: REQ-1, REQ-2, REQ-3
  - Input: 12 black-box tests including 10 vs 10,000 agents, $100 vs $100,000, polarity flips, US-999, skipped traceability, and native ./repolen cross-check
  - Expected Observable: All 12 tests pass with exit code 0, rejecting 4/4 poisoned inputs that baseline SequenceMatcher/non-empty-cell checks falsely pass

## Observed Results

| Result ID | Test ID | Passed | Latency (ms) | Peak RSS (KB) | Hardware | Output |
| --- | --- | --- | --- | --- | --- | --- |
| RES-1 | TEST-1 | yes | 31 | 20416 | Apple M4 (Mac16,10), 16 GB unified memory | 12/12 independent acceptance tests passed; rejected 4/4 poisoned inputs falsely… |

## Traceability

| Evidence | Problem | Requirement | Acceptance | Decision | Implementation | Test | Result |
| --- | --- | --- | --- | --- | --- | --- | --- |
| EV-001 | PROB-1 | REQ-1 | AC-1 | DEC-1 | IMPL-1 | TEST-1 | RES-1:pass |
| EV-002 | PROB-1 | REQ-2 | AC-2 | DEC-1 | IMPL-1 | TEST-1 | RES-1:pass |
| EV-002 | PROB-1 | REQ-3 | AC-3 | DEC-1 | IMPL-1 | TEST-1 | RES-1:pass |

