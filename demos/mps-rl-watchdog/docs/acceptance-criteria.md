# Acceptance Criteria: Apple Silicon Local RL Watchdog

Layer: **WHAT / PROOF** (Observable, measurable criteria only)

## Acceptance Scenarios

### AC-1

- **Requirement ID**: REQ-1
- **Given**: A trace stream containing 2 MPS-to-CPU fallback events and 100 native MPS steps
- **When**: mps_watchdog.py scans the trace offline
- **Then**: Output reports fallback_count=2 listing both operator names and step indices with exit code 2
- **Measurable Metric**: 100% recall on injected fallback events in <=50 ms

### AC-2

- **Requirement ID**: REQ-2
- **Given**: A trace whose peak RSS reaches 14.8 GB under a 16 GB memory ceiling
- **When**: mps_watchdog.py evaluates memory pressure
- **Then**: Output reports memory_status='critical' and peak_pct>=92.0 with actionable pre-OOM recommendation
- **Measurable Metric**: 0 missed critical alerts >=90% ceiling; 0 false alerts <80% ceiling

### AC-3

- **Requirement ID**: REQ-3
- **Given**: A 40-step trace whose trailing 10 steps slow from 20 ms baseline to 38 ms median
- **When**: mps_watchdog.py computes step-time drift
- **Then**: Output reports throttle_detected=true with ratio>=1.8 while single-step outliers produce throttle_detected=false
- **Measurable Metric**: 100% detection on >=1.5x sustained slowdown; 0 false positives on isolated spikes

## Traceability

| Acceptance ID | Requirement ID |
| --- | --- |
| AC-1 | REQ-1 |
| AC-2 | REQ-2 |
| AC-3 | REQ-3 |
