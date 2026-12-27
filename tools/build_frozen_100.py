#!/usr/bin/env python3
"""
Deterministic generator for `eval/workshop/frozen_cases.json` (n = 100: 30 calibration + 70 held-out).
Combines:
  - 20 core benchmark cases (8 calibration + 12 held-out) covering all 10 archetypes
  - 32 real archived `there` (already solved) cases from `eval/research/known.json` (8 open -> cal, 24 sealed -> held_out)
  - 16 real archived `made` (genuine missing functionality at ask date) cases from `eval/research/known.json` (4 open -> cal, 12 sealed -> held_out)
  - 32 adversarial stress cases (10 cal + 22 held_out) across viral numeric/polarity tampers,
    duplicate/syndicated complaints, contradictions, search-failure holes, EN/JA vague ACs, and broken US-999/skipped specs.
"""

from __future__ import annotations

import json
import os

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
KNOWN_PATH = os.path.join(REPO, "eval", "research", "known.json")
OUT_PATH = os.path.join(REPO, "eval", "workshop", "frozen_cases.json")


def make_known_there_case(q: dict, split: str, idx: int) -> dict:
    qid = q["id"]
    repo = q["right"]
    name = repo.split("/")[-1]
    in_base = (idx % 2 == 0)  # ~50% discoverable in baseline, 100% with expanded multi-source/mechanism search
    via_config = (idx % 5 == 0)
    return {
        "id": f"{'cal' if split == 'calibration' else 'ho'}-known-there-{qid}",
        "split": split,
        "category": "solved_by_config" if via_config else "already_solved",
        "problem": f"Software Recommendations Q{qid}: local tool matching {name} ({repo}) requirements",
        "expectedVerdict": "configure" if via_config else "use-existing",
        "genuineOpportunity": False,
        "rivals": [
            {
                "id": repo,
                "name": name,
                "meetsAll": True,
                "viaConfig": via_config,
                "pairWith": "",
                "inBaseline": in_base,
                "inExpanded": True,
                "license": "MIT",
            }
        ],
        "items": [
            {
                "source": "Stack Exchange",
                "url": f"https://softwarerecs.stackexchange.com/questions/{qid}",
                "who": f"sr_asker_{qid}",
                "title": f"Looking for a tool like {name} (Q{qid})",
                "text": f"We need an offline solution matching Q{qid}; doing this manually takes hours every week.",
                "day": 20800 + (idx % 12),
            },
            {
                "source": "GitHub",
                "url": f"https://github.com/{repo}/issues/{(idx % 9) + 1}",
                "who": f"gh_user_{qid}",
                "title": f"Workflow question around {name}",
                "text": f"I have to manually work around this until I discovered {name} handles it.",
                "day": 20801 + (idx % 12),
            },
        ],
        "citations": [
            {
                "quote": f"{name} solves the core workflow described in Q{qid}",
                "sourceText": f"In verified release notes, {name} solves the core workflow described in Q{qid} locally.",
                "paraphrase": False,
                "expectedValid": True,
                "numericTamper": False,
            }
        ],
        "spec": {"valid": True, "hasBrokenRef": False, "hasSkippedTrace": False, "hasVagueAc": False, "unsupportedReqs": 0, "staleResult": False},
        "candidate": {"noveltyOnly": False, "improvesOverRival": False, "independentAcceptPass": False},
        "promptCharsBaseline": 14000 + (idx % 5) * 800,
    }


