#!/usr/bin/env python3
"""Black-box acceptance tests: Offline Env Secret and Placeholder Leak Guard.

Usage: python3 test_suite.py <path-to-candidate.py>
All tokens below are synthetic and exist only for testing.
"""
import json
import os
import subprocess
import sys
import tempfile
import time

TIMEOUT = 20
MAX_MS = 50.0

GHP = "ghp_9xK2mP7qR4tV8wZ1aB3cD5eF6gH7jK8lM9n0"
AKIA = "AKIAIOSFODNN7EXAMPLEKEY9"
SK = "sk-aB3dE5fG7hJ9kL2mN4pQ6rS8tU1vW3yZ5cA7bC9dE2fG4hJ6"
ENTROPY_1 = "q7Zt2LmX9vKc4RbN8wYp3HsD6fJg1TuA"
ENTROPY_2 = "V5nB8kQz1WfR7jXe3MdT9yLc4GhP2sUa6KoE"

PLACEHOLDERS = [
    "YOUR_API_KEY", "REPLACE_ME", "example_token", "changeme", "dummy", "xxx",
]

TOOL = None
TMP = None
_counter = 0


class Result:
    def __init__(self, code, out, err):
        self.code = code
        self.out = out
        self.err = err
        self.text = (out + b"\n" + err).decode("utf-8", "replace")


def check(cond, msg):
    if not cond:
        raise AssertionError(msg)


def to_bytes(content):
    return content if isinstance(content, bytes) else content.encode("utf-8")


def write_file(content, suffix=".env"):
    global _counter
    _counter += 1
    path = os.path.join(TMP, "input%d%s" % (_counter, suffix))
    with open(path, "wb") as fh:
        fh.write(to_bytes(content))
    return path


def run_tool(target, stdin=b"", seed=None):
    env = dict(os.environ)
    if seed is not None:
        env["PYTHONHASHSEED"] = str(seed)
    proc = subprocess.run(
        [sys.executable, TOOL, target, "--json"],
        input=stdin, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
        timeout=TIMEOUT, cwd=TMP, env=env,
    )
    return Result(proc.returncode, proc.stdout, proc.stderr)


def scan(content, suffix=".env", stdin=False, seed=None):
    if stdin:
        return run_tool("-", to_bytes(content), seed)
    return run_tool(write_file(content, suffix), b"", seed)


def sorted_object(pairs):
    keys = [k for k, _ in pairs]
    check(keys == sorted(keys), "JSON object keys are not sorted: %r" % keys)
    return dict(pairs)


def validate(res):
    """Check the universal output contract and return the parsed report."""
    check("Traceback (most recent call last)" not in res.text,
          "unhandled traceback in output")
    check(res.code in (0, 2), "unexpected exit code %r" % res.code)
    try:
        data = json.loads(res.out.decode("utf-8"),
                          object_pairs_hook=sorted_object)
    except ValueError as exc:
        raise AssertionError("stdout is not valid UTF-8 JSON: %s" % exc)
    check(isinstance(data, dict), "top-level JSON is not an object")
    check("findings_count" in data, "missing 'findings_count'")
    check("findings" in data, "missing 'findings'")
    count, findings = data["findings_count"], data["findings"]
    check(type(count) is int, "'findings_count' is not an int")
    check(isinstance(findings, list), "'findings' is not a list")
    check(count == len(findings),
          "findings_count=%d but len(findings)=%d" % (count, len(findings)))
    expected = 0 if count == 0 else 2
    check(res.code == expected,
          "exit code %d with findings_count=%d" % (res.code, count))
    return data


def check_no_leak(res, secrets):
    for secret in secrets:
        # Messages deliberately avoid echoing the token.
        check(secret not in res.text,
              "full secret (starts %r) leaked in output" % secret[:4])
        check(secret[-12:] not in res.text,
              "long secret tail (starts %r) leaked in output" % secret[:4])


def finding_text(finding):
    return json.dumps(finding, ensure_ascii=False)


def expect_live(content, expected, suffix=".env", stdin=False):
    """expected: dict of key name -> live secret."""
    res = scan(content, suffix, stdin)
    check_no_leak(res, expected.values())
    data = validate(res)
    check(res.code == 2, "expected exit 2, got %d" % res.code)
    check(data["findings_count"] >= len(expected),
          "expected >=%d findings, got %d"
          % (len(expected), data["findings_count"]))
    texts = [finding_text(f) for f in data["findings"]]
    for key in expected:
        check(any(key in t for t in texts), "no finding names key %r" % key)
    return data


def expect_clean(content, suffix=".env", stdin=False):
    res = scan(content, suffix, stdin)
    data = validate(res)
    check(data["findings_count"] == 0,
          "expected 0 findings, got %d" % data["findings_count"])
    check(res.code == 0, "expected exit 0, got %d" % res.code)
    return res


