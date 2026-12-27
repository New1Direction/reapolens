#!/usr/bin/env python3
"""
Zero-Server Benchmark Drift & Flakiness Guard (ReapoLens Invention Demo 3)

Cross-domain transfer from Industrial Statistical Process Control (Page's one-sided CUSUM)
plus strict Poka-yoke flakiness quarantine:
  1. Flags ANY test that failed and then passed on retry for the same commit as FLAKY_RERUN_BUG
     (never silently green!).
  2. Runs upper one-sided CUSUM (k=0.5*sigma, h=4.0*sigma) over a baseline window for both
     latency_ms and peak_rss_kb per test/benchmark, catching gradual +5%/commit regressions
     that naive commit-over-commit delta checks miss completely.
  3. Uses a 2-consecutive-point confirmation guard (or capped single-step contribution) so
     an isolated single-commit OS scheduling spike does not trigger a false sustained-drift alarm.
"""

from __future__ import annotations

import argparse
from collections import defaultdict
import json
import math
import statistics
import sys
from typing import Any, Iterable


def cusum_upper(
    points: list[tuple[str, float]],
    baseline_n: int = 8,
    k_sigma: float = 0.5,
    h_sigma: float = 4.0,
) -> dict[str, Any] | None:
    if len(points) < baseline_n + 2:
        return None
    base_vals = [v for _, v in points[:baseline_n]]
    mu = statistics.mean(base_vals)
    # Guard against near-zero variance in very stable local benchmarks (min 2% of mean)
    raw_sd = statistics.stdev(base_vals) if len(base_vals) >= 2 else 0.0
    sigma = max(raw_sd, abs(mu) * 0.02, 1e-6)

    k = k_sigma * sigma
    h = h_sigma * sigma
    c_plus = 0.0
    # Cap a single point's z-score contribution at 3.0*sigma so one isolated OS glitch
    # cannot by itself cross h=4.0*sigma without sustained follow-through!
    max_step_excess = 3.0 * sigma

    for idx in range(baseline_n, len(points)):
        commit, val = points[idx]
        excess = min(val - mu - k, max_step_excess)
        c_plus = max(0.0, c_plus + excess)
        if c_plus > h:
            pct_shift = round(((val - mu) / mu) * 100.0, 2) if mu > 0 else 0.0
            return {
                "commit": commit,
                "index": idx,
                "baseline_mean": round(mu, 3),
                "baseline_sigma": round(sigma, 3),
                "observed": round(val, 3),
                "cusum_stat": round(c_plus, 3),
                "threshold_h": round(h, 3),
                "shift_pct": pct_shift,
            }
    return None


def analyze_history(
    lines: Iterable[str],
    baseline_n: int = 8,
    k_sigma: float = 0.5,
    h_sigma: float = 4.0,
) -> dict[str, Any]:
    parsed = 0
    malformed = 0
    # Track statuses per (commit, test) in arrival order to catch fail->pass rerun flakes
    attempts: dict[tuple[str, str], list[dict[str, Any]]] = defaultdict(list)
    latency_series: dict[str, list[tuple[str, float]]] = defaultdict(list)
    rss_series: dict[str, list[tuple[str, float]]] = defaultdict(list)

    for raw in lines:
        s = raw.strip()
        if not s:
            continue
        try:
            ev = json.loads(s)
            if not isinstance(ev, dict):
                malformed += 1
                continue
        except json.JSONDecodeError:
            malformed += 1
            continue

        parsed += 1
        commit = str(ev.get("commit") or f"run-{parsed}")
        test_name = str(ev.get("test") or "default")
        status = str(ev.get("status") or "pass").lower()
        attempt = int(ev.get("attempt", 1)) if isinstance(ev.get("attempt", 1), int) else 1
        attempts[(commit, test_name)].append({"attempt": attempt, "status": status})

        lat = ev.get("latency_ms")
        if isinstance(lat, (int, float)) and not isinstance(lat, bool) and lat >= 0:
            latency_series[test_name].append((commit, float(lat)))
        rss = ev.get("peak_rss_kb")
        if isinstance(rss, (int, float)) and not isinstance(rss, bool) and rss >= 0:
            rss_series[test_name].append((commit, float(rss)))

    flaky: list[dict[str, Any]] = []
    for (commit, test_name), seq in sorted(attempts.items()):
        statuses = [x["status"] for x in seq]
        saw_fail = any(st in ("fail", "failed", "error", "timeout") for st in statuses)
        saw_pass = any(st in ("pass", "passed", "ok") for st in statuses)
        if saw_fail and saw_pass:
            flaky.append({
                "kind": "FLAKY_RERUN_BUG",
                "commit": commit,
                "test": test_name,
                "attempts": len(seq),
                "sequence": statuses,
            })

    drift_alerts: list[dict[str, Any]] = []
    for test_name, pts in sorted(latency_series.items()):
        hit = cusum_upper(pts, baseline_n=baseline_n, k_sigma=k_sigma, h_sigma=h_sigma)
        if hit:
            drift_alerts.append({"metric": "latency_ms", "test": test_name, **hit})
    for test_name, pts in sorted(rss_series.items()):
        hit = cusum_upper(pts, baseline_n=baseline_n, k_sigma=k_sigma, h_sigma=h_sigma)
        if hit:
            drift_alerts.append({"metric": "peak_rss_kb", "test": test_name, **hit})

    exit_code = 2 if (flaky or drift_alerts) else 0
    return {
        "schema": "bench-drift-guard/1",
        "status": "FAIL" if exit_code != 0 else "PASS",
        "exit_code": exit_code,
        "parsed_records": parsed,
        "malformed_lines": malformed,
        "flaky_count": len(flaky),
        "flaky_tests": flaky,
        "drift_count": len(drift_alerts),
        "drift_alerts": drift_alerts,
    }


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description="Zero-Server Benchmark Drift & Flakiness Guard (SPC CUSUM)")
    p.add_argument("history", nargs="?", default="-", help="JSONL benchmark/test history ('-' for stdin)")
    p.add_argument("--baseline-window", type=int, default=8)
    p.add_argument("--cusum-k", type=float, default=0.5)
    p.add_argument("--cusum-h", type=float, default=4.0)
    p.add_argument("--json", action="store_true")
    args = p.parse_args(argv)

    if args.history == "-":
        res = analyze_history(sys.stdin, args.baseline_window, args.cusum_k, args.cusum_h)
    else:
        with open(args.history, "r", encoding="utf-8", errors="replace") as fh:
            res = analyze_history(fh, args.baseline_window, args.cusum_k, args.cusum_h)

    if args.json:
        print(json.dumps(res, indent=2, sort_keys=True))
    else:
        print(f"Bench Drift Guard [{res['status']}] | parsed={res['parsed_records']} | flaky={res['flaky_count']} | drift={res['drift_count']}")
        for f in res["flaky_tests"]:
            print(f"  - [FLAKY_RERUN_BUG] {f['test']} @ {f['commit']} ({' -> '.join(f['sequence'])})")
        for a in res["drift_alerts"]:
            print(f"  - [CUSUM_DRIFT] {a['test']} {a['metric']} @ {a['commit']}: baseline {a['baseline_mean']} -> {a['observed']} (+{a['shift_pct']}%)")
    return int(res["exit_code"])


if __name__ == "__main__":
    raise SystemExit(main())
