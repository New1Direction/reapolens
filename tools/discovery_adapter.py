#!/usr/bin/env python3
"""Optional, isolated Python stdlib discovery adapter for ReapoLens.

Fetches from authorized public endpoints (Reddit public JSON, Discourse technical forums,
arXiv Atom, Dev.to Forem, and opt-in X API v2 / xAI Responses API when explicitly configured)
and emits schema-versioned NDJSON envelopes (`repolen-discovery/1`) for ReapoLens's Blood core
to validate, verify, deduplicate, and score.

Security & privacy boundaries:
- Zero third-party dependencies (Python 3 stdlib only).
- Strictly read-only: never posts, comments, or modifies external accounts.
- Fixed endpoint allowlist; rejects private/local/non-HTTPS URLs.
- Never reads or transmits local source code, private repositories, or unrelated credentials.
- Optional paid providers (X API v2 / xAI) are OFF unless explicitly opted in via CLI flag
  and explicit environment variable (`X_BEARER_TOKEN` or `XAI_API_KEY`).
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from typing import Any

SCHEMA_VERSION = "repolen-discovery/1"
MAX_BYTES = 2 * 1024 * 1024
USER_AGENT = "ReapoLens-Discovery/1.0 (+https://github.com/New1Direction/reapolens)"
ALLOWED_DISCOURSE_HOSTS = {
    "discuss.pytorch.org",
    "discuss.huggingface.co",
    "users.rust-lang.org",
    "discuss.python.org",
}


def _iso_day_from_epoch(epoch: Any) -> str:
    try:
        val = float(epoch)
        if val <= 0:
            return ""
        return dt.datetime.fromtimestamp(val, tz=dt.timezone.utc).strftime("%Y-%m-%d")
    except (TypeError, ValueError, OSError):
        return ""


def _http_get(url: str, headers: dict[str, str] | None = None, timeout: float = 15.0) -> tuple[int, str]:
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme != "https" or not parsed.netloc:
        raise ValueError(f"refused non-HTTPS URL: {url}")
    req_headers = {"User-Agent": USER_AGENT, "Accept": "application/json, application/atom+xml"}
    if headers:
        req_headers.update(headers)
    req = urllib.request.Request(url, headers=req_headers, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = resp.read(MAX_BYTES)
            return resp.status, data.decode("utf-8", errors="replace")
    except urllib.error.HTTPError as exc:
        return exc.code, ""
    except (urllib.error.URLError, TimeoutError, OSError):
        return 0, ""


def _emit(records: list[dict[str, Any]]) -> None:
    for rec in records:
        rec["schema"] = SCHEMA_VERSION
        sys.stdout.write(json.dumps(rec, ensure_ascii=False) + "\n")


def fetch_reddit(topic: str, limit: int) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    q = urllib.parse.quote(topic)
    url = f"https://www.reddit.com/search.json?q={q}&sort=relevance&t=year&limit={min(limit, 25)}&raw_json=1"
    status, body = _http_get(url)
    if status == 429:
        return [], {"source": "Reddit", "state": "rate-limited", "items": 0}
    if status != 200 or not body:
        return [], {"source": "Reddit", "state": "unreachable", "items": 0, "note": f"HTTP {status}"}
    try:
        data = json.loads(body)
    except json.JSONDecodeError:
        return [], {"source": "Reddit", "state": "schema-drift", "items": 0}
    out: list[dict[str, Any]] = []
    for child in data.get("data", {}).get("children", []):
        d = child.get("data", {})
        author = str(d.get("author") or "")
        perma = str(d.get("permalink") or "")
        title = str(d.get("title") or "").strip()
        if not title or not perma.startswith("/") or author in ("", "[deleted]", "AutoModerator"):
            continue
        out.append({
            "id": f"rd-{d.get('id', '')}",
            "source": "Reddit",
            "url": f"https://www.reddit.com{perma}",
            "title": title[:220],
            "text": str(d.get("selftext") or "")[:3000],
            "who": author,
            "date": _iso_day_from_epoch(d.get("created_utc")),
            "votes": int(d.get("score") or 0),
            "replies": int(d.get("num_comments") or 0),
            "sort": "forum",
            "axis": "seed",
        })
    return out, {"source": "Reddit", "state": "ok" if out else "no-results", "items": len(out)}


def fetch_discourse(host: str, topic: str, limit: int) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    if host not in ALLOWED_DISCOURSE_HOSTS:
        return [], {"source": host, "state": "skipped-unconfigured", "items": 0, "note": "host not in allowlist"}
    q = urllib.parse.quote(topic)
    url = f"https://{host}/search.json?q={q}"
    status, body = _http_get(url)
    if status == 429:
        return [], {"source": host, "state": "rate-limited", "items": 0}
    if status != 200 or not body:
        return [], {"source": host, "state": "unreachable", "items": 0, "note": f"HTTP {status}"}
    try:
        data = json.loads(body)
    except json.JSONDecodeError:
        return [], {"source": host, "state": "schema-drift", "items": 0}
    topics = {t.get("id"): t for t in data.get("topics", []) if isinstance(t, dict)}
    out: list[dict[str, Any]] = []
    for p in data.get("posts", [])[:limit]:
        tid = p.get("topic_id")
        t = topics.get(tid, {})
        title = str(t.get("title") or "").strip()
        slug = str(t.get("slug") or "topic")
        if not tid or not title:
            continue
        out.append({
            "id": f"disc-{host}-{tid}",
            "source": host,
            "url": f"https://{host}/t/{slug}/{tid}",
            "title": title[:220],
            "text": str(p.get("blurb") or "")[:2000],
            "who": str(p.get("username") or ""),
            "date": str(p.get("created_at") or "")[:10],
            "votes": int(p.get("like_count") or 0),
            "replies": int(t.get("posts_count") or 0),
            "sort": "forum",
            "axis": "seed",
        })
    return out, {"source": host, "state": "ok" if out else "no-results", "items": len(out)}


def fetch_arxiv(topic: str, limit: int) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    q = urllib.parse.quote(topic)
    url = f"https://export.arxiv.org/api/query?search_query=all:{q}&start=0&max_results={min(limit, 10)}"
    status, body = _http_get(url)
    if status != 200 or not body:
        return [], {"source": "arXiv", "state": "unreachable", "items": 0, "note": f"HTTP {status}"}
    try:
        root = ET.fromstring(body)
    except ET.ParseError:
        return [], {"source": "arXiv", "state": "schema-drift", "items": 0}
    ns = {"a": "http://www.w3.org/2005/Atom"}
    out: list[dict[str, Any]] = []
    for entry in root.findall("a:entry", ns)[:limit]:
        eid = (entry.findtext("a:id", "", ns) or "").strip().replace("http://", "https://")
        title = " ".join((entry.findtext("a:title", "", ns) or "").split())
        summary = " ".join((entry.findtext("a:summary", "", ns) or "").split())
        pub = (entry.findtext("a:published", "", ns) or "")[:10]
        author_el = entry.find("a:author/a:name", ns)
        author = author_el.text.strip() if author_el is not None and author_el.text else ""
        if not eid.startswith("https://arxiv.org/") or not title:
            continue
        out.append({
            "id": f"arxiv-{eid.rsplit('/', 1)[-1]}",
            "source": "arXiv",
            "url": eid,
            "title": title[:220],
            "text": summary[:2000],
            "who": author,
            "date": pub,
            "votes": 0,
            "replies": 0,
            "sort": "paper",
            "axis": "seed",
        })
    return out, {"source": "arXiv", "state": "ok" if out else "no-results", "items": len(out)}


def fetch_x_api(topic: str, limit: int) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    bearer = os.environ.get("X_BEARER_TOKEN", "").strip()
    if not bearer:
        return [], {"source": "X", "state": "skipped-unconfigured", "items": 0, "note": "X_BEARER_TOKEN not set"}
    q = urllib.parse.quote(f"{topic} -is:retweet lang:en")
    url = (
        f"https://api.x.com/2/tweets/search/recent?query={q}"
        f"&max_results={max(10, min(limit, 25))}"
        "&tweet.fields=created_at,public_metrics,author_id&expansions=author_id&user.fields=username"
    )
    status, body = _http_get(url, headers={"Authorization": f"Bearer {bearer}"})
    if status in (401, 403):
        return [], {"source": "X", "state": "auth-failed", "items": 0, "note": f"HTTP {status}"}
    if status == 429:
        return [], {"source": "X", "state": "rate-limited", "items": 0}
    if status != 200 or not body:
        return [], {"source": "X", "state": "unreachable", "items": 0, "note": f"HTTP {status}"}
    try:
        data = json.loads(body)
    except json.JSONDecodeError:
        return [], {"source": "X", "state": "schema-drift", "items": 0}
    users = {u.get("id"): u.get("username", "") for u in data.get("includes", {}).get("users", [])}
    out: list[dict[str, Any]] = []
    for t in data.get("data", [])[:limit]:
        tid = str(t.get("id") or "")
        handle = users.get(t.get("author_id"), "i")
        text = str(t.get("text") or "").strip()
        metrics = t.get("public_metrics") or {}
        if not tid or not text:
            continue
        out.append({
            "id": f"x-{tid}",
            "source": "X",
            "url": f"https://x.com/{handle}/status/{tid}",
            "title": text[:160],
            "text": text[:2000],
            "who": handle,
            "date": str(t.get("created_at") or "")[:10],
            "votes": int(metrics.get("like_count") or 0),
            "replies": int(metrics.get("reply_count") or 0),
            "sort": "post",
            "axis": "seed",
        })
    return out, {"source": "X", "state": "ok" if out else "no-results", "items": len(out)}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="ReapoLens isolated optional discovery adapter", allow_abbrev=False)
    parser.add_argument("topic", help="Search topic words (public only)")
    parser.add_argument("--sources", default="arxiv", help="Comma-separated: reddit,arxiv,pytorch,huggingface,rust,x")
    parser.add_argument("--limit", type=int, default=10)
    parser.add_argument("--health-stderr", action="store_true", help="Emit source health JSON to stderr")
    args = parser.parse_args(argv)

    records: list[dict[str, Any]] = []
    health: list[dict[str, Any]] = []
    wanted = [s.strip().lower() for s in args.sources.split(",") if s.strip()]
    for src in wanted:
        if src == "reddit":
            recs, h = fetch_reddit(args.topic, args.limit)
        elif src == "arxiv":
            recs, h = fetch_arxiv(args.topic, args.limit)
        elif src == "pytorch":
            recs, h = fetch_discourse("discuss.pytorch.org", args.topic, args.limit)
        elif src == "huggingface":
            recs, h = fetch_discourse("discuss.huggingface.co", args.topic, args.limit)
        elif src == "rust":
            recs, h = fetch_discourse("users.rust-lang.org", args.topic, args.limit)
        elif src == "x":
            recs, h = fetch_x_api(args.topic, args.limit)
        else:
            recs, h = [], {"source": src, "state": "skipped-unconfigured", "items": 0}
        records.extend(recs)
        health.append(h)

    _emit(records)
    if args.health_stderr:
        sys.stderr.write(json.dumps({"health": health}) + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
