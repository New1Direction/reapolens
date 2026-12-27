#!/usr/bin/env python3
"""Offline env secret and placeholder leak guard.

Usage: python3 leak_guard.py <file-or-dash> --json

Exit codes: 0 = clean, 2 = live secret(s) found, 1 = usage or read error.
Secret values are never printed; only the first 4 characters plus '***'.
"""
import argparse
import io
import json
import math
import os
import re
import sys
from collections import Counter

CHUNK = 256 * 1024      # max characters read at once, bounds memory on minified files
CUT_WINDOW = 64 * 1024  # how far back to look for a safe split in an overlong line
MIN_LEN = 20
MIN_ENTROPY = 3.6
MAX_KEY = 200
MAX_DEPTH = 10000

PROVIDER = re.compile(
    r"(?<![A-Za-z0-9])(?:"
    r"(?P<openai_style_key>sk-[A-Za-z0-9_\-]{12,})"
    r"|(?P<stripe_key>(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,})"
    r"|(?P<github_token>gh[pousr]_[A-Za-z0-9]{16,})"
    r"|(?P<github_pat>github_pat_[A-Za-z0-9_]{20,})"
    r"|(?P<aws_access_key>(?:AKIA|ASIA)[A-Z0-9]{12,})"
    r"|(?P<slack_token>xox[abeprs]-[A-Za-z0-9\-]{10,})"
    r"|(?P<google_api_key>AIza[A-Za-z0-9_\-]{30,})"
    r"|(?P<gitlab_token>glpat-[A-Za-z0-9_\-]{16,})"
    r"|(?P<npm_token>npm_[A-Za-z0-9]{30,})"
    r"|(?P<huggingface_token>hf_[A-Za-z0-9]{30,})"
    r")"
    r"|(?P<private_key>-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?-----)"
)
PREFIX = re.compile(
    r"sk-|[sr]k_(?:live|test)_|gh[pousr]_|github_pat_|AKIA|ASIA"
    r"|xox[abeprs]-|AIza|glpat-|npm_|hf_"
)
KEBAB_WORDS = re.compile(r"[a-z]+(?:-[a-z]+){2,}")

# Matched at the start of a word segment only, so a marker buried inside a
# token (AKIAIOSFODNN7EXAMPLEKEY9) does not exempt it.
MARKER = re.compile(
    r"changeme|change|replaceme|replace|placeholder|example|sample|dummy"
    r"|your|fake|insert|enter|todo|redacted|here|x{3,}|\*{3,}"
)
REFERENCE = re.compile(
    r"\$\{[^}]*\}|\$\([^)]*\)|\$[A-Za-z_]\w*|\{\{[^}]*\}\}|%\w+%|<[^<>]*>"
)
SEGMENT_SPLIT = re.compile(r"[^a-z0-9*]+")

SENSITIVE = re.compile(
    r"secret|token|passw|passphrase|pwd|cred|auth(?!or(?!i))|private"
    r"|signing|encrypt|key(?![a-z]{3,})",
    re.I,
)
PUBLIC_KEY = re.compile(r"public[_\-]?key", re.I)
FILE_PATH = re.compile(r"(?:~|\.\.?)?(?:/[A-Za-z0-9_.\-]+)+\.[A-Za-z]{2,5}")
HEX = re.compile(r"[0-9a-fA-F]{32,}")
AUTH_SCHEME = re.compile(r"(?:bearer|basic|token)\s+", re.I)

ENV_LINE = re.compile(
    r"\s*(?:(?:#+|;+|//|-)\s*)?(?:(?:export|set|const|let|var)\s+)?"
    r"([A-Za-z_][\w.\-]*)\s*[=:]\s*(.*)",
    re.S,
)
NEAR_KEY = re.compile(r"([\w.\-]+)[\"']?\s*[=:]\s*[\"']?$")
JSON_TOKEN = re.compile(r'"[^"\\]*(?:\\.[^"\\]*)*"?|[{}\[\]:,]', re.S)


def redact(value):
    return value[:4] + "***"


def clean_key(key):
    """Remove provider tokens from a key name so that it is safe to print."""
    return PROVIDER.sub(lambda m: redact(m.group()), key)