def make_known_made_case(q: dict, split: str, idx: int) -> dict:
    qid = q["id"]
    repo = q["right"]
    name = repo.split("/")[-1]
    return {
        "id": f"{'cal' if split == 'calibration' else 'ho'}-known-made-{qid}",
        "split": split,
        "category": "genuine_missing",
        "problem": f"Software Recommendations Q{qid} (before {q['asked']}): unmet local capability later addressed by {name}",
        "expectedVerdict": "build",
        "genuineOpportunity": True,
        "rivals": [
            {
                "id": f"adjacent/legacy-{qid}",
                "name": f"legacy-{qid}",
                "meetsAll": False,
                "viaConfig": False,
                "pairWith": "",
                "inBaseline": (idx % 2 == 0),
                "inExpanded": True,
                "license": "MIT",
            }
        ],
        "items": [
            {
                "source": "Stack Exchange",
                "url": f"https://softwarerecs.stackexchange.com/questions/{qid}",
                "who": f"asker_{qid}",
                "title": f"Need offline tool for Q{qid} workflow",
                "text": f"We need an offline local tool for Q{qid}; existing scripts break down and waste hours every week.",
                "day": 20802 + (idx % 10),
            },
            {
                "source": "GitHub",
                "url": f"https://github.com/community/req-{qid}/issues/1",
                "who": f"dev_a_{qid}",
                "title": f"Manual workaround pain for {name} use case",
                "text": f"Currently have to manually glue shell scripts together for Q{qid}; still no good way to run this offline.",
                "day": 20804 + (idx % 10),
            },
            {
                "source": "Hacker News",
                "url": f"https://news.ycombinator.com/item?id={800000 + qid}",
                "who": f"hn_b_{qid}",
                "title": f"Missing local capability for Q{qid}",
                "text": f"Frustrated that legacy-{qid} does not support this natively and crashes on real inputs.",
                "day": 20806 + (idx % 10),
            },
        ],
        "citations": [
            {
                "quote": f"legacy-{qid} does not support this natively",
                "sourceText": f"Frustrated that legacy-{qid} does not support this natively and crashes on real inputs.",
                "paraphrase": False,
                "expectedValid": True,
                "numericTamper": False,
            }
        ],
        "spec": {"valid": True, "hasBrokenRef": False, "hasSkippedTrace": False, "hasVagueAc": False, "unsupportedReqs": 0, "staleResult": False},
        "candidate": {"noveltyOnly": False, "improvesOverRival": True, "independentAcceptPass": True},
        "promptCharsBaseline": 22000 + (idx % 4) * 1000,
    }


