#!/usr/bin/env python3
"""
Independent black-box acceptance, edge-case, failure-mode, reproducibility,
native ./repolen cross-check, and baseline-comparison suite for Demo 2
(Evidence & Spec Integrity Gate).
"""

from __future__ import annotations

from difflib import SequenceMatcher
import json
import os
import resource
import subprocess
import sys
import tempfile
import time

HERE = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
SCRIPT = os.path.join(HERE, "spec_gate.py")
REPOLEN_BIN = os.path.join(REPO_ROOT, "repolen")


def baseline_imozuru_seihon(quote: str, source: str, spec_md: str) -> tuple[bool, bool]:
    """Reproduces upstream imozuru-x (SequenceMatcher >= 0.85) + seihon (non-empty cell + skipped->pass)."""
    q_pass = SequenceMatcher(None, quote.lower(), source.lower()).ratio() >= 0.85
    # Seihon check_traceability only checks non-empty cell; skipped returns pass overall!
    s_pass = True
    for ln in spec_md.splitlines():
        if ln.strip().startswith("|") and "US-" in ln:
            cells = [c.strip() for c in ln.strip("|").split("|")]
            if any(not c for c in cells):
                s_pass = False
    return q_pass, s_pass


def run_gate(extra: list[str]) -> tuple[int, dict, float]:
    t0 = time.perf_counter()
    p = subprocess.run([sys.executable, SCRIPT, "--json"] + extra, text=True, capture_output=True, check=False)
    dt = (time.perf_counter() - t0) * 1000.0
    return p.returncode, json.loads(p.stdout), dt