def expect_repeatable(content, suffix=".env", stdin=False, clean=False):
    if stdin:
        target, payload = "-", to_bytes(content)
    else:
        target, payload = write_file(content, suffix), b""
    # Different hash seeds expose output that depends on set ordering.
    first = run_tool(target, payload, seed=1)
    second = run_tool(target, payload, seed=2)
    validate(first)
    validate(second)
    check(first.code == second.code, "exit codes differ between runs")
    check(first.out == second.out, "stdout differs between identical runs")
    if clean:
        check(first.code == 0, "expected exit 0, got %d" % first.code)


TESTS = []


def add(name, func):
    TESTS.append((name, func))


# --------------------------------------------------------------- REQ-1 / AC-1
def register_live_tests():
    samples = [
        ("github", "GITHUB_TOKEN", GHP),
        ("aws", "AWS_ACCESS_KEY_ID", AKIA),
        ("sk", "OPENAI_API_KEY", SK),
        ("entropy", "SESSION_SECRET", ENTROPY_1),
    ]
    for label, key, secret in samples:
        env_text = "%s=%s\n" % (key, secret)
        json_text = json.dumps({key: secret}, indent=2)
        add("AC-1 env file detects %s" % label,
            lambda c=env_text, k=key, s=secret: expect_live(c, {k: s}))
        add("AC-1 JSON file detects %s" % label,
            lambda c=json_text, k=key, s=secret:
                expect_live(c, {k: s}, ".json"))
        add("AC-1 stdin env detects %s" % label,
            lambda c=env_text, k=key, s=secret:
                expect_live(c, {k: s}, stdin=True))
        add("AC-1 stdin JSON detects %s" % label,
            lambda c=json_text, k=key, s=secret:
                expect_live(c, {k: s}, stdin=True))


def test_redacted_prefix():
    for key, secret in (("GITHUB_TOKEN", GHP), ("AWS_ACCESS_KEY_ID", AKIA),
                        ("OPENAI_API_KEY", SK)):
        data = expect_live("%s=%s\n" % (key, secret), {key: secret})
        check(any(secret[:3] in finding_text(f) for f in data["findings"]),
              "no finding shows the redacted prefix %r" % secret[:3])


def test_env_double_quoted():
    expect_live('GITHUB_TOKEN="%s"\n' % GHP, {"GITHUB_TOKEN": GHP})


def test_env_single_quoted():
    expect_live("SESSION_SECRET='%s'\n" % ENTROPY_1,
                {"SESSION_SECRET": ENTROPY_1})


def test_env_export():
    expect_live("export GITHUB_TOKEN=%s\n" % GHP, {"GITHUB_TOKEN": GHP})


def test_env_crlf():
    expect_live("PORT=8080\r\nGITHUB_TOKEN=%s\r\nDEBUG=true\r\n" % GHP,
                {"GITHUB_TOKEN": GHP})


def test_env_no_trailing_newline():
    expect_live("GITHUB_TOKEN=%s" % GHP, {"GITHUB_TOKEN": GHP})


def test_env_multiple():
    expect_live(
        "# service config\nPORT=8080\n\nGITHUB_TOKEN=%s\n"
        "AWS_ACCESS_KEY_ID=%s\nOPENAI_API_KEY=%s\nSESSION_SECRET=%s\n"
        % (GHP, AKIA, SK, ENTROPY_1),
        {"GITHUB_TOKEN": GHP, "AWS_ACCESS_KEY_ID": AKIA,
         "OPENAI_API_KEY": SK, "SESSION_SECRET": ENTROPY_1})


def test_json_nested():
    doc = {"app": {"name": "demo", "auth": {"client_secret": ENTROPY_2}}}
    expect_live(json.dumps(doc, indent=2), {"client_secret": ENTROPY_2},
                ".json")


def test_json_array():
    doc = {"services": [{"name": "one"}, {"api_key": SK}]}
    expect_live(json.dumps(doc), {"api_key": SK}, ".json")


def test_json_minified_multiple():
    doc = {"port": 1, "github_token": GHP, "client_secret": ENTROPY_2}
    expect_live(json.dumps(doc, separators=(",", ":")),
                {"github_token": GHP, "client_secret": ENTROPY_2}, ".json")


# --------------------------------------------------------------- REQ-2 / AC-2
def test_ac2_template():
    expect_clean("API_KEY=YOUR_API_KEY\nTOKEN=changeme\n"
                 "SECRET=example_token_here\n", ".env.example")


def register_placeholder_tests():
    for value in PLACEHOLDERS:
        add("AC-2 env placeholder %s" % value,
            lambda v=value: expect_clean(
                "API_KEY=%s\nTOKEN=\"%s\"\nSECRET='%s'\n" % (v, v, v),
                ".env.example"))
        add("AC-2 JSON placeholder %s" % value,
            lambda v=value: expect_clean(
                json.dumps({"api_key": v, "nested": {"secret": v}}, indent=2),
                ".json"))