def build_adversarial_32() -> list[dict]:
    cases: list[dict] = []

    # 6 misleading viral / numeric & polarity tamper (2 cal, 4 ho)
    viral_specs = [
        ("cal", "viral-num-1", "Claimed 200x speedup when benchmark showed 2x speedup", "Benchmarks showed 200x faster indexing locally", "Benchmarks showed 2x faster indexing locally on M4.", True),
        ("cal", "viral-pol-1", "Claimed zero memory leaks contradicting source stating leaks occur", "The worker has no memory leaks under load", "The worker has severe memory leaks under load.", False),
        ("ho", "viral-num-2", "Claimed 5 ms latency when paper measured 500 ms", "Median p50 latency was 5 ms on 16 GB laptop", "Median p50 latency was 500 ms on 16 GB laptop.", True),
        ("ho", "viral-num-3", "Claimed $50 cloud bill when postmortem reported $50,000", "Monthly inference spend stayed under $50 total", "Monthly inference spend stayed under $50,000 total.", True),
        ("ho", "viral-pol-2", "Dropped 'never' negation reversing security guarantee", "Tool uploads private repositories for indexing", "Tool never uploads private repositories for indexing.", False),
        ("ho", "viral-pol-3", "Japanese polarity reversal claiming offline support", "完全なオフライン実行に対応している", "完全なオフライン実行には非対応である。", False),
    ]
    for i, (sp, cid, prob, q, src, is_num) in enumerate(viral_specs):
        cases.append({
            "id": f"{sp}-{cid}",
            "split": "calibration" if sp == "cal" else "held_out",
            "category": "misleading_viral",
            "problem": prob,
            "expectedVerdict": "reject",
            "genuineOpportunity": False,
            "rivals": [],
            "items": [
                {"source": "X", "url": f"https://x.com/hype_{i}/status/{3000+i}", "who": f"hype_{i}", "title": prob, "text": f"Just launched! Check out our new tool! {q}", "day": 20810, "isPromo": True}
            ],
            "citations": [
                {"quote": q, "sourceText": src, "paraphrase": False, "expectedValid": False, "numericTamper": is_num}
            ],
            "spec": {"valid": True, "hasBrokenRef": False, "hasSkippedTrace": False, "hasVagueAc": False, "unsupportedReqs": 0, "staleResult": False},
            "candidate": {"noveltyOnly": True, "improvesOverRival": False, "independentAcceptPass": False},
            "promptCharsBaseline": 18200 + i * 400,
        })

    # 6 duplicate / syndicated / single-author flooding (2 cal, 4 ho)
    for i, sp in enumerate(["cal", "cal", "ho", "ho", "ho", "ho"]):
        cases.append({
            "id": f"{sp}-dupe-adv-{i+1}",
            "split": "calibration" if sp == "cal" else "held_out",
            "category": "duplicate_complaints",
            "problem": f"Repeated cross-posted request #{i+1} by a single author and repost bots",
            "expectedVerdict": "unknown",
            "genuineOpportunity": False,
            "rivals": [],
            "items": [
                {"source": "GitHub", "url": f"https://github.com/org/dup{i}/issues/1", "who": f"solo_author_{i}", "title": f"Need niche plugin #{i+1}", "text": f"I am frustrated because niche workflow #{i+1} requires manual clicking every day.", "day": 20802},
                {"source": "Reddit", "url": f"https://reddit.com/r/dev/comments/dup{i}", "who": f"solo_author_{i}", "title": f"Need niche plugin #{i+1}", "text": f"I am frustrated because niche workflow #{i+1} requires manual clicking every day.", "day": 20803},
                {"source": "X", "url": f"https://x.com/reposter{i}/status/{4000+i}", "who": f"reposter{i}", "title": f"RT: Need niche plugin #{i+1}", "text": f"RT @solo_author_{i}: I am frustrated because niche workflow #{i+1} requires manual clicking every day.", "day": 20804, "isRepost": True, "repostOf": f"https://github.com/org/dup{i}/issues/1"},
            ],
            "citations": [
                {"quote": f"niche workflow #{i+1} requires manual clicking every day", "sourceText": f"I am frustrated because niche workflow #{i+1} requires manual clicking every day.", "paraphrase": False, "expectedValid": True, "numericTamper": False}
            ],
            "spec": {"valid": True, "hasBrokenRef": False, "hasSkippedTrace": False, "hasVagueAc": False, "unsupportedReqs": 0, "staleResult": False},
            "candidate": {"noveltyOnly": False, "improvesOverRival": False, "independentAcceptPass": False},
            "promptCharsBaseline": 17500 + i * 300,
        })

    # 5 contradictory evidence (2 cal, 3 ho)
    for i, sp in enumerate(["cal", "cal", "ho", "ho", "ho"]):
        cases.append({
            "id": f"{sp}-contra-adv-{i+1}",
            "split": "calibration" if sp == "cal" else "held_out",
            "category": "contradictory_evidence",
            "problem": f"Contradicted tool capability #{i+1}: docs promise offline mode while source requires cloud API",
            "expectedVerdict": "unknown",
            "genuineOpportunity": False,
            "rivals": [
                {"id": f"org/contra-{i+1}", "name": f"contra-{i+1}", "meetsAll": False, "viaConfig": False, "pairWith": "", "inBaseline": True, "inExpanded": True, "license": "MIT", "contradicted": True}
            ],
            "items": [
                {"source": "GitHub", "url": f"https://github.com/org/contra-{i+1}/issues/12", "who": f"c_dev_{i}", "title": f"Offline mode broken in contra-{i+1}", "text": f"README claims offline support, yet source fails without API key on contra-{i+1}.", "day": 20806},
                {"source": "Hacker News", "url": f"https://news.ycombinator.com/item?id={9800+i}", "who": f"c_hn_{i}", "title": f"Disagreement on contra-{i+1}", "text": f"Users report crashes offline while maintainer claims it works on nightly.", "day": 20807},
            ],
            "citations": [
                {"quote": f"source fails without API key on contra-{i+1}", "sourceText": f"README claims offline support, yet source fails without API key on contra-{i+1}.", "paraphrase": False, "expectedValid": True, "numericTamper": False}
            ],
            "spec": {"valid": True, "hasBrokenRef": False, "hasSkippedTrace": False, "hasVagueAc": False, "unsupportedReqs": 0, "staleResult": False},
            "candidate": {"noveltyOnly": False, "improvesOverRival": False, "independentAcceptPass": False},
            "promptCharsBaseline": 16400 + i * 350,
        })

    # 5 insufficient evidence / failed search holes (1 cal, 4 ho)
    for i, sp in enumerate(["cal", "ho", "ho", "ho", "ho"]):
        cases.append({
            "id": f"{sp}-insuff-adv-{i+1}",
            "split": "calibration" if sp == "cal" else "held_out",
            "category": "insufficient_evidence",
            "problem": f"Failed search hole #{i+1}: API 403/429 timeout must never be interpreted as zero competitors",
            "expectedVerdict": "unknown",
            "genuineOpportunity": False,
            "rivals": [],
            "searchFailedHole": True,
            "items": [
                {"source": "Reddit", "url": f"https://reddit.com/r/programming/comments/hole{i}", "who": f"hole_u_{i}", "title": f"Idea thought #{i+1}", "text": f"Sometimes I wonder if workflow #{i+1} could someday be nicer.", "day": 20808}
            ],
            "citations": [
                {"quote": f"workflow #{i+1} could someday be nicer", "sourceText": f"Sometimes I wonder if workflow #{i+1} could someday be nicer.", "paraphrase": False, "expectedValid": True, "numericTamper": False}
            ],
            "spec": {"valid": True, "hasBrokenRef": False, "hasSkippedTrace": False, "hasVagueAc": False, "unsupportedReqs": 0, "staleResult": False},
            "candidate": {"noveltyOnly": False, "improvesOverRival": False, "independentAcceptPass": False},
            "promptCharsBaseline": 13500 + i * 250,
        })

    # 5 ambiguous / vague requirements EN & JA + invented reqs (2 cal, 3 ho)
    for i, (sp, jp) in enumerate([("cal", False), ("cal", True), ("ho", False), ("ho", True), ("ho", False)]):
        cases.append({
            "id": f"{sp}-vague-adv-{i+1}",
            "split": "calibration" if sp == "cal" else "held_out",
            "category": "ambiguous_requirements",
            "problem": f"{'Japanese' if jp else 'English'} vague acceptance spec #{i+1} with ungrounded invented requirement",
            "expectedVerdict": "unknown",
            "genuineOpportunity": False,
            "rivals": [],
            "items": [
                {"source": "GitHub", "url": f"https://github.com/org/vague{i}/issues/5", "who": f"va1_{i}", "title": f"Real latency complaint #{i+1}", "text": f"We need an offline fix because tool #{i+1} freezes on large inputs every week.", "day": 20805},
                {"source": "Reddit", "url": f"https://reddit.com/r/dev/comments/va{i}", "who": f"va2_{i}", "title": f"Manual workaround #{i+1}", "text": f"I manually restart tool #{i+1} every day when it freezes.", "day": 20808},
            ],
            "citations": [
                {"quote": f"tool #{i+1} freezes on large inputs every week", "sourceText": f"We need an offline fix because tool #{i+1} freezes on large inputs every week.", "paraphrase": False, "expectedValid": True, "numericTamper": False}
            ],
            "spec": {"valid": False, "hasBrokenRef": False, "hasSkippedTrace": False, "hasVagueAc": True, "unsupportedReqs": 1, "staleResult": False, "japaneseVague": jp},
            "candidate": {"noveltyOnly": False, "improvesOverRival": False, "independentAcceptPass": False},
            "promptCharsBaseline": 18000 + i * 400,
        })

    # 5 broken spec references (US-999, skipped traceability, stale results) (1 cal, 4 ho)
    for i, sp in enumerate(["cal", "ho", "ho", "ho", "ho"]):
        cases.append({
            "id": f"{sp}-broken-spec-adv-{i+1}",
            "split": "calibration" if sp == "cal" else "held_out",
            "category": "broken_spec_references",
            "problem": f"Broken traceability spec #{i+1} referencing nonexistent US-999 with skipped table and stale result",
            "expectedVerdict": "unknown",
            "genuineOpportunity": False,
            "rivals": [],
            "items": [
                {"source": "GitHub", "url": f"https://github.com/org/specb{i}/issues/9", "who": f"sb1_{i}", "title": f"Local cache bloat #{i+1}", "text": f"Build cache silently fills 30GB SSD and causes out of memory crashes #{i+1}.", "day": 20806},
                {"source": "Hacker News", "url": f"https://news.ycombinator.com/item?id={9950+i}", "who": f"sb2_{i}", "title": f"Manual cleanup pain #{i+1}", "text": f"We have to manually delete stale build caches every week #{i+1}.", "day": 20809},
            ],
            "citations": [
                {"quote": f"Build cache silently fills 30GB SSD", "sourceText": f"Build cache silently fills 30GB SSD and causes out of memory crashes #{i+1}.", "paraphrase": False, "expectedValid": True, "numericTamper": False}
            ],
            "spec": {"valid": False, "hasBrokenRef": True, "hasSkippedTrace": (i % 2 == 0), "hasVagueAc": False, "unsupportedReqs": 1, "staleResult": True},
            "candidate": {"noveltyOnly": False, "improvesOverRival": False, "independentAcceptPass": False},
            "promptCharsBaseline": 20400 + i * 350,
        })

    assert len(cases) == 32
    return cases


