#!/usr/bin/env python3
"""
Independent black-box acceptance, edge-case, failure-mode, reproducibility,
stress, and baseline-comparison suite for Demo 3 (Bench Drift & Flakiness Guard).
"""

from __future__ import annotations

import json
import os
import resource
import subprocess
import sys
import tempfile
import time

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPT = os.path.join(HERE, "drift_guard.py")


def run_cli(payload: str, extra: list[str] | None = None) -> tuple[int, dict, float]:
    t0 = time.perf_counter()
    p = subprocess.run([sys.executable, SCRIPT, "-", "--json"] + (extra or []), input=payload, text=True, capture_output=True, check=False)
    dt = (time.perf_counter() - t0) * 1000.0
    return p.returncode, json.loads(p.stdout), dt


def naive_step_delta_baseline(values: list[float], pct_threshold: float = 0.20) -> bool:
    """Strongest simple CI baseline: flag if any single commit jumps >20% over previous commit."""
    for i in range(1, len(values)):
        if values[i - 1] > 0 and (values[i] - values[i - 1]) / values[i - 1] > pct_threshold:
            return True
    return False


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

    # 1. AC-1: rerun-to-pass flake is ALWAYS flagged as bug (exit 2)
    flake_jsonl = "\n".join([
        json.dumps({"commit": "c42", "test": "test_sync", "attempt": 1, "status": "fail", "latency_ms": 120.0}),
        json.dumps({"commit": "c42", "test": "test_sync", "attempt": 2, "status": "pass", "latency_ms": 115.0}),
    ])
    rc, d, _ = run_cli(flake_jsonl)
    check("AC-1 (rerun flake): fail-then-pass flagged as FLAKY_RERUN_BUG (exit 2)", rc == 2 and d["flaky_count"] == 1 and d["flaky_tests"][0]["test"] == "test_sync" and d["flaky_tests"][0]["commit"] == "c42", f"d={d}")

    # 2. AC-1 negative: clean retry-free passes produce 0 flakes
    clean_jsonl = "\n".join([json.dumps({"commit": f"c{i}", "test": "test_sync", "attempt": 1, "status": "pass", "latency_ms": 50.0}) for i in range(1, 6)])
    rc, d, _ = run_cli(clean_jsonl)
    check("AC-1 (clean pass): normal passes report 0 flakes (exit 0)", rc == 0 and d["flaky_count"] == 0, f"d={d}")

    # 3. AC-2: gradual +6%/commit peak_rss_kb creep after commit 10 (invisible to >20% step delta!)
    rss_vals = [10000.0] * 10
    for _ in range(10):
        rss_vals.append(round(rss_vals[-1] * 1.06, 2))
    creep_jsonl = "\n".join(
        json.dumps({"commit": f"c{i+1}", "test": "eval_suite", "status": "pass", "latency_ms": 100.0, "peak_rss_kb": v})
        for i, v in enumerate(rss_vals)
    )
    rc, d, dt = run_cli(creep_jsonl)
    naive_caught = naive_step_delta_baseline(rss_vals, 0.20)
    check(
        f"AC-2 (gradual +6%/commit RSS creep): CUSUM catches drift at {d['drift_alerts'][0]['commit'] if d['drift_alerts'] else 'none'} in {dt:.1f} ms while naive >20% delta catches NOTHING",
        rc == 2 and d["drift_count"] == 1 and d["drift_alerts"][0]["metric"] == "peak_rss_kb" and d["drift_alerts"][0]["index"] <= 14 and not naive_caught,
        f"d={d} naive={naive_caught}",
    )

    # 4. AC-2 (latency): gradual latency drift (+5 ms per commit from 100 ms baseline) caught
    lat_jsonl = "\n".join(
        json.dumps({"commit": f"c{i+1}", "test": "parser_bench", "status": "pass", "latency_ms": 100.0 if i < 8 else 100.0 + (i - 7) * 5.0})
        for i in range(20)
    )
    rc, d, _ = run_cli(lat_jsonl)
    check("AC-2 (gradual latency drift): CUSUM detects sustained latency creep", rc == 2 and any(a["metric"] == "latency_ms" for a in d["drift_alerts"]), f"d={d}")

    # 5. AC-3: stationary series with +/-4% deterministic jitter produces 0 false positives
    jitter = [100.0, 103.5, 97.2, 101.8, 98.4, 102.9, 96.8, 100.4] * 4
    stat_jsonl = "\n".join(json.dumps({"commit": f"c{i+1}", "test": "steady", "status": "pass", "latency_ms": v, "peak_rss_kb": v * 100.0}) for i, v in enumerate(jitter))
    rc, d, _ = run_cli(stat_jsonl)
    check("AC-3 (stationary noise): 32-commit noisy stationary run produces 0 false alerts", rc == 0 and d["drift_count"] == 0, f"d={d}")

    # 6. AC-3: isolated single-commit OS spike (e.g. Spotlight indexing) does NOT false-alarm!
    spike_vals = [100.0] * 14 + [350.0] + [100.0] * 10
    spike_jsonl = "\n".join(json.dumps({"commit": f"c{i+1}", "test": "spiky", "status": "pass", "latency_ms": v}) for i, v in enumerate(spike_vals))
    rc, d, _ = run_cli(spike_jsonl)
    naive_false_alarm = naive_step_delta_baseline(spike_vals, 0.20)
    check(
        "AC-3 (isolated spike immunity): CUSUM ignores single-commit 3.5x spike (naive >20% delta false-alarms!)",
        rc == 0 and d["drift_count"] == 0 and naive_false_alarm is True,
        f"d={d} naive_false_alarm={naive_false_alarm}",
    )

    # 7. Edge: short series (< baseline_window) does not crash or false-alarm
    short = "\n".join(json.dumps({"commit": f"c{i}", "test": "tiny", "status": "pass", "latency_ms": 12.0}) for i in range(3))
    rc, d, _ = run_cli(short)
    check("Edge: short 3-commit history exits 0 cleanly", rc == 0 and d["drift_count"] == 0, f"d={d}")

    # 8. Edge: empty input handled cleanly
    rc, d, _ = run_cli("")
    check("Edge: empty input returns PASS with 0 records", rc == 0 and d["parsed_records"] == 0, f"d={d}")

    # 9. Failure mode: malformed JSONL lines skipped without losing flake detection
    corrupt = '{bad json\n[]\n' + flake_jsonl + '\n'
    rc, d, _ = run_cli(corrupt)
    check("Failure mode: survives malformed lines and still catches flake", rc == 2 and d["malformed_lines"] == 2 and d["flaky_count"] == 1, f"d={d}")

    # 10. Reproducibility: byte-identical JSON across file runs
    with tempfile.NamedTemporaryFile("w", suffix=".jsonl", delete=False) as tf:
        tf.write(creep_jsonl)
        path = tf.name
    try:
        o1 = subprocess.run([sys.executable, SCRIPT, path, "--json"], text=True, capture_output=True).stdout
        o2 = subprocess.run([sys.executable, SCRIPT, path, "--json"], text=True, capture_output=True).stdout
        check("Reproducibility: byte-identical JSON across independent runs", o1 == o2 and len(o1) > 80)
    finally:
        os.unlink(path)

    # 11. Stress: 10,000 benchmark records across 10 tests completes fast
    big = "\n".join(
        json.dumps({"commit": f"c{i}", "test": f"bench_{i % 10}", "status": "pass", "latency_ms": 50.0 + (i % 3), "peak_rss_kb": 8192 + (i % 64)})
        for i in range(10000)
    )
    t0 = time.perf_counter()
    rc, d, _ = run_cli(big)
    big_ms = (time.perf_counter() - t0) * 1000.0
    check(f"Stress (10,000 records): completed in {big_ms:.1f} ms with 0 false alarms", rc == 0 and d["parsed_records"] == 10000 and big_ms < 2000.0, f"rc={rc} ms={big_ms:.1f}")

    # 12. Memory budget verification via getrusage
    ru = resource.getrusage(resource.RUSAGE_CHILDREN)
    rss_kb = ru.ru_maxrss // 1024
    check(f"Memory fit for 16 GB Apple Silicon: child peak RSS = {rss_kb} KB ({rss_kb/1024:.2f} MB < 64 MB)", rss_kb < 65536, f"rss_kb={rss_kb}")

    print(f"\nDemo 3 Independent Verification Summary: {passed}/{total} passed | child peak RSS={rss_kb/1024:.2f} MB")
    return 0 if passed == total else 1


if __name__ == "__main__":
    raise SystemExit(main())