def entropy(text):
    total = len(text)
    if not total:
        return 0.0
    counts = sorted(Counter(text).values())
    return -sum(c / total * math.log2(c / total) for c in counts)


def looks_random(segment):
    return (
        len(segment) >= 10
        and any(c.isdigit() for c in segment)
        and any(c.isalpha() for c in segment)
        and entropy(segment) >= 2.8
    )


def is_placeholder(value):
    """True for explicit template values; random-looking parts override markers."""
    low = value.strip().lower()
    if len(set(low)) <= 3 or REFERENCE.fullmatch(low):
        return True
    hit = False
    for segment in SEGMENT_SPLIT.split(low):
        marker = MARKER.match(segment)
        if marker:
            hit = True
            segment = segment[marker.end():]
        if looks_random(segment):
            return False
    return hit


def provider_hits(text):
    """Yield (rule, token, start) for each live provider token in text."""
    for match in PROVIDER.finditer(text):
        rule, token = match.lastgroup, match.group()
        if rule == "private_key":
            tail = text[match.end():match.end() + 80]
            tail = tail.replace("\\n", " ").replace("\\r", " ").strip()
            if tail.startswith("..."):
                continue
            if re.search(r"\w", tail) and is_placeholder(tail):
                continue
        else:
            body = token[PREFIX.match(token).end():]
            if is_placeholder(body):
                continue
            if rule == "openai_style_key" and KEBAB_WORDS.fullmatch(body):
                continue
        yield rule, token, match.start()


def is_entropy_secret(key, value):
    if len(value) < MIN_LEN or not SENSITIVE.search(key):
        return False
    if PUBLIC_KEY.search(key) or any(c.isspace() for c in value):
        return False
    if "://" in value or FILE_PATH.fullmatch(value) or is_placeholder(value):
        return False
    # Hex tops out at 4 bits/char, so random 32-char digests often fall
    # just below the general threshold.
    threshold = 3.0 if HEX.fullmatch(value) else MIN_ENTROPY
    return entropy(value) >= threshold


class JsonState:
    """Tolerant JSON lexer state that persists across lines."""

    def __init__(self):
        self.stack = []  # (is_array, path)
        self.pending = ""
        self.after_colon = False

    def feed(self, text, emit):
        for match in JSON_TOKEN.finditer(text):
            token = match.group()
            first = token[0]
            if first == '"':
                self._string(token, emit)
            elif first == ":":
                self.after_colon = True
            elif first == ",":
                self.after_colon = False
            elif first in "{[":
                base = self.stack[-1][1] if self.stack else ""
                path = self.pending if self.after_colon else base
                if len(self.stack) < MAX_DEPTH:
                    self.stack.append((first == "[", path))
                self.after_colon = False
            else:
                if self.stack:
                    self.stack.pop()
                self.after_colon = False

    def _string(self, token, emit):
        text = token[1:]
        if text.endswith('"'):
            text = text[:-1]
        if "\\" in text:
            try:
                text = json.loads('"' + text + '"', strict=False)
            except ValueError:
                pass
        in_array, base = self.stack[-1] if self.stack else (False, "")
        if self.after_colon:
            emit(self.pending, text)
            self.after_colon = False
        elif in_array:
            emit(base, text)
        else:
            name = clean_key(text)
            self.pending = (base + "." + name if base else name)[-MAX_KEY:]


def env_value(raw):
    """Extract the value from the right-hand side of an assignment."""
    raw = raw.strip()
    if raw[:1] in ("'", '"', "`"):
        quote = raw[0]
        end = raw.find(quote, 1)
        while end > 0 and raw[end - 1] == "\\":
            end = raw.find(quote, end + 1)
        return raw[1:end] if end > 0 else raw[1:]
    comment = re.search(r"\s#", raw)
    if comment:
        raw = raw[:comment.start()]
    return raw.rstrip(" \t,;")


