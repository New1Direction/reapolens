# Problem and Evidence Brief: Evidence and Spec Integrity Gate

Layer: **WHY** (Problem, verified evidence, and intended outcome)

## Problem

### PROB-1: Silent citation tampering and broken specification traceability passing CI

- **Statement**: AI-authored reports and specifications silently alter numbers or polarity in quotations, pass nonexistent requirement IDs like US-999, treat skipped traceability checks as PASS, and accept vague English acceptance criteria.
- **Intended Outcome**: Reject altered numeric/polarity quotations, nonexistent IDs, skipped required checks, and bilingual vague criteria locally in <=100 ms with 0 LLM tokens.
- **Evidence IDs**: EV-001, EV-002

## Non-Goals

- Automated LLM rewriting of rejected specifications
- Cloud document hosting

## Supporting Evidence (Original Quotations Preserved Verbatim)

- **EV-001** (GitHub, 2026-12-07, verified; quotation establishes what was said, not underlying factual truth):
  > Fuzzy citation matchers approved 10,000 agents when the cited paper said 10 agents; we need deterministic numeric and polarity quote checks.
  Source: https://github.com/org/docs-qa/issues/55
- **EV-002** (Hacker News, 2026-12-09, verified; quotation establishes what was said, not underlying factual truth):
  > Our doc linter only checks non-empty table cells, so nonexistent US-999 references pass CI silently and skipped traceability returns PASS.
  Source: https://news.ycombinator.com/item?id=9455