def main() -> int:
    passed = 0
    total = 0

    def check(name: str, cond: bool, detail: str = "") -> None:
        nonlocal passed, total
        total += 1
        if cond:
            passed += 1
            print(f"  [PASS] {name}")
        else:
            print(f"  [FAIL] {name}: {detail}")

    with tempfile.TemporaryDirectory() as tmp:
        def wf(name: str, text: str) -> str:
            path = os.path.join(tmp, name)
            with open(path, "w", encoding="utf-8") as fh:
                fh.write(text)
            return path

        # 1. AC-1 regression: '10 agents' -> '10,000 agents' MUST FAIL
        rep1 = wf("r1.md", 'Report claims: "We benchmarked 10,000 agents running locally on M4".\n')
        src1 = wf("s1.json", json.dumps(["In our test we benchmarked 10 agents running locally on M4."]))
        rc, d, _ = run_gate(["--report", rep1, "--sources", src1])
        check("AC-1 (10 vs 10,000 agents): altered numerical quote rejected", rc == 2 and d["quotes"]["findings"][0]["status"] == "numeric-mismatch", f"d={d}")

        # 2. AC-1 regression: '$100' vs '$100,000' MUST FAIL
        rep2 = wf("r2.md", 'Blog states “Total monthly cost was $100 in production”.\n')
        src2 = wf("s2.json", json.dumps(["Total monthly cost was $100,000 in production."]))
        rc, d, _ = run_gate(["--report", rep2, "--sources", src2])
        check("AC-1 ($100 vs $100,000): currency/magnitude tamper rejected", rc == 2 and d["quotes"]["findings"][0]["status"] == "numeric-mismatch", f"d={d}")

        # 3. AC-1 regression: polarity reversal ('unsafe' -> 'safe' & dropped 'does not') MUST FAIL
        rep3 = wf("r3.md", 'Claim: "The runtime is safe for untrusted code" and "supports offline execution".\n')
        src3 = wf("s3.json", json.dumps(["The runtime is unsafe for untrusted code.", "The runtime does not supports offline execution."]))
        rc, d, _ = run_gate(["--report", rep3, "--sources", src3])
        check("AC-1 (polarity): reversed safe/unsafe & dropped negation both rejected", rc == 2 and len(d["quotes"]["findings"]) == 2 and all(f["status"] == "polarity-mismatch" for f in d["quotes"]["findings"]), f"d={d}")

        # 4. AC-1 positive: exact English + Japanese quotes PASS; fenced code ignored
        rep4 = wf("r4.md", '```python\nprint("fake quote inside code block 99999")\n```\nEnglish: "We benchmarked 10 agents locally" and Japanese: 「ローカルで10エージェントを計測」.\n')
        src4 = wf("s4.json", json.dumps(["In testing, we benchmarked 10 agents locally on M4.", "検証ではローカルで10エージェントを計測した。"]))
        rc, d, _ = run_gate(["--report", rep4, "--sources", src4])
        check("AC-1 (valid EN+JA & code fence): exact quotes pass and code fence ignored", rc == 0 and d["quotes"]["quotes_checked"] == 2 and d["quotes"]["quotes_verified"] == 2, f"d={d}")

        # 5. AC-2 regression: nonexistent US-999 MUST FAIL
        sp1 = wf("sp1.md", "## Acceptance Scenarios\n\nThen count is 2 within 50 ms.\n\n## Traceability\n\n| AC | Story |\n| --- | --- |\n| AC-1 | US-999 |\n")
        rc, d, _ = run_gate(["--spec-md", sp1, "--known-ids", "US-1,REQ-1"])
        check("AC-2 (Seihon-A US-999): nonexistent requirement ID rejected", rc == 2 and d["spec"]["overall"] == "FAIL" and any("US-999" in f["message"] for f in d["spec"]["findings"]), f"d={d}")

        # 6. AC-2 regression: skipped required traceability MUST NEVER return PASS
        sp2 = wf("sp2.md", "## Acceptance Scenarios\n\nThen count is 2 within 50 ms.\n\n## Traceability\n\nSee Jira.\n")
        rc, d, _ = run_gate(["--spec-md", sp2, "--known-ids", "US-1"])
        check("AC-2 (Seihon-B skipped != PASS): prose-only Traceability returns UNKNOWN (not PASS)", rc == 2 and d["spec"]["overall"] == "UNKNOWN" and d["spec"]["doc_compliant"] is False, f"d={d}")

        # 7. AC-3 regression: English vague AC MUST FAIL
        sp3 = wf("sp3.md", "## Acceptance Scenarios\n\nThen the UI displays properly and is user-friendly.\n\n## Traceability\n\n| AC | Story |\n| --- | --- |\n| AC-1 | US-1 |\n")
        rc, d, _ = run_gate(["--spec-md", sp3, "--known-ids", "US-1"])
        check("AC-3 (Seihon-C EN vague): English vague acceptance phrases rejected", rc == 2 and d["spec"]["overall"] == "FAIL" and any("displays properly" in f["message"] for f in d["spec"]["findings"]), f"d={d}")

        # 8. AC-3 regression: Japanese vague AC MUST FAIL, while verbatim quoted text stays untouched
        sp4 = wf("sp4.md", "## Acceptance Scenarios\n\nThen output is 適切に表示されるなど.\n\n## Traceability\n\n| AC | Story |\n| --- | --- |\n| AC-1 | US-1 |\n")
        sp4_q = wf("sp4q.md", '## Acceptance Scenarios\n\nUser originally wrote "displays properly" but AC requires JSON count=2 within 50 ms.\n\n## Traceability\n\n| AC | Story |\n| --- | --- |\n| AC-1 | US-1 |\n')
        rc1, d1, _ = run_gate(["--spec-md", sp4, "--known-ids", "US-1"])
        rc2, d2, _ = run_gate(["--spec-md", sp4_q, "--known-ids", "US-1"])
        check("AC-3 (JA vague + verbatim quote preservation): JA vague fails while quoted vague text passes", rc1 == 2 and rc2 == 0 and d2["spec"]["overall"] == "PASS", f"d1={d1} d2={d2}")

        # 9. Native ./repolen cross-check on Demo 2's own spec.json (fresh RES-1 -> PASS) AND unrun copy (SKIPPED)!
        rc, d, dt = run_gate(["--repolen-spec", os.path.join(HERE, "spec.json"), "--repolen-bin", REPOLEN_BIN])
        with open(os.path.join(HERE, "spec.json"), "r", encoding="utf-8") as fh:
            unrun_obj = json.load(fh)
        unrun_obj["results"] = []
        unrun_path = wf("unrun_spec.json", json.dumps(unrun_obj))
        rc_u, d_u, _ = run_gate(["--repolen-spec", unrun_path, "--repolen-bin", REPOLEN_BIN])
        check(
            f"Cross-check with native ./repolen spec: 100% traceability in {dt:.1f} ms (RES-1 -> PASS; unrun -> SKIPPED separate from docCompliant)",
            rc == 0 and d.get("native_repolen_audit", {}).get("traceabilityPct") == 100 and d.get("native_repolen_audit", {}).get("softwareVerified") == "PASS"
            and rc_u == 0 and d_u.get("native_repolen_audit", {}).get("docCompliant") is True and d_u.get("native_repolen_audit", {}).get("softwareVerified") == "SKIPPED",
            f"rc={rc} d={d} d_u={d_u}",
        )

        # 10. Failure mode: empty report & missing sources does not crash
        empty_md = wf("empty.md", "")
        rc, d, _ = run_gate(["--report", empty_md])
        check("Failure mode: empty report returns PASS with 0 quotes checked", rc == 0 and d["quotes"]["quotes_checked"] == 0, f"d={d}")

        # 11. Reproducibility: two runs produce byte-identical JSON
        out1 = subprocess.run([sys.executable, SCRIPT, "--report", rep1, "--sources", src1, "--spec-md", sp1, "--known-ids", "US-1", "--json"], text=True, capture_output=True).stdout
        out2 = subprocess.run([sys.executable, SCRIPT, "--report", rep1, "--sources", src1, "--spec-md", sp1, "--known-ids", "US-1", "--json"], text=True, capture_output=True).stdout
        check("Reproducibility: byte-identical JSON across independent runs", out1 == out2 and len(out1) > 100)

        # 12. Head-to-head improvement over upstream SequenceMatcher>=0.85 + Seihon non-empty-cell baseline
        b_q1, b_s1 = baseline_imozuru_seihon("We benchmarked 10,000 agents locally", "We benchmarked 10 agents locally", open(sp1).read())
        b_q2, b_s2 = baseline_imozuru_seihon("The runtime is safe for untrusted code", "The runtime is unsafe for untrusted code", open(sp2).read())
        baseline_false_passes = int(b_q1) + int(b_q2) + int(b_s1) + int(b_s2)
        ru = resource.getrusage(resource.RUSAGE_CHILDREN)
        rss_kb = ru.ru_maxrss // 1024
        check(
            f"Improvement vs upstream imozuru-x/seihon baseline: baseline falsely passed {baseline_false_passes}/4 poisoned checks vs 0/4 in gate (child peak RSS {rss_kb/1024:.2f} MB)",
            baseline_false_passes == 4 and rss_kb < 65536,
            f"baseline_false_passes={baseline_false_passes} rss_kb={rss_kb}",
        )

    print(f"\nDemo 2 Independent Verification Summary: {passed}/{total} passed | child peak RSS={rss_kb/1024:.2f} MB")
    return 0 if passed == total else 1


if __name__ == "__main__":
    raise SystemExit(main())
