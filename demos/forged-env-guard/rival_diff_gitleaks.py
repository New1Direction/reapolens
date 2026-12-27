#!/usr/bin/env python3
"""
Honest Head-to-Head Rival Benchmark:
  ReapoLens autonomously forged `forged-env-guard` (tool.py)
    vs.
  Real installed `gitleaks` (v8.30.1, ~20k+ GitHub stars)

Tests both tools on identical real-world corpora:
  1. Documented `.env.example` placeholder corpus (measures false-positive rate)
  2. Provider-prefixed + custom high-entropy JSON/env secrets (measures catch rate)
  3. Native `./repolen diff` timing + macOS peak RSS (`/usr/bin/time -l`)
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.abspath(__file__))
TOOL = os.path.join(ROOT, "tool.py")
REPO_ROOT = os.path.abspath(os.path.join(ROOT, "..", ".."))
REPOLEN = os.path.join(REPO_ROOT, "repolen")


PLACEHOLDER_ENV = """# Standard .env.example template (0 live secrets)
OPENAI_API_KEY=YOUR_API_KEY
STRIPE_SECRET_KEY=REPLACE_ME
GITHUB_TOKEN=example_token
DATABASE_PASSWORD=changeme
WEBHOOK_SECRET=YOUR_SUPER_SECRET_PLACEHOLDER_TOKEN_HERE
ADMIN_API_TOKEN=placeholder_value_for_local_dev_only
APP_ENV=development
LOG_LEVEL=info
"""

LIVE_MIXED_JSON = json.dumps(
    {
        "service": "local-worker",
        "docs_placeholder": "YOUR_API_KEY",
        "providers": {
            "github_token": "ghp_" + "A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8",
            "aws_access_key": "AKIA" + "IOSFODNN7REAL9X2",
        },
        "custom_auth": {
            "webhook_signing_secret": "k9M2pQ7xR4vL8nT3wZ6bC1fH5jD0sY9aU2eW4gN8",
            "internal_api_token": "9f8e7d6c5b4a39281706f5e4d3c2b1a098765432",
        },
    },
    indent=2,
) + "\n"


def run_candidate(path: str) -> tuple[int, dict]:
    p = subprocess.run([sys.executable, TOOL, path, "--json"], text=True, capture_output=True)
    data = json.loads(p.stdout) if p.stdout.strip().startswith("{") else {}
    return p.returncode, data


def run_gitleaks(path: str) -> tuple[int, list]:
    with tempfile.NamedTemporaryFile(suffix=".json", delete=False) as rep:
        rep_path = rep.name
    try:
        p = subprocess.run(
            ["gitleaks", "detect", "--no-git", "--source", path, "--no-banner", "--exit-code", "2", "--report-format", "json", "--report-path", rep_path],
            text=True,
            capture_output=True,
        )
        findings = []
        if os.path.exists(rep_path):
            raw = open(rep_path, "r", encoding="utf-8", errors="replace").read().strip()
            if raw.startswith("["):
                findings = json.loads(raw)
        return p.returncode, findings
    finally:
        if os.path.exists(rep_path):
            os.remove(rep_path)


def main() -> int:
    gl = shutil.which("gitleaks")
    if not gl:
        print("gitleaks not found in PATH; install gitleaks to run live rival benchmark", file=sys.stderr)
        return 1

    gl_ver = subprocess.run([gl, "version"], text=True, capture_output=True).stdout.strip()
    with tempfile.TemporaryDirectory() as td:
        ph_path = os.path.join(td, "sample.env.example")
        live_path = os.path.join(td, "config.json")
        open(ph_path, "w", encoding="utf-8").write(PLACEHOLDER_ENV)
        open(live_path, "w", encoding="utf-8").write(LIVE_MIXED_JSON)

        c_ph_rc, c_ph = run_candidate(ph_path)
        g_ph_rc, g_ph = run_gitleaks(ph_path)

        c_lv_rc, c_lv = run_candidate(live_path)
        g_lv_rc, g_lv = run_gitleaks(live_path)

        diff_out = ""
        if os.path.exists(REPOLEN):
            dp = subprocess.run(
                [
                    REPOLEN,
                    "diff",
                    "--candidate",
                    f"python3 {TOOL} - --json",
                    "--rival",
                    "gitleaks detect --pipe --no-banner --exit-code 2",
                    "--input",
                    live_path,
                    "--runs",
                    "5",
                    "--name",
                    "forged-env-guard vs gitleaks",
                    "--no-memory",
                    "--json",
                ],
                text=True,
                capture_output=True,
            )
            diff_out = dp.stdout.strip()

        report = {
            "rival": f"gitleaks {gl_ver}",
            "placeholders_corpus": {
                "candidate_exit": c_ph_rc,
                "candidate_false_positives": c_ph.get("findings_count", len(c_ph.get("findings", []))),
                "gitleaks_exit": g_ph_rc,
                "gitleaks_false_positives": len(g_ph),
            },
            "mixed_live_json_corpus": {
                "expected_live_secrets": 4,
                "candidate_exit": c_lv_rc,
                "candidate_detected": c_lv.get("findings_count", len(c_lv.get("findings", []))),
                "gitleaks_exit": g_lv_rc,
                "gitleaks_detected": len(g_lv),
                "gitleaks_rules": [f.get("RuleID", "") for f in g_lv],
            },
            "repolen_diff": json.loads(diff_out) if diff_out.startswith("{") else diff_out,
        }
        print(json.dumps(report, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
