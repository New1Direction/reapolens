# Shared Project Glossary: Zero-Server Benchmark Drift and Flakiness Guard

Original external quotations (`EV-*`) are preserved verbatim even when their wording differs from canonical project terminology.

## Terminology

| Canonical Term | Definition | Aliases | Deprecated Terms | Context |
| --- | --- | --- | --- | --- |
| rerun flake | A test that fails on an initial attempt and passes on a subsequent retry for the same commit. | retry flake | transient pass | global |
| sustained drift | A statistically significant upward shift in latency or peak RSS detected via upper one-sided CUSUM across sequential commits. | cusum regression | random jitter | global |
