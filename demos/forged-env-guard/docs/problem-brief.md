# Problem and Evidence Brief: Offline Env Secret and Placeholder Leak Guard

Layer: **WHY** (Problem, verified evidence, and intended outcome)

## Problem

### PROB-1: High false-positive secret scanning on placeholders and missed JSON key leaks

- **Statement**: Developers disable local secret scanners because naive keyword regexes flag obvious placeholder tokens while missing real high-entropy live secrets inside JSON and env files.
- **Intended Outcome**: Detect live secrets across .env and JSON files offline in <=50 ms while keeping 0 false positives on documented placeholder tokens.
- **Evidence IDs**: EV-001, EV-002

## Non-Goals

- Hosted cloud secret vault service
- Automatic git history rewriting

## Supporting Evidence (Original Quotations Preserved Verbatim)

- **EV-001** (GitHub, 2026-12-08, verified; quotation establishes what was said, not underlying factual truth):
  > Naive regex secret scanners spam false positives on .env.example placeholder values like YOUR_API_KEY while missing high-entropy tokens pasted into JSON configs.
  Source: https://github.com/org/devsec/issues/19
- **EV-002** (Hacker News, 2026-12-12, verified; quotation establishes what was said, not underlying factual truth):
  > We need a tiny zero-dependency local pre-commit CLI that detects real live secrets across .env and JSON files in under 50ms offline without uploading code.
  Source: https://news.ycombinator.com/item?id=9788