def segments(stream):
    """Yield (line_number, text, is_continuation) with bounded memory."""
    line, carry, cont = 1, "", False
    while True:
        chunk = stream.readline(CHUNK)
        if not chunk:
            if carry:
                yield line, carry, cont
            return
        text, carry = carry + chunk, ""
        if text.endswith("\n"):
            yield line, text, cont
            line, cont = line + 1, False
            continue
        if len(chunk) < CHUNK:
            yield line, text, cont
            cont = True
            continue
        # Overlong line: split between tokens where possible.
        low = max(0, len(text) - CUT_WINDOW)
        cut = text.rfind(',"', low) + 1
        if not cut:
            cut = max(text.rfind(" ", low), text.rfind(",", low)) + 1
        cut = cut or len(text)
        yield line, text[:cut], cont
        carry, cont = text[cut:], True


def scan(stream):
    findings = []
    state = JsonState()

    for line, text, cont in segments(stream):
        if not text.strip():
            continue
        covered = set()
        seen = set()

        def add(key, value, rule):
            covered.add(value)
            if (key, value) in seen:
                return
            seen.add((key, value))
            label = None
            if key:
                label = clean_key(key.replace(value, redact(value)))[-MAX_KEY:]
            findings.append({
                "key": label,
                "line": line,
                "redacted": redact(value),
                "rule": rule,
            })

        def check(key, value):
            value = value.strip()
            found = False
            for rule, token, _ in provider_hits(value):
                add(key, token, rule)
                found = True
            if found:
                return
            value = AUTH_SCHEME.sub("", value, count=1) \
                if AUTH_SCHEME.match(value) else value
            if is_entropy_secret(key, value):
                add(key, value, "high_entropy")

        assignment = None if cont else ENV_LINE.match(text)
        if assignment:
            state = JsonState()
            value = env_value(assignment.group(2))
            if value[:1] in ("{", "[") and '"' in value:
                nested = JsonState()
                nested.pending = clean_key(assignment.group(1))
                nested.after_colon = True
                nested.feed(value, check)
            else:
                check(assignment.group(1), value)
        else:
            state.feed(text, check)

        # Catch provider tokens outside any recognised key/value structure.
        for rule, token, start in provider_hits(text):
            if token not in covered:
                near = NEAR_KEY.search(text[max(0, start - MAX_KEY):start])
                add(near.group(1) if near else None, token, rule)

    findings.sort(
        key=lambda f: (f["line"], f["key"] or "", f["redacted"], f["rule"])
    )
    return findings


def open_text(binary):
    head = binary.peek(4)[:4]
    if head[:2] in (b"\xff\xfe", b"\xfe\xff"):
        encoding = "utf-16"
    else:
        encoding = "utf-8-sig"
    return io.TextIOWrapper(binary, encoding=encoding, errors="replace")


class Parser(argparse.ArgumentParser):
    def error(self, message):
        # argparse defaults to exit code 2, which here means "secrets found".
        self.print_usage(sys.stderr)
        self.exit(1, "%s: error: %s\n" % (self.prog, message))


def main():
    parser = Parser(description="Offline env/JSON secret leak guard.")
    parser.add_argument("path", metavar="file-or-dash",
                        help="file to scan, or - for stdin")
    parser.add_argument("--json", action="store_true",
                        help="print a sorted JSON report")
    args = parser.parse_args()

    try:
        if args.path == "-":
            findings = scan(open_text(sys.stdin.buffer))
        else:
            with open(args.path, "rb") as handle:
                findings = scan(open_text(handle))
    except (OSError, ValueError) as exc:
        reason = getattr(exc, "strerror", None) or type(exc).__name__
        print("error: cannot read input: %s" % reason, file=sys.stderr)
        return 1

    if args.json:
        report = {"findings": findings, "findings_count": len(findings)}
        output = json.dumps(report, sort_keys=True, indent=2)
    else:
        rows = [
            "line %d: %s = %s (%s)" % (
                f["line"],
                ascii(f["key"])[1:-1] if f["key"] else "<no key>",
                ascii(f["redacted"])[1:-1],
                f["rule"],
            )
            for f in findings
        ]
        rows.append("findings: %d" % len(findings))
        output = "\n".join(rows)

    code = 2 if findings else 0
    try:
        print(output)
        sys.stdout.flush()
    except BrokenPipeError:
        # Reader went away; keep the verdict and silence the shutdown flush.
        os.dup2(os.open(os.devnull, os.O_WRONLY), sys.stdout.fileno())
    return code


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        sys.exit(130)
