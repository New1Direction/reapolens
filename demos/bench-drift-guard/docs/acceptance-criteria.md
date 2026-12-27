# Acceptance Criteria: Zero-Server Benchmark Drift and Flakiness Guard

Layer: **WHAT / PROOF** (Observable, measurable criteria only)

## Acceptance Scenarios

### AC-1

- **Requirement ID**: REQ-1
- **Given**: A run history where test_sync fails on attempt 1 and passes on attempt 2 for commit c42
- **When**: drift_guard.py audits the JSONL history
- **Then**: Output reports flaky_count=1 naming test_sync at commit c42 and exits with code 2
- **Measurable Metric**: 100% detection of rerun flakes; 0 rerun flakes reported green

### AC-2

- **Requirement ID**: REQ-2
- **Given**: A 20-commit series where peak_rss_kb grows by +6% per commit after commit 10 (invisible to a naive >20% single-step check)
- **When**: drift_guard.py evaluates CUSUM on peak_rss_kb
- **Then**: Output flags sustained drift on peak_rss_kb with onset commit <=15 and exits with code 2
- **Measurable Metric**: 100% detection of gradual >=6%/commit drift; naive >20% delta detector catches 0%

### AC-3

- **Requirement ID**: REQ-3
- **Given**: A 30-commit stationary series with +/-4% jitter and 1 isolated single-commit spike
- **When**: drift_guard.py audits the series
- **Then**: Output reports drift_alerts=0 and exits with code 0
- **Measurable Metric**: 0 false positives on stationary noise and isolated single-point spikes in <=50 ms

## Traceability

| Acceptance ID | Requirement ID |
| --- | --- |
| AC-1 | REQ-1 |
| AC-2 | REQ-2 |
| AC-3 | REQ-3 |
