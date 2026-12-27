#!/usr/bin/env python3
"""
Apple Silicon Local RL Watchdog (ReapoLens Invention Demo 1)

Zero-server, offline, single-pass CLI that analyzes PyTorch MPS / RL training
traces (JSONL) or raw stderr logs to detect:
  1. Silent MPS -> CPU fallback events (operator name + step index).
  2. Unified memory pressure against the Apple Silicon ceiling (warn >=80%, critical >=90%).
  3. Sustained step-time throttling drift (rolling median ratio vs baseline, resistant to
     single-step GC outliers).

Exit codes:
  0 = healthy (no fallback events, memory <80%, no sustained throttling)
  1 = warning (memory 80-89% or sustained throttling without fallback/critical OOM)
  2 = critical (any silent MPS->CPU fallback event or memory >=90% ceiling)
"""

from __future__ import annotations

import argparse
from collections import deque
import json
import re
import statistics
import sys
from typing import Any, Iterable

PYTORCH_FALLBACK_RE = re.compile(
    r"(?:operator\s+['\"](?P<op1>[^'\"]+)['\"].*?(?:not currently implemented for the MPS device|falling back to CPU))"
    r"|(?:MPS(?:\s+backend)?\s+fallback(?:\s+to\s+CPU)?\s*(?:for\s*:?|:)\s*(?P<op2>[A-Za-z0-9_.:-]+))",
    re.IGNORECASE,
)


