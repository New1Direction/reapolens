# Verification Plan: Apple Silicon Local RL Watchdog

Layer: **PROOF** (Independent tests, measurements, and observed results)

## Scope

Verify all requirements independently from specifications and evidence prior to relying on implementation.

## Exit Criteria

- 100% of acceptance criteria covered by independent tests with observable assertions.
- Zero stale verification results.
- Document compliance reported separately from demonstrated runtime correctness.

## Test Specifications

- **TEST-1** (Independent fallback, memory ceiling, throttling, edge, failure-mode, and benchmark suite):
  - Covers: AC-1, AC-2, AC-3 | Requirements: REQ-1, REQ-2, REQ-3
  - Input: 12 black-box test scenarios (usual, edge, malformed JSONL, 50k-event stress, reproducibility, and baseline comparison)
  - Expected Observable: All 12 acceptance tests pass with exit code 0, byte-identical repeatability, and faster/higher-recall results than naive grep baseline

## Observed Results

| Result ID | Test ID | Passed | Latency (ms) | Peak RSS (KB) | Hardware | Output |
| --- | --- | --- | --- | --- | --- | --- |
| RES-1 | TEST-1 | yes | 27 | 20064 | Apple M4 (Mac16,10), 16 GB unified memory | 12/12 independent acceptance tests passed; 25,000-event stream in 56.7 ms; catc… |

## Traceability

| Evidence | Problem | Requirement | Acceptance | Decision | Implementation | Test | Result |
| --- | --- | --- | --- | --- | --- | --- | --- |
| EV-001 | PROB-1 | REQ-1 | AC-1 | DEC-1 | IMPL-1 | TEST-1 | RES-1:pass |
| EV-002 | PROB-1 | REQ-2 | AC-2 | DEC-1 | IMPL-1 | TEST-1 | RES-1:pass |
| EV-001, EV-002 | PROB-1 | REQ-3 | AC-3 | DEC-1 | IMPL-1 | TEST-1 | RES-1:pass |