def test_placeholders_stdin():
    expect_clean("".join("API_KEY_%d=%s\n" % (i, v)
                         for i, v in enumerate(PLACEHOLDERS)), stdin=True)


def test_mixed_env():
    data = expect_live(
        "FIRST_KEY=YOUR_API_KEY\nGITHUB_TOKEN=%s\nLAST_SECRET=changeme\n"
        % GHP, {"GITHUB_TOKEN": GHP})
    for finding in data["findings"]:
        text = finding_text(finding)
        check("FIRST_KEY" not in text and "LAST_SECRET" not in text,
              "placeholder entry reported next to a live secret")


def test_mixed_json():
    doc = {"first_key": "REPLACE_ME", "github_token": GHP,
           "last_secret": "dummy"}
    data = expect_live(json.dumps(doc, indent=2), {"github_token": GHP},
                       ".json")
    for finding in data["findings"]:
        text = finding_text(finding)
        check("first_key" not in text and "last_secret" not in text,
              "placeholder entry reported next to a live secret")


def test_placeholder_comment_does_not_hide_secret():
    expect_live("GITHUB_TOKEN=%s # was changeme\n" % GHP,
                {"GITHUB_TOKEN": GHP})


def test_benign_env():
    expect_clean("# settings\nPORT=8080\nDEBUG=true\nLOG_LEVEL=info\n"
                 "APP_NAME=my-app\nHOST=localhost\n")


def test_benign_json():
    expect_clean(json.dumps({"port": 8080, "debug": True, "name": "my-app",
                             "ratio": 0.5, "extra": None, "tags": ["a", "b"]}),
                 ".json")


def test_low_entropy_value():
    expect_clean("SECRET=%s\n" % ("a" * 32))


# --------------------------------------------------------------- REQ-3 / AC-3
MALFORMED = [
    ("empty", b""),
    ("whitespace only", b" \n\t\n\r\n  "),
    ("garbage text", b"this is not json\n%%% ??? !!!\n<<< >>>\n"),
    ("broken JSON", b'{"name": "demo", "port": \n'),
    ("unbalanced JSON", b'}}]]{"a":,,}\n'),
    ("odd env lines", b"=\n==\n=value\nKEY=\nNOEQUALS\nexport\n# note\n"),
    ("unterminated quote", b'NAME="demo\nOTHER=\'x\n'),
    ("non-UTF-8 bytes", b"\xff\xfe\x80\x81 garbage \xc3\x28\n"),
    ("NUL bytes", b"abc\x00\x00def\n\x00\n"),
    ("deeply nested brackets", b"[" * 100000),
]


def register_malformed_tests():
    for label, content in MALFORMED:
        add("AC-3 file repeatable and clean: %s" % label,
            lambda c=content: expect_repeatable(c, ".txt", clean=True))
        add("AC-3 stdin repeatable and clean: %s" % label,
            lambda c=content: expect_repeatable(c, stdin=True, clean=True))


def test_json_trivial_documents():
    for doc in ("{}", "[]", "null", "42", "true", '""', '"hello"'):
        try:
            expect_clean(doc, ".json")
        except AssertionError as exc:
            raise AssertionError("document %s: %s" % (doc, exc))


def test_malformed_lines_do_not_hide_secret():
    content = (b"NOEQUALS\n=\n\xff\xfe bad bytes\nGITHUB_TOKEN="
               + GHP.encode("ascii") + b"\n{{{ broken\n")
    expect_live(content, {"GITHUB_TOKEN": GHP})


def test_truncated_json_with_secret_is_safe():
    # Detection here is unspecified; crashing or leaking is not acceptable.
    res = scan('{"github_token": "%s", "port": ' % GHP, ".json")
    check_no_leak(res, [GHP])
    validate(res)


def test_boundary_values_are_safe():
    for value in ("a", "sk-", "ghp_", "AKIA", GHP[:12], "=" * 40):
        validate(scan("API_KEY=%s\n" % value))


def test_repeatable_env_findings():
    expect_repeatable(
        "GITHUB_TOKEN=%s\nAWS_ACCESS_KEY_ID=%s\nOPENAI_API_KEY=%s\n"
        "SESSION_SECRET=%s\n" % (GHP, AKIA, SK, ENTROPY_1))


def test_repeatable_json_findings():
    expect_repeatable(json.dumps(
        {"z_token": GHP, "a_secret": ENTROPY_2, "m": {"api_key": SK}}),
        ".json")


def test_missing_file_no_traceback():
    res = run_tool(os.path.join(TMP, "does-not-exist.env"))
    check("Traceback (most recent call last)" not in res.text,
          "unhandled traceback for a missing file")