def analyze_lines(
    lines: Iterable[str],
    mem_limit_gb: float = 16.0,
    warn_pct: float = 80.0,
    crit_pct: float = 90.0,
    throttle_ratio: float = 1.5,
    window: int = 10,
) -> dict[str, Any]:
    if mem_limit_gb <= 0:
        raise ValueError("mem_limit_gb must be positive")
    if window < 3:
        window = 3

    total_lines = 0
    parsed_events = 0
    malformed_lines = 0
    step_counter = 0

    fallbacks: list[dict[str, Any]] = []
    op_counts: dict[str, int] = {}

    peak_rss_mb = 0.0
    peak_rss_step = 0
    rss_samples: list[tuple[int, float]] = []

    baseline_steps: list[float] = []
    trailing_steps: deque[float] = deque(maxlen=window)
    all_step_count = 0

    for raw in lines:
        total_lines += 1
        line = raw.strip()
        if not line:
            continue

        if line.startswith("{"):
            try:
                ev = json.loads(line)
                if not isinstance(ev, dict):
                    malformed_lines += 1
                    continue
            except json.JSONDecodeError:
                malformed_lines += 1
                continue

            parsed_events += 1
            step = ev.get("step")
            if isinstance(step, (int, float)) and not isinstance(step, bool):
                step_num = int(step)
                step_counter = max(step_counter, step_num)
            else:
                step_counter += 1
                step_num = step_counter

            # 1. Detect explicit or inferred MPS -> CPU fallback
            device = str(ev.get("device", "")).lower()
            expected_device = str(ev.get("expected_device", "")).lower()
            is_fb = bool(ev.get("cpu_fallback", False)) or (
                expected_device == "mps" and device == "cpu"
            )
            if is_fb:
                op = str(ev.get("op") or ev.get("operator") or "unknown_op")
                op_counts[op] = op_counts.get(op, 0) + 1
                if len(fallbacks) < 50:
                    fallbacks.append({"step": step_num, "op": op, "source": "jsonl"})

            # 2. Track unified memory RSS (accepts rss_mb or rss_bytes or rss_gb)
            rss_mb = None
            if isinstance(ev.get("rss_mb"), (int, float)):
                rss_mb = float(ev["rss_mb"])
            elif isinstance(ev.get("rss_gb"), (int, float)):
                rss_mb = float(ev["rss_gb"]) * 1024.0
            elif isinstance(ev.get("rss_bytes"), (int, float)):
                rss_mb = float(ev["rss_bytes"]) / (1024.0 * 1024.0)

            if rss_mb is not None and rss_mb >= 0:
                if rss_mb > peak_rss_mb:
                    peak_rss_mb = rss_mb
                    peak_rss_step = step_num
                if len(rss_samples) < 2000:
                    rss_samples.append((step_num, rss_mb))

            # 3. Track step duration for sustained throttling detection
            step_ms = ev.get("step_ms")
            if isinstance(step_ms, (int, float)) and not isinstance(step_ms, bool) and step_ms > 0:
                all_step_count += 1
                val = float(step_ms)
                if len(baseline_steps) < window:
                    baseline_steps.append(val)
                trailing_steps.append(val)
        else:
            # Scan raw PyTorch stderr warning lines for silent MPS fallback notices
            m = PYTORCH_FALLBACK_RE.search(line)
            if m:
                parsed_events += 1
                step_counter += 1
                op = m.group("op1") or m.group("op2") or "unknown_op"
                op_counts[op] = op_counts.get(op, 0) + 1
                if len(fallbacks) < 50:
                    fallbacks.append({"step": step_counter, "op": op, "source": "stderr"})
            else:
                malformed_lines += 1

    # Memory ceiling evaluation
    limit_mb = mem_limit_gb * 1024.0
    peak_pct = round((peak_rss_mb / limit_mb) * 100.0, 2) if limit_mb > 0 else 0.0
    if peak_pct >= crit_pct:
        mem_status = "critical"
    elif peak_pct >= warn_pct:
        mem_status = "warning"
    else:
        mem_status = "ok"

    # Memory creep slope (MB per step across first vs last sample)
    mem_slope_mb_per_step = 0.0
    if len(rss_samples) >= 2:
        s0, m0 = rss_samples[0]
        s1, m1 = rss_samples[-1]
        if s1 > s0:
            mem_slope_mb_per_step = round((m1 - m0) / float(s1 - s0), 4)

    # Sustained step-time throttling (median of trailing window vs baseline median)
    baseline_med = round(statistics.median(baseline_steps), 3) if baseline_steps else 0.0
    trailing_med = round(statistics.median(trailing_steps), 3) if trailing_steps else 0.0
    ratio = (
        round(trailing_med / baseline_med, 3)
        if all_step_count >= window * 2 and baseline_med > 0
        else 1.0
    )
    throttle_detected = all_step_count >= window * 2 and ratio >= throttle_ratio

    fallback_count = sum(op_counts.values())
    recommendations: list[str] = []
    if fallback_count > 0:
        top_ops = ", ".join(
            f"{k}({v})" for k, v in sorted(op_counts.items(), key=lambda kv: (-kv[1], kv[0]))[:5]
        )
        recommendations.append(
            f"Replace or isolate CPU-fallback MPS operators [{top_ops}] or unset PYTORCH_ENABLE_MPS_FALLBACK to fail fast."
        )
    if mem_status == "critical":
        recommendations.append(
            f"Pre-OOM circuit breaker triggered: peak RSS {peak_rss_mb:.1f} MB ({peak_pct:.1f}% of {mem_limit_gb:.1f} GB ceiling). Reduce rollout batch size / replay buffer capacity and call torch.mps.empty_cache()."
        )
    elif mem_status == "warning":
        recommendations.append(
            f"Unified memory approaching ceiling ({peak_pct:.1f}% of {mem_limit_gb:.1f} GB). Trim replay buffer or enable gradient checkpointing."
        )
    if throttle_detected:
        recommendations.append(
            f"Sustained step-time slowdown detected ({baseline_med:.2f} ms -> {trailing_med:.2f} ms, {ratio:.2f}x). Check fanless thermal throttling or background unified memory swap."
        )

    severity = "ok"
    exit_code = 0
    if fallback_count > 0 or mem_status == "critical":
        severity = "critical"
        exit_code = 2
    elif mem_status == "warning" or throttle_detected:
        severity = "warning"
        exit_code = 1

    return {
        "schema": "mps-rl-watchdog/1",
        "severity": severity,
        "exit_code": exit_code,
        "total_lines": total_lines,
        "parsed_events": parsed_events,
        "malformed_lines": malformed_lines,
        "fallback_count": fallback_count,
        "fallback_operators": dict(sorted(op_counts.items())),
        "fallback_samples": fallbacks,
        "memory_limit_gb": mem_limit_gb,
        "peak_rss_mb": round(peak_rss_mb, 2),
        "peak_rss_step": peak_rss_step,
        "peak_pct": peak_pct,
        "memory_status": mem_status,
        "memory_slope_mb_per_step": mem_slope_mb_per_step,
        "step_samples": all_step_count,
        "baseline_step_ms": baseline_med,
        "trailing_step_ms": trailing_med,
        "step_time_ratio": ratio,
        "throttle_detected": throttle_detected,
        "recommendations": recommendations,
    }


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description="Offline Apple Silicon PyTorch MPS RL Watchdog")
    p.add_argument("trace", nargs="?", default="-", help="Path to JSONL trace or stderr log ('-' for stdin)")
    p.add_argument("--mem-limit-gb", type=float, default=16.0, help="Host unified memory ceiling in GB (default: 16)")
    p.add_argument("--throttle-ratio", type=float, default=1.5, help="Sustained median slowdown threshold (default: 1.5)")
    p.add_argument("--window", type=int, default=10, help="Rolling median window size (default: 10)")
    p.add_argument("--json", action="store_true", help="Emit JSON output")
    args = p.parse_args(argv)

    if args.trace == "-":
        res = analyze_lines(sys.stdin, args.mem_limit_gb, 80.0, 90.0, args.throttle_ratio, args.window)
    else:
        with open(args.trace, "r", encoding="utf-8", errors="replace") as fh:
            res = analyze_lines(fh, args.mem_limit_gb, 80.0, 90.0, args.throttle_ratio, args.window)

    if args.json:
        print(json.dumps(res, indent=2, sort_keys=True))
    else:
        print(
            f"MPS RL Watchdog [{res['severity'].upper()}] | fallbacks={res['fallback_count']} | "
            f"peak_rss={res['peak_rss_mb']} MB ({res['peak_pct']}% of {res['memory_limit_gb']} GB, {res['memory_status']}) | "
            f"step_ms={res['baseline_step_ms']}->{res['trailing_step_ms']} ({res['step_time_ratio']}x, throttle={res['throttle_detected']})"
        )
        for rec in res["recommendations"]:
            print(f"  - {rec}")
    return int(res["exit_code"])


if __name__ == "__main__":
    raise SystemExit(main())