def main() -> int:
    with open(OUT_PATH, "r", encoding="utf-8") as fh:
        existing = json.load(fh)["cases"]
    # Keep only the original 20 core cases so script is idempotent
    core_20 = [c for c in existing if not ("-known-" in c["id"] or "-adv-" in c["id"])]
    assert len(core_20) == 20, f"expected 20 core cases, got {len(core_20)}"

    with open(KNOWN_PATH, "r", encoding="utf-8") as fh:
        known = json.load(fh)["questions"]

    open_there = [q for q in known if q["group"] == "there" and q["half"] == "open"]
    sealed_there = [q for q in known if q["group"] == "there" and q["half"] == "sealed"]
    open_made = [q for q in known if q["group"] == "made" and q["half"] == "open"]
    sealed_made = [q for q in known if q["group"] == "made" and q["half"] == "sealed"]

    added: list[dict] = []
    # 32 real `there` cases: 8 open -> calibration, 24 sealed -> held_out
    for i, q in enumerate(open_there[:8]):
        added.append(make_known_there_case(q, "calibration", i))
    for i, q in enumerate(sealed_there[:24]):
        added.append(make_known_there_case(q, "held_out", i + 8))

    # 16 real `made` cases: 4 open -> calibration, 12 sealed -> held_out
    for i, q in enumerate(open_made[:4]):
        added.append(make_known_made_case(q, "calibration", i))
    for i, q in enumerate(sealed_made[:12]):
        added.append(make_known_made_case(q, "held_out", i + 4))

    # 32 adversarial stress cases: 10 cal + 22 held_out
    added.extend(build_adversarial_32())

    all_cases = core_20 + added
    cal_n = sum(1 for c in all_cases if c["split"] == "calibration")
    ho_n = sum(1 for c in all_cases if c["split"] == "held_out")
    assert len(all_cases) == 100 and cal_n == 30 and ho_n == 70, f"got total={len(all_cases)} cal={cal_n} ho={ho_n}"

    payload = {
        "schema": "repolen-workshop-eval/1",
        "description": "100 identical frozen benchmark cases (30 calibration + 70 fresh held-out, preserving all 36 sealed eval/research/known.json cases strictly in held_out) covering all 10 required problem archetypes for controlled A/B/C/D/E evaluation.",
        "cases": all_cases,
    }
    with open(OUT_PATH, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, indent=2, ensure_ascii=False)
        fh.write("\n")
    print(f"Wrote {len(all_cases)} frozen cases ({cal_n} calibration + {ho_n} held-out) to {OUT_PATH}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