def test_input_not_modified():
    content = to_bytes("GITHUB_TOKEN=%s\nPORT=8080\n" % GHP)
    path = write_file(content)
    validate(run_tool(path))
    with open(path, "rb") as fh:
        check(fh.read() == content, "tool modified the scanned file")


# ---------------------------------------------------------------- Performance
def best_ms(cmd, runs=10):
    best = float("inf")
    for _ in range(runs):
        start = time.perf_counter()
        subprocess.run(cmd, stdin=subprocess.DEVNULL,
                       stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                       timeout=TIMEOUT, cwd=TMP)
        best = min(best, (time.perf_counter() - start) * 1000.0)
    return best


def check_speed(content, suffix):
    path = write_file(content, suffix)
    res = run_tool(path)
    validate(res)
    check(res.code == 2, "live secret not detected in timing input")
    blank = write_file("pass\n", ".py")
    # Subtract bare interpreter startup, which the tool cannot control.
    baseline = best_ms([sys.executable, blank])
    total = best_ms([sys.executable, TOOL, path, "--json"])
    cost = total - baseline
    check(cost <= MAX_MS,
          "scan took %.1f ms above interpreter startup (limit %.0f ms)"
          % (cost, MAX_MS))


def test_speed_env():
    lines = ["SETTING_%d=value%d" % (i, i) for i in range(200)]
    lines.append("GITHUB_TOKEN=" + GHP)
    check_speed("\n".join(lines) + "\n", ".env")


def test_speed_json():
    doc = {"setting_%d" % i: "value%d" % i for i in range(200)}
    doc["github_token"] = GHP
    check_speed(json.dumps(doc, indent=2), ".json")


def register_all():
    register_live_tests()
    add("REQ-1 redacted prefix is reported", test_redacted_prefix)
    add("REQ-1 env double-quoted value", test_env_double_quoted)
    add("REQ-1 env single-quoted value", test_env_single_quoted)
    add("REQ-1 env export syntax", test_env_export)
    add("REQ-1 env CRLF line endings", test_env_crlf)
    add("REQ-1 env without trailing newline", test_env_no_trailing_newline)
    add("REQ-1 env multiple secrets", test_env_multiple)
    add("REQ-1 JSON nested secret", test_json_nested)
    add("REQ-1 JSON secret inside array", test_json_array)
    add("REQ-1 JSON minified multiple secrets", test_json_minified_multiple)
    add("AC-2 documented .env.example template", test_ac2_template)
    register_placeholder_tests()
    add("REQ-2 all placeholders via stdin", test_placeholders_stdin)
    add("REQ-2 mixed env flags only live secret", test_mixed_env)
    add("REQ-2 mixed JSON flags only live secret", test_mixed_json)
    add("REQ-2 placeholder in comment does not hide secret",
        test_placeholder_comment_does_not_hide_secret)
    add("REQ-2 benign env settings are clean", test_benign_env)
    add("REQ-2 benign JSON settings are clean", test_benign_json)
    add("REQ-1 low-entropy value is not flagged", test_low_entropy_value)
    register_malformed_tests()
    add("REQ-3 trivial JSON documents are clean", test_json_trivial_documents)
    add("REQ-3 malformed lines do not hide secret",
        test_malformed_lines_do_not_hide_secret)
    add("REQ-3 truncated JSON with secret is safe",
        test_truncated_json_with_secret_is_safe)
    add("REQ-3 boundary values keep the contract",
        test_boundary_values_are_safe)
    add("REQ-3 repeatable env findings", test_repeatable_env_findings)
    add("REQ-3 repeatable JSON findings", test_repeatable_json_findings)
    add("REQ-3 missing file has no traceback", test_missing_file_no_traceback)
    add("REQ-3 scanned file is not modified", test_input_not_modified)
    add("AC-1 env scan speed", test_speed_env)
    add("AC-1 JSON scan speed", test_speed_json)


def main():
    global TOOL, TMP
    if len(sys.argv) != 2:
        print("usage: %s <candidate.py>" % sys.argv[0], file=sys.stderr)
        return 2
    TOOL = os.path.abspath(sys.argv[1])
    register_all()
    passed = 0
    with tempfile.TemporaryDirectory() as tmp:
        TMP = tmp
        for name, func in TESTS:
            try:
                check(os.path.isfile(TOOL), "candidate script not found")
                func()
            except subprocess.TimeoutExpired:
                print("[FAIL] %s: timed out after %ds" % (name, TIMEOUT))
            except Exception as exc:
                reason = " ".join(str(exc).split()) or type(exc).__name__
                print("[FAIL] %s: %s" % (name, reason))
            else:
                passed += 1
                print("[PASS] %s" % name)
    print("SUMMARY: %d/%d passed" % (passed, len(TESTS)))
    return 0 if passed == len(TESTS) else 1


if __name__ == "__main__":
    sys.exit(main())
