# Verification Plan: macOS seatbelt sandbox config silently ignored validator

Layer: **PROOF** (Independent tests, measurements, and observed results)

## Scope

Verify all requirements independently from specifications and evidence prior to relying on implementation.

## Exit Criteria

- 100% of acceptance criteria covered by independent tests with observable assertions.
- Zero stale verification results.
- Document compliance reported separately from demonstrated runtime correctness.

## Test Specifications

- **TEST-1** (Verify AC-1 independently):
  - Covers: AC-1 | Requirements: REQ-1
  - Input: Representative real-world + boundary fixture derived from AC-1
  - Expected Observable: Deterministic output matches On a Codex version that has both reported bugs, it flags 2 of 2 ignored settings (network_access and permissions.<id>.network.unix_sockets), and gives 0 false warnings on a config whose settings all take effect. with exit code 0

## Observed Results

| Result ID | Test ID | Passed | Latency (ms) | Peak RSS (KB) | Hardware | Output |
| --- | --- | --- | --- | --- | --- | --- |
| RES-forge-1 | TEST-1 | yes | 681 | 19760 | Apple M4 (Mac16,10), 16 GB unified memory | SUMMARY: 26/26 passed (rounds=2, lock=intact) |
| RES-forge-2 | TEST-1 | yes | 687 | 19632 | Apple M4 (Mac16,10), 16 GB unified memory | SUMMARY: 26/26 passed (rounds=1, lock=intact) |

## Traceability

| Evidence | Problem | Requirement | Acceptance | Decision | Implementation | Test | Result |
| --- | --- | --- | --- | --- | --- | --- | --- |
| EV-001, EV-002, EV-004, EV-005, EV-006, EV-008, EV-009 | PROB-1 | REQ-1 | AC-1 | DEC-1 | IMPL-1 | TEST-1 | RES-forge-1:pass, RES-forge-2:pass |

