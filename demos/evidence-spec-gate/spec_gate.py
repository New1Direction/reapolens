#!/usr/bin/env python3
"""
Evidence & Spec Integrity Gate (ReapoLens Invention Demo 2)

Deterministic, zero-LLM-token local pre-commit CLI closing all 6 verified upstream
weaknesses in imozuru-x and seihon:
  1. Exact normalized direct-quote matching with strict numeric/unit/currency preservation
     (rejects '10 agents' -> '10,000 agents' and '$100' -> '$100,000').
  2. Polarity / negation / antonym reversal rejection ('safe' vs 'unsafe', 'supports' vs 'does not support').
  3. Multi-script quote extraction covering English ("...", “...”) AND Japanese (「...」, 『...』),
     ignoring fenced code blocks cleanly.
  4. Real requirement ID registry validation in Markdown traceability tables (rejects US-999).
  5. Strict 5-state aggregation (PASS / FAIL / SKIPPED / NOT_APPLICABLE / UNKNOWN):
     a required SKIPPED traceability check NEVER counts as PASS.
  6. Bilingual English + Japanese vague acceptance criteria rejection.
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import unicodedata
from typing import Any

NUM_TOKEN_RE = re.compile(r"([$€£¥])?\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*(%|ms|s|kb|mb|gb|tb|x|k|m|b|倍)?", re.IGNORECASE)
QUOTE_RE = re.compile(r'"([^"\n]{8,})"|“([^”\n]{8,})”|「([^」\n]{6,})」|『([^』\n]{6,})』')
ID_TOKEN_RE = re.compile(r"\b([A-Z]{2,5}-\d+)\b")

NEGATION_TOKENS = {
    "not", "no", "never", "neither", "nor", "without", "cannot", "can't", "cant",
    "doesn't", "doesnt", "don't", "dont", "didn't", "didnt", "won't", "wont",
    "isn't", "isnt", "aren't", "arent", "wasn't", "wasnt", "weren't", "werent",
    "unsafe", "insecure", "unsupported", "disabled", "impossible", "invalid", "fail", "fails", "failed",
    "ない", "ません", "不可", "禁止", "非対応",
}

VAGUE_EN = [
    "works correctly", "works properly", "displays properly", "displays correctly",
    "handled appropriately", "appropriately handled", "as expected", "user-friendly",
    "user friendly", "easy to use", "fast enough", "runs quickly", "seamless",
    "good performance", "works fine", "behaves properly",
]
VAGUE_JA = ["正しく表示", "正しく動作", "適切に処理", "適切に", "わかりやすく", "高速に動作", "など"]


def strip_code_fences(text: str) -> str:
    out: list[str] = []
    in_fence = False
    for line in text.splitlines():
        if line.strip().startswith("```"):
            in_fence = not in_fence
            out.append("")
            continue
        out.append("" if in_fence else line)
    return "\n".join(out)


def normalize_text(s: str) -> str:
    s = unicodedata.normalize("NFKC", s)
    s = "".join(ch for ch in s if unicodedata.category(ch) not in ("Cf", "Cc") or ch in ("\n", "\t", " "))
    s = re.sub(r"\s+", " ", s.strip().lower())
    return s


def extract_numbers(s: str) -> list[str]:
    norm = unicodedata.normalize("NFKC", s)
    out: list[str] = []
    for m in NUM_TOKEN_RE.finditer(norm):
        cur = m.group(1) or ""
        num = m.group(2).replace(",", "")
        if "." in num:
            num = num.rstrip("0").rstrip(".")
        unit = (m.group(3) or "").lower()
        out.append(f"{cur}{num}{unit}")
    return out


def extract_negations(s: str) -> set[str]:
    norm = normalize_text(s)
    found: set[str] = set()
    words = set(re.findall(r"[a-z']+|[一-龥ぁ-んァ-ン]+", norm))
    for tok in NEGATION_TOKENS:
        if tok.isascii():
            if tok in words:
                found.add(tok)
        else:
            if tok in norm:
                found.add(tok)
    return found


def verify_quote(quote: str, source_text: str) -> dict[str, Any]:
    qn = normalize_text(quote)
    sn = normalize_text(source_text)
    if len(qn) < 6:
        return {"ok": False, "status": "too-short", "reason": "Quote is shorter than minimum length"}

    # Check numbers strictly: every numeric token in quote must appear with identical value/currency/unit in source
    q_nums = extract_numbers(quote)
    s_nums = extract_numbers(source_text)
    for n in q_nums:
        if n not in s_nums:
            return {
                "ok": False,
                "status": "numeric-mismatch",
                "reason": f"Numeric/unit/currency token '{n}' in quote does not match source tokens {s_nums}",
            }

    # Exact normalized substring check + prefix-window negation check (catches 'does not support offline' -> 'supports offline')
    idx = sn.find(qn)
    if idx == -1:
        # Distinguish polarity mismatch vs generic quote mismatch
        q_neg = extract_negations(quote)
        s_neg = extract_negations(source_text)
        if q_neg != s_neg:
            return {
                "ok": False,
                "status": "polarity-mismatch",
                "reason": f"Polarity/negation mismatch between quote ({sorted(q_neg)}) and source ({sorted(s_neg)})",
            }
        return {"ok": False, "status": "mismatch", "reason": "Direct quote is not an exact normalized substring of source"}

    # Check immediate 24-char prefix window before match for dropped negation ('does not ' before 'support offline')
    prefix = sn[max(0, idx - 24):idx]
    p_neg = extract_negations(prefix)
    q_neg = extract_negations(quote)
    if p_neg - q_neg:
        return {
            "ok": False,
            "status": "polarity-mismatch",
            "reason": f"Quote drops immediately preceding negation {sorted(p_neg - q_neg)} from source",
        }
    return {"ok": True, "status": "verified-exact", "reason": "Exact normalized match preserving numbers and polarity"}


def audit_report_quotes(report_md: str, sources: list[str]) -> dict[str, Any]:
    clean = strip_code_fences(report_md)
    quotes: list[str] = []
    for m in QUOTE_RE.finditer(clean):
        q = next(g for g in m.groups() if g is not None).strip()
        if q:
            quotes.append(q)

    findings: list[dict[str, Any]] = []
    verified_count = 0
    for q in quotes:
        best: dict[str, Any] | None = None
        for src in sources:
            res = verify_quote(q, src)
            if res["ok"]:
                best = res
                break
            if best is None or (res["status"] in ("numeric-mismatch", "polarity-mismatch") and best["status"] == "mismatch"):
                best = res
        if best and best["ok"]:
            verified_count += 1
        else:
            findings.append({
                "quote": q,
                "status": best["status"] if best else "mismatch",
                "reason": best["reason"] if best else "No matching source",
            })

    return {
        "quotes_checked": len(quotes),
        "quotes_verified": verified_count,
        "findings": findings,
        "status": "PASS" if not findings else "FAIL",
    }


def audit_spec_markdown(spec_md: str, known_ids: list[str]) -> dict[str, Any]:
    clean = strip_code_fences(spec_md)
    known = {k.strip().upper() for k in known_ids if k.strip()}
    findings: list[dict[str, Any]] = []
    checks: list[dict[str, Any]] = []

    # 1. Bilingual vague AC check (outside quotes and code fences)
    prose_no_quotes = QUOTE_RE.sub(" ", clean)
    low = prose_no_quotes.lower()
    vague_hits: list[str] = []
    for p in VAGUE_EN:
        if p in low:
            vague_hits.append(p)
    for p in VAGUE_JA:
        if p in prose_no_quotes:
            vague_hits.append(p)
    if vague_hits:
        checks.append({"name": "bilingual-vague-ac", "required": True, "status": "FAIL"})
        for h in vague_hits:
            findings.append({"kind": "unmeasurable-ac", "message": f"Vague acceptance phrase detected: '{h}'"})
    else:
        checks.append({"name": "bilingual-vague-ac", "required": True, "status": "PASS"})

    # 2. Traceability section + real ID registry existence check (catches US-999 and skipped prose-only sections!)
    trace_match = re.search(r"^#{2,6}\s+Traceability\b.*$", clean, re.MULTILINE | re.IGNORECASE)
    if not trace_match:
        checks.append({"name": "traceability", "required": True, "status": "SKIPPED"})
        findings.append({"kind": "missing-traceability", "message": "Required Traceability section is missing (SKIPPED cannot pass)"})
    else:
        tail = clean[trace_match.end():]
        next_h = re.search(r"^#{2,6}\s+", tail, re.MULTILINE)
        section = tail[:next_h.start()] if next_h else tail
        table_rows = [ln.strip() for ln in section.splitlines() if ln.strip().startswith("|") and not re.match(r"^\|\s*[-:|\s]+\|$", ln.strip())]
        if len(table_rows) < 2:
            checks.append({"name": "traceability", "required": True, "status": "SKIPPED"})
            findings.append({"kind": "skipped-traceability", "message": "Traceability section has no table rows (required SKIPPED check must never pass)"})
        else:
            broken: list[str] = []
            checked_refs = 0
            for row in table_rows[1:]:
                cells = [c.strip() for c in row.strip("|").split("|")]
                # Inspect right-hand target columns (columns 1+) for requirement/story IDs
                for cell in cells[1:]:
                    for m in ID_TOKEN_RE.finditer(cell):
                        tid = m.group(1).upper()
                        checked_refs += 1
                        if known and tid not in known:
                            broken.append(tid)
            if checked_refs == 0:
                checks.append({"name": "traceability", "required": True, "status": "FAIL"})
                findings.append({"kind": "empty-traceability", "message": "Traceability table contains no valid ID references"})
            elif broken:
                checks.append({"name": "traceability", "required": True, "status": "FAIL"})
                for bid in broken:
                    findings.append({"kind": "broken-reference", "message": f"Nonexistent requirement reference '{bid}' not in known ID registry"})
            else:
                checks.append({"name": "traceability", "required": True, "status": "PASS"})

    # Strict 5-state aggregation: required SKIPPED or UNKNOWN NEVER collapses into PASS!
    req_statuses = [c["status"] for c in checks if c["required"]]
    if "FAIL" in req_statuses:
        overall = "FAIL"
    elif "SKIPPED" in req_statuses or "UNKNOWN" in req_statuses:
        overall = "UNKNOWN"
    else:
        overall = "PASS"

    return {
        "overall": overall,
        "doc_compliant": overall == "PASS",
        "software_verified": "SKIPPED",
        "checks": checks,
        "findings": findings,
    }


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description="Offline Evidence & Spec Integrity Gate")
    p.add_argument("--report", help="Markdown report file to verify quotes in")
    p.add_argument("--sources", help="JSON file containing list of source text strings")
    p.add_argument("--spec-md", help="Markdown specification document to audit")
    p.add_argument("--known-ids", default="", help="Comma-separated valid ID registry (e.g. US-1,REQ-1)")
    p.add_argument("--repolen-spec", help="Optional ReapoLens SpecSuite JSON to cross-check via --repolen-bin")
    p.add_argument("--repolen-bin", default="./repolen", help="Path to native repolen binary for cross-check")
    p.add_argument("--json", action="store_true", help="Emit JSON output")
    args = p.parse_args(argv)

    result: dict[str, Any] = {"schema": "evidence-spec-gate/1", "overall": "PASS"}
    exit_code = 0

    if args.report:
        with open(args.report, "r", encoding="utf-8") as fh:
            rep_md = fh.read()
        srcs: list[str] = []
        if args.sources:
            with open(args.sources, "r", encoding="utf-8") as fh:
                srcs = json.load(fh)
        qres = audit_report_quotes(rep_md, srcs)
        result["quotes"] = qres
        if qres["status"] != "PASS":
            result["overall"] = "FAIL"
            exit_code = 2

    if args.spec_md:
        with open(args.spec_md, "r", encoding="utf-8") as fh:
            smd = fh.read()
        ids = [x.strip() for x in args.known_ids.split(",") if x.strip()]
        sres = audit_spec_markdown(smd, ids)
        result["spec"] = sres
        if sres["overall"] != "PASS":
            result["overall"] = "FAIL" if sres["overall"] == "FAIL" or result["overall"] == "FAIL" else "UNKNOWN"
            exit_code = 2

    if args.repolen_spec:
        proc = subprocess.run([args.repolen_bin, "spec", args.repolen_spec, "--json"], text=True, capture_output=True, check=False)
        if proc.returncode == 0:
            native = json.loads(proc.stdout)
            result["native_repolen_audit"] = native.get("audit", {})
            if not native.get("audit", {}).get("docCompliant", False):
                result["overall"] = "FAIL"
                exit_code = 2
        else:
            result["native_repolen_error"] = proc.stderr.strip()
            result["overall"] = "FAIL"
            exit_code = 2

    if args.json:
        print(json.dumps(result, indent=2, sort_keys=True))
    else:
        print(f"Evidence & Spec Gate: {result['overall']}")
    return exit_code


if __name__ == "__main__":
    raise SystemExit(main())
