#!/usr/bin/env python3
"""
Apple M4 MacBook Air Thermal & 16 GB Unified Memory Probe

Run this on a fanless base Apple M4 MacBook Air (16 GB) — or any Apple Silicon Mac —
to measure actual sustained thermal step-time drift, available memory headroom, and
ReapoLens CLI peak RSS without conflating active-cooled Mac mini results with fanless Air results.
"""

from __future__ import annotations

import argparse
import json
import math
import os
import resource
import statistics
import subprocess
import sys
import time


def sysctl(key: str) -> str:
    try:
        return subprocess.check_output(["/usr/sbin/sysctl", "-n", key], text=True).strip()
    except Exception:
        return "unknown"


def cpu_step_ms(iters: int = 120000) -> float:
    t0 = time.perf_counter()
    acc = 0.0
    for i in range(1, iters):
        acc += math.sin(i * 0.001) * math.cos(i * 0.002)
    _ = acc
    return (time.perf_counter() - t0) * 1000.0


def main() -> int:
    p = argparse.ArgumentParser(description="Measure sustained step-time drift & ReapoLens footprint on actual host Mac")
    p.add_argument("--duration-secs", type=int, default=10, help="Sustained workload duration in seconds (default 10; use 120+ on fanless M4 Air)")
    p.add_argument("--repolen-bin", default="repolen", help="Path or command name for repolen CLI")
    args = p.parse_args()

    model = sysctl("hw.model")
    chip = sysctl("machdep.cpu.brand_string")
    mem_gb = int(sysctl("hw.memsize") or "0") // (1024 ** 3)
    ncpu = int(sysctl("hw.ncpu") or "0")

    samples: list[float] = []
    t_end = time.perf_counter() + max(args.duration_secs, 2)
    while time.perf_counter() < t_end:
        samples.append(cpu_step_ms())

    w = max(3, len(samples) // 5)
    early_med = statistics.median(samples[:w])
    late_med = statistics.median(samples[-w:])
    drift_ratio = round(late_med / early_med, 3) if early_med > 0 else 1.0

    # Measure ReapoLens eval --workshop footprint on this exact machine
    t0 = time.perf_counter()
    proc = subprocess.run(["/usr/bin/time", "-l", args.repolen_bin, "eval", "--workshop", "--held-out"], text=True, capture_output=True, check=False)
    eval_ms = (time.perf_counter() - t0) * 1000.0
    max_rss_kb = 0
    for ln in proc.stderr.splitlines():
        if "maximum resident set size" in ln:
            tok = ln.strip().split()[0]
            if tok.isdigit():
                max_rss_kb = int(tok) // 1024
                break

    out = {
        "schema": "m4-hardware-probe/1",
        "hw_model": model,
        "chip": chip,
        "cores": ncpu,
        "unified_memory_gb": mem_gb,
        "is_macbook_air_hint": "Mac16,12" in model or "Mac16,13" in model or "Air" in model,
        "duration_secs": args.duration_secs,
        "step_samples": len(samples),
        "early_median_ms": round(early_med, 2),
        "late_median_ms": round(late_med, 2),
        "thermal_drift_ratio": drift_ratio,
        "repolen_eval_exit": proc.returncode,
        "repolen_eval_wall_ms": round(eval_ms, 1),
        "repolen_eval_peak_rss_mb": round(max_rss_kb / 1024.0, 2),
    }
    print(json.dumps(out, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
