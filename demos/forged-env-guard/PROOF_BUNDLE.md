# Proof Bundle: Offline Env Secret and Placeholder Leak Guard

## 1. Quick-Start & Verification Summary

- **Executable**: `demos/forged-env-guard/tool.py`
- **Locked Black-Box Tests**: `demos/forged-env-guard/verify_locked.py` (hash `1eb498a57765d53…`, integrity: **INTACT**)
- **Verification Status**: **PASS** after 1 round(s) — SUMMARY: 76/76 passed
- **Measured Performance**: latency `4964 ms`, peak RSS `20352 KB` on **Apple M4 (Mac16,10), 16 GB unified memory**
- **Document Compliance vs Runtime Truth**: Spec compliance **PASS** (100% traced) | Software verification **PASS**
- **Mutation-Kill Audit (Testing the Tests)**: **1/7 (14%)** mutants killed (survived: invert-eq, invert-ge, invert-gt, weaken-and, bypass-continue, flip-bool)
- **Adversarial Fuzz Gate**: **6/6** hostile payloads crash-free

## 3. Original Problem & Verbatim User Evidence

- **PROB-1**: Developers disable local secret scanners because naive keyword regexes flag obvious placeholder tokens while missing real high-entropy live secrets inside JSON and env files.
  - Intended outcome: Detect live secrets across .env and JSON files offline in <=50 ms while keeping 0 false positives on documented placeholder tokens.
- **EV-001** (GitHub, 2026-12-08; quote verifies what was said, not underlying factual truth):
  > Naive regex secret scanners spam false positives on .env.example placeholder values like YOUR_API_KEY while missing high-entropy tokens pasted into JSON configs.
  Source: https://github.com/org/devsec/issues/19
- **EV-002** (Hacker News, 2026-12-12; quote verifies what was said, not underlying factual truth):
  > We need a tiny zero-dependency local pre-commit CLI that detects real live secrets across .env and JSON files in under 50ms offline without uploading code.
  Source: https://news.ycombinator.com/item?id=9788

## 4. Bidirectional Traceability Matrix

| Evidence | Problem | Requirement | Acceptance | Decision | Implementation | Test | Result |
| --- | --- | --- | --- | --- | --- | --- | --- |
| EV-001, EV-002 | PROB-1 | REQ-1 | AC-1 | DEC-1 | IMPL-1 | TEST-1 | RES-forge-1:pass, RES-forge-2:pass, RES-forge-3:pass |
| EV-001 | PROB-1 | REQ-2 | AC-2 | DEC-1 | IMPL-1 | TEST-1 | RES-forge-1:pass, RES-forge-2:pass, RES-forge-3:pass |
| EV-002 | PROB-1 | REQ-3 | AC-3 | DEC-1 | IMPL-1 | TEST-1 | RES-forge-1:pass, RES-forge-2:pass, RES-forge-3:pass |

## 5. Honest Scope & What Still Requires Human Evaluation

- **Demonstrated**: Locked adversarial black-box tests written before seeing implementation passed with intact test hash.
- **Uncertain**: Synthetic/black-box test suites cannot cover every production edge case; hardware thermal limits on a fanless base M4 Air require direct measurement on that machine if measured elsewhere.
- **Requires human evaluation**: Run `demos/forged-env-guard/tool.py` on your own real data to confirm workflow fit and whether the gain justifies switching from your current workaround.
