# Acceptance Criteria: Offline Env Secret and Placeholder Leak Guard

Layer: **WHAT / PROOF** (Observable, measurable criteria only)

## Acceptance Scenarios

### AC-1

- **Requirement ID**: REQ-1
- **Given**: An env or JSON file containing a synthetic live-shaped token (e.g. ghp_9xK2mP7qR4tV8wZ1aB3cD5eF6gH7jK8lM9n0 or AKIAIOSFODNN7EXAMPLEKEY9)
- **When**: The CLI scans the file with --json
- **Then**: Output reports findings_count>=1 with key name, redacted value (never full secret), and exits with code 2
- **Measurable Metric**: 100% recall on injected live-shaped secrets with 0 unredacted secrets in output in <=50 ms

### AC-2

- **Requirement ID**: REQ-2
- **Given**: An .env.example file with API_KEY=YOUR_API_KEY and TOKEN=changeme and SECRET=example_token_here
- **When**: The CLI scans the file with --json
- **Then**: Output reports findings_count=0 and exits with code 0
- **Measurable Metric**: 0 false positives on documented placeholder tokens

### AC-3

- **Requirement ID**: REQ-3
- **Given**: Empty input or malformed non-JSON garbage text
- **When**: The CLI runs twice on the same input with --json
- **Then**: Both runs exit 0 with byte-identical valid JSON output and zero unhandled tracebacks
- **Measurable Metric**: 100% byte-identical repeatability and 0 crashes on malformed inputs

## Traceability

| Acceptance ID | Requirement ID |
| --- | --- |
| AC-1 | REQ-1 |
| AC-2 | REQ-2 |
| AC-3 | REQ-3 |
