#!/usr/bin/env python3
"""
Independent black-box acceptance, edge-case, failure-mode, reproducibility,
and baseline-comparison verification suite for Demo 1 (Apple Silicon Local RL Watchdog).
Derived strictly from spec.json (REQ-1..3, AC-1..3, EV-001..002).
"""

from __future__ import annotations

import json
import os
import resource
import subprocess
import sys
import tempfile
import time

SCRIPT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "mps_watchdog.py")


def run_cli(payload: str, extra_args: list[str] | None = None) -> tuple[int, dict, float]:
    args = [sys.executable, SCRIPT, "-", "--json"] + (extra_args or [])
    t0 = time.perf_counter()
    proc = subprocess.run(args, input=payload, text=True, capture_output=True, check=False)
    dt_ms = (time.perf_counter() - t0) * 1000.0
    data = json.loads(proc.stdout)
    return proc.returncode, data, dt_ms


def naive_grep_baseline(payload: str) -> dict:
    """Strongest simple baseline: grepping raw logs for 'fallback'."""
    hits = sum(1 for ln in payload.splitlines() if "fallback" in ln.lower())
    return {
        "fallback_hits": hits,
        "memory_alert": False,      # Naive log grep cannot evaluate 16GB ceiling
        "throttle_detected": False, # Naive log grep cannot compute rolling median drift
    }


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

    # 1. AC-1: 2 injected JSONL fallback events among 100 native MPS steps
    rows = [json.dumps({"step": i, "device": "mps", "expected_device": "mps", "rss_mb": 4200, "step_ms": 18.0}) for i in range(1, 101)]
    rows[14] = json.dumps({"step": 15, "device": "cpu", "expected_device": "mps", "op": "aten::linalg_svd", "rss_mb": 4300, "step_ms": 120.0})
    rows[69] = json.dumps({"step": 70, "device": "cpu", "expected_device": "mps", "op": "aten::scatter_reduce", "cpu_fallback": True, "rss_mb": 4350, "step_ms": 140.0})
    rc, d, dt = run_cli("\n".join(rows))
    check(
        "AC-1: detects 2 JSONL MPS->CPU fallback events with operator names & step indices",
        rc == 2 and d["fallback_count"] == 2 and "aten::linalg_svd" in d["fallback_operators"] and "aten::scatter_reduce" in d["fallback_operators"] and d["fallback_samples"][0]["step"] == 15 and d["fallback_samples"][1]["step"] == 70,
        f"rc={rc} d={d}",
    )

    # 2. AC-1 (stderr mode): detects raw PyTorch fallback warnings
    stderr_log = (
        "UserWarning: The operator 'aten::nonzero' is not currently implemented for the MPS device and is falling back to CPU.\n"
        "INFO step 20 reward=12.4\n"
        "MPS backend fallback to CPU for: aten::cumsum\n"
    )
    rc, d, _ = run_cli(stderr_log)
    check(
        "AC-1 (stderr): detects raw PyTorch MPS fallback stderr warnings",
        rc == 2 and d["fallback_count"] == 2 and "aten::nonzero" in d["fallback_operators"] and "aten::cumsum" in d["fallback_operators"],
        f"rc={rc} ops={d['fallback_operators']}",
    )

    # 3. AC-2: critical pre-OOM alert at >=90% of 16 GB ceiling (14.8 GB = 15155 MB)
    mem_rows = [json.dumps({"step": i, "device": "mps", "rss_mb": 9000 + i * 320, "step_ms": 20.0}) for i in range(1, 21)]
    rc, d, _ = run_cli("\n".join(mem_rows))
    check(
        "AC-2 (critical): alerts critical at >=90% of 16 GB unified memory ceiling",
        rc == 2 and d["memory_status"] == "critical" and d["peak_pct"] >= 92.0 and d["memory_slope_mb_per_step"] > 300.0,
        f"rc={rc} status={d['memory_status']} pct={d['peak_pct']}",
    )

    # 4. AC-2 (warning vs healthy): 84% warns (exit 1), 65% ok (exit 0)
    rc_w, dw, _ = run_cli(json.dumps({"step": 1, "device": "mps", "rss_gb": 13.5, "step_ms": 15.0}))
    rc_ok, dok, _ = run_cli(json.dumps({"step": 1, "device": "mps", "rss_gb": 10.4, "step_ms": 15.0}))
    check(
        "AC-2 (thresholds): 84% warns (exit 1) and 65% passes cleanly (exit 0)",
        rc_w == 1 and dw["memory_status"] == "warning" and rc_ok == 0 and dok["memory_status"] == "ok",
        f"w=({rc_w},{dw['memory_status']}) ok=({rc_ok},{dok['memory_status']})",
    )

    # 5. AC-3: sustained step-time slowdown (20 ms -> 38 ms) detected
    slow_rows = [json.dumps({"step": i, "device": "mps", "rss_mb": 4000, "step_ms": 20.0 if i <= 20 else 38.0}) for i in range(1, 41)]
    rc, d, _ = run_cli("\n".join(slow_rows))
    check(
        "AC-3 (sustained throttle): detects 1.9x trailing median slowdown",
        rc == 1 and d["throttle_detected"] is True and d["step_time_ratio"] >= 1.8,
        f"rc={rc} ratio={d['step_time_ratio']}",
    )

    # 6. AC-3 (spike resistance): isolated single-step GC spike does NOT trigger false throttle
    spike_rows = [json.dumps({"step": i, "device": "mps", "rss_mb": 4000, "step_ms": 250.0 if i == 35 else 20.0}) for i in range(1, 41)]
    rc, d, _ = run_cli("\n".join(spike_rows))
    check(
        "AC-3 (edge: GC spike resistance): isolated 250 ms outlier produces zero false throttle",
        rc == 0 and d["throttle_detected"] is False and d["step_time_ratio"] == 1.0,
        f"rc={rc} ratio={d['step_time_ratio']}",
    )

    # 7. Edge: empty input does not crash and returns healthy 0
    rc, d, _ = run_cli("")
    check("Edge: empty trace returns exit 0 with 0 events", rc == 0 and d["parsed_events"] == 0, f"rc={rc}")

    # 8. Failure mode: malformed/truncated JSONL mixed with valid events stays resilient
    broken = '{"step":1,"device":"mps","rss_mb":5000}\n{broken json\n[1,2,3]\n{"step":2,"device":"cpu","expected_device":"mps","op":"aten::sort"}\n'
    rc, d, _ = run_cli(broken)
    check(
        "Failure mode: survives truncated/malformed JSONL and still catches fallback",
        rc == 2 and d["malformed_lines"] == 2 and d["fallback_count"] == 1,
        f"rc={rc} malformed={d['malformed_lines']} fb={d['fallback_count']}",
    )

    # 9. Reproducibility: two independent runs on file produce byte-identical JSON
    with tempfile.NamedTemporaryFile("w", suffix=".jsonl", delete=False) as tf:
        tf.write("\n".join(rows))
        tpath = tf.name
    try:
        out1 = subprocess.run([sys.executable, SCRIPT, tpath, "--json"], text=True, capture_output=True).stdout
        out2 = subprocess.run([sys.executable, SCRIPT, tpath, "--json"], text=True, capture_output=True).stdout
        check("Reproducibility: byte-identical JSON across independent runs", out1 == out2 and len(out1) > 100)
    finally:
        os.unlink(tpath)

    # 10. Stress performance: 25,000-step trace executes fast in streaming memory
    big = "\n".join(
        json.dumps({"step": i, "device": "mps", "rss_mb": 6000 + (i % 500), "step_ms": 14.5})
        for i in range(1, 25001)
    )
    t0 = time.perf_counter()
    rc, d, _ = run_cli(big)
    big_ms = (time.perf_counter() - t0) * 1000.0
    check(
        f"Stress (25,000 events): completed in {big_ms:.1f} ms with 0 errors",
        rc == 0 and d["parsed_events"] == 25000 and big_ms < 2000.0,
        f"rc={rc} ms={big_ms:.1f}",
    )

    # 11. Differential vs naive grep baseline on realistic combined failure trace
    # Trace has silent device='cpu' (no word 'fallback'!), 15.1 GB RSS, and 2.1x thermal drift!
    subtle = "\n".join(
        [json.dumps({"step": i, "device": "mps", "expected_device": "mps", "rss_mb": 10000 + i * 130, "step_ms": 20.0 if i <= 20 else 42.0}) for i in range(1, 41)]
        + [json.dumps({"step": 41, "device": "cpu", "expected_device": "mps", "op": "aten::index_put", "rss_mb": 15400, "step_ms": 180.0})]
    )
    base = naive_grep_baseline(subtle)
    rc, d, sub_ms = run_cli(subtle)
    check(
        f"Improvement vs naive grep baseline: watchdog catches 3/3 failure modes in {sub_ms:.1f} ms (baseline catches 0/3)",
        base["fallback_hits"] == 0 and not base["memory_alert"] and not base["throttle_detected"]
        and d["fallback_count"] == 1 and d["memory_status"] == "critical" and d["throttle_detected"] is True,
        f"base={base} d={d}",
    )

    # 12. Measure child RSS honestly via macOS getrusage(RUSAGE_CHILDREN)
    ru = resource.getrusage(resource.RUSAGE_CHILDREN)
    rss_kb = ru.ru_maxrss // 1024  # macOS ru_maxrss is in bytes!
    check(
        f"Memory ceiling fit for 16 GB Apple Silicon: child peak RSS = {rss_kb} KB ({rss_kb/1024:.2f} MB < 64 MB)",
        rss_kb < 65536,
        f"rss_kb={rss_kb}",
    )

    print(f"\nDemo 1 Independent Verification Summary: {passed}/{total} passed | child peak RSS={rss_kb/1024:.2f} MB")
    return 0 if passed == total else 1


if __name__ == "__main__":
    raise SystemExit(main())
