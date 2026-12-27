# Acceptance Criteria: macOS seatbelt sandbox config silently ignored validator

Layer: **WHAT / PROOF** (Observable, measurable criteria only)

## Acceptance Scenarios

### AC-1

- **Requirement ID**: REQ-1
- **Given**: Valid and edge-case inputs representing the documented user scenario
- **When**: The tool executes on the input offline without external network access
- **Then**: Output satisfies "macOS seatbelt sandbox config silently ignored validator" with deterministic verifiable values
- **Measurable Metric**: On a Codex version that has both reported bugs, it flags 2 of 2 ignored settings (network_access and permissions.<id>.network.unix_sockets), and gives 0 false warnings on a config whose settings all take effect.

## Traceability

| Acceptance ID | Requirement ID |
| --- | --- |
| AC-1 | REQ-1 |
