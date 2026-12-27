#!/usr/bin/env python3
"""Additive red-team black-box tests for the offline env secret / placeholder guard.

Usage: python3 verify_redteam.py <candidate_cli.py>
All credentials below are synthetic.
"""
import json
import os
import subprocess
import sys
import tempfile

TIMEOUT = 20

# Literal live-shaped tokens from AC-1.
AC_GHP = "ghp_9xK2mP7qR4tV8wZ1aB3cD5eF6gH7jK8lM9n0"
AC_AKIA = "AKIAIOSFODNN7EXAMPLEKEY9"

# Other synthetic live-shaped values.
SK_LIVE = "sk-" + "T3bQ9fLm2ZpX7cVr5NwK8sHd4JyG6uAe1RtB0iMo"
AKIA_20 = "AKIA" + "Q7RZ2MWX9KTB4VHN"
# Every character is distinct, with character classes mixed from the start.
ENTROPIC = "aB3dE7gH1jK9mN5pQ2rS8tU4vW6xY0zCfGiLoPqR"

LONG_PLACEHOLDERS = [
    "YOUR_VERY_LONG_PLACEHOLDER_API_KEY_HERE",
    "REPLACE_ME_WITH_YOUR_REAL_API_KEY_1234",
    "example_token_here_for_local_dev_42",
    "changeme_before_deploying_to_prod_01",
    "dummy_value_for_local_testing_9876",
    "x" * 32,
]
PREFIXED_PLACEHOLDERS = [
    "sk-example_placeholder_token_1234",
    "sk-" + "x" * 32,
    "ghp_" + "x" * 36,
]

CLI = None
WORK = None
TESTS = []


class Result:
    def __init__(self, code, raw, out, err, data):
        self.code = code
        self.raw = raw
        self.out = out
        self.err = err
        self.data = data
        self.count = data["findings_count"]


def test(name):
    def register(func):
        TESTS.append((name, func))
        return func
    return register


def check(condition, reason):
    if not condition:
        raise AssertionError(reason)


def sorted_object(pairs):
    keys = [k for k, _ in pairs]
    check(keys == sorted(keys), "JSON object keys are not sorted: %r" % keys)
    return dict(pairs)


def scan(content, secrets=(), name="input.env", stdin=False):
    """Run the CLI and check invariants that hold for every --json scan."""
    payload = content.encode("utf-8")
    if stdin:
        args, feed = ["-", "--json"], payload
    else:
        path = os.path.join(WORK, name)
        with open(path, "wb") as handle:
            handle.write(payload)
        args, feed = [path, "--json"], b""
    proc = subprocess.run(
        [sys.executable, CLI] + args,
        input=feed,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        timeout=TIMEOUT,
        cwd=WORK,
    )
    out = proc.stdout.decode("utf-8", "replace")
    err = proc.stderr.decode("utf-8", "replace")

    for secret in secrets:
        for stream, text in (("stdout", out), ("stderr", err)):
            check(secret not in text, "full secret leaked to " + stream)
            # A redacted prefix is allowed; the remaining body is not.
            check(secret[12:] not in text, "secret body leaked to " + stream)

    check("Traceback (most recent call last)" not in out + err,
          "unhandled traceback")
    check(proc.returncode in (0, 2),
          "exit code %r is not 0 or 2" % proc.returncode)
    try:
        data = json.loads(out, object_pairs_hook=sorted_object)
    except ValueError as exc:
        raise AssertionError("stdout is not valid JSON: %s" % exc)
    check(isinstance(data, dict), "JSON report is not an object")
    count = data.get("findings_count")
    check(isinstance(count, int) and not isinstance(count, bool) and count >= 0,
          "findings_count missing or invalid: %r" % (count,))
    check(proc.returncode == (2 if count else 0),
          "exit code %d disagrees with findings_count=%d"
          % (proc.returncode, count))
    return Result(proc.returncode, proc.stdout, out, err, data)


def expect_hit(content, key, secret, label, **kwargs):
    result = scan(content, secrets=(secret,), **kwargs)
    check(result.code == 2 and result.count >= 1,
          "%s: live secret missed (exit=%d, count=%d)"
          % (label, result.code, result.count))
    check(key in result.out, "%s: key %s not reported" % (label, key))
    return result


def expect_clean(content, label, **kwargs):
    result = scan(content, **kwargs)
    check(result.code == 0 and result.count == 0,
          "%s: false positive (exit=%d, count=%d)"
          % (label, result.code, result.count))
    return result


@test("REQ-1/AC-1 each provider token is detected and redacted in env lines")
def t_provider_env():
    for label, secret in (("ghp_", AC_GHP), ("AKIA-24", AC_AKIA),
                          ("AKIA-20", AKIA_20), ("sk-", SK_LIVE)):
        expect_hit("API_KEY=%s\n" % secret, "API_KEY", secret, label)


@test("REQ-1/AC-1 each provider token is detected and redacted in JSON")
def t_provider_json():
    for label, secret in (("ghp_", AC_GHP), ("AKIA-24", AC_AKIA),
                          ("AKIA-20", AKIA_20), ("sk-", SK_LIVE)):
        expect_hit(json.dumps({"api_key": secret}), "api_key", secret, label,
                   name="input.json")


@test("REQ-1 provider token under a non-sensitive key is still detected")
def t_provider_neutral_key():
    expect_hit("BUILD_LABEL=%s\n" % AC_GHP, "BUILD_LABEL", AC_GHP, "env")
    expect_hit(json.dumps({"build_label": AC_GHP}), "build_label", AC_GHP,
               "json", name="input.json")


@test("REQ-1 high-entropy secret without provider prefix is detected")
def t_entropy_only():
    expect_hit("API_SECRET=%s\n" % ENTROPIC, "API_SECRET", ENTROPIC, "env")
    expect_hit(json.dumps({"api_secret": ENTROPIC}), "api_secret", ENTROPIC,
               "json", name="input.json")


@test("REQ-1 length boundary sweep has one clean-to-detected transition")
def t_length_sweep():
    # The threshold is undocumented, so find it rather than assume a value.
    # Each step adds one character, covering N-1, N and N+1 for any N in range.
    first_hit = None
    for length in range(4, len(ENTROPIC) + 1):
        value = ENTROPIC[:length]
        secrets = (value,) if length >= 20 else ()
        result = scan("API_SECRET=%s\n" % value, secrets=secrets)
        if length == 4:
            check(result.count == 0, "4-character value flagged as high-entropy")
        if result.count and first_hit is None:
            first_hit = length
        if first_hit is not None:
            check(result.count >= 1,
                  "detected at length %d but missed at longer length %d"
                  % (first_hit, length))
    check(first_hit is not None, "no length up to %d detected" % len(ENTROPIC))


@test("REQ-1 sensitive key with long low-entropy value is clean")
def t_sensitive_low_entropy():
    for value in ("a" * 32, "ab" * 16):
        expect_clean("PASSWORD=%s\n" % value, "env")
        expect_clean(json.dumps({"password": value}), "json", name="input.json")


@test("REQ-1/REQ-3 ordinary short configuration values are clean")
def t_ordinary_config():
    expect_clean("DEBUG=true\nPORT=8080\nLOG_LEVEL=info\nTOKEN=abc\n", "env")
    expect_clean(json.dumps({"debug": True, "port": 8080, "ratio": 0.5,
                             "note": None, "log_level": "info"}),
                 "json", name="input.json")


@test("AC-2 documented .env.example template is clean")
def t_ac2_template():
    expect_clean("API_KEY=YOUR_API_KEY\nTOKEN=changeme\n"
                 "SECRET=example_token_here\n", "template", name=".env.example")


@test("REQ-2 every documented placeholder is clean in env and JSON")
def t_exact_placeholders():
    for value in ("YOUR_API_KEY", "REPLACE_ME", "example_token",
                  "changeme", "dummy", "xxx"):
        expect_clean("API_KEY=%s\n" % value, "env " + value)
        expect_clean(json.dumps({"api_key": value}), "json " + value,
                     name="input.json")


@test("REQ-2 long placeholders are clean once past length gates")
def t_long_placeholders():
    for value in LONG_PLACEHOLDERS:
        expect_clean("API_KEY=%s\n" % value, "env " + value)
        expect_clean(json.dumps({"api_key": value}), "json " + value,
                     name="input.json")


@test("REQ-2 provider-prefixed placeholders are clean")
def t_prefixed_placeholders():
    for value in PREFIXED_PLACEHOLDERS:
        expect_clean("API_KEY=%s\n" % value, "env " + value)
        expect_clean(json.dumps({"api_key": value}), "json " + value,
                     name="input.json")


@test("REQ-1/REQ-2 only the live secret is reported among placeholders")
def t_mixed_file():
    entries = [("ALPHA_TOKEN", LONG_PLACEHOLDERS[0]),
               ("BRAVO_API_KEY", PREFIXED_PLACEHOLDERS[0]),
               ("LIVE_TOKEN", AC_GHP),
               ("CHARLIE_SECRET", LONG_PLACEHOLDERS[4])]
    env = "".join("%s=%s\n" % pair for pair in entries)
    for label, content, name in (
            ("env", env, "input.env"),
            ("json", json.dumps(dict(entries)), "input.json")):
        result = expect_hit(content, "LIVE_TOKEN", AC_GHP, label, name=name)
        for key in ("ALPHA_TOKEN", "BRAVO_API_KEY", "CHARLIE_SECRET"):
            check(key not in result.out,
                  "%s: placeholder key %s was reported" % (label, key))


@test("REQ-1/REQ-2 quoted env values keep their classification")
def t_quoted_values():
    for quote in ('"', "'"):
        expect_hit("API_KEY=%s%s%s\n" % (quote, AC_GHP, quote),
                   "API_KEY", AC_GHP, "quoted live value")
        expect_clean("API_KEY=%s%s%s\n" % (quote, LONG_PLACEHOLDERS[0], quote),
                     "quoted placeholder")


@test("REQ-3 comments, blanks and malformed lines do not hide a later secret")
def t_noise_then_secret():
    noise = "# local settings\n\n   \nKEYONLY\n=orphan\n===\nEMPTY=\n"
    expect_clean(noise, "noise only")
    expect_hit(noise + "DEPLOY_TOKEN=%s\n" % AC_GHP, "DEPLOY_TOKEN", AC_GHP,
               "noise then secret")


@test("REQ-1 nested JSON secret is detected beside non-string values")
def t_nested_json():
    payload = {"enabled": True, "retries": 3, "note": None,
               "service": {"credentials": {"access_token": AC_GHP}}}
    expect_hit(json.dumps(payload, indent=2), "access_token", AC_GHP, "nested",
               name="input.json")


@test("REQ-3 stdin matches file input for live and placeholder values")
def t_stdin():
    live = "API_KEY=%s\n" % AC_GHP
    from_file = expect_hit(live, "API_KEY", AC_GHP, "file")
    from_stdin = expect_hit(live, "API_KEY", AC_GHP, "stdin", stdin=True)
    check(from_file.count == from_stdin.count,
          "findings_count differs between file and stdin")
    expect_clean("API_KEY=%s\n" % LONG_PLACEHOLDERS[0], "stdin placeholder",
                 stdin=True)


@test("AC-3 empty and malformed inputs are clean and byte-identical")
def t_malformed_repeatable():
    for label, content in (("empty", ""), ("whitespace", " \n\t\n\n"),
                           ("garbage", "%% not json ]] ::\n<<< ??\n"),
                           ("truncated JSON", '{"name": ')):
        first = expect_clean(content, label)
        second = expect_clean(content, label)
        check(first.raw == second.raw, label + ": output differs between runs")


@test("REQ-1/REQ-3 PEM-shaped block neither crashes nor leaks its body")
def t_pem_safe():
    # PEM detection is not specified, so either verdict is accepted. The scan
    # helper enforces redaction, valid JSON and exit code consistency.
    body = ENTROPIC + "Zk4Tq8Wn2Yb6Rc1Vm5Xs9"
    dashes = "-" * 5
    pem = "%sBEGIN PRIVATE KEY%s\n%s\n%sEND PRIVATE KEY%s\n" % (
        dashes, dashes, body, dashes, dashes)
    scan(pem, secrets=(body,), name="key.txt")
    expect_hit(pem + "DEPLOY_TOKEN=%s\n" % AC_GHP, "DEPLOY_TOKEN", AC_GHP,
               "token after PEM block")


def main():
    global CLI, WORK
    if len(sys.argv) != 2:
        print("usage: verify_redteam.py <candidate_cli.py>", file=sys.stderr)
        return 1
    CLI = os.path.abspath(sys.argv[1])
    passed = 0
    for name, func in TESTS:
        with tempfile.TemporaryDirectory() as tmp:
            WORK = tmp
            try:
                func()
            except subprocess.TimeoutExpired:
                print("[FAIL] %s: CLI timed out after %ds" % (name, TIMEOUT))
            except Exception as exc:
                reason = str(exc) or type(exc).__name__
                print("[FAIL] %s: %s" % (name, reason))
            else:
                passed += 1
                print("[PASS] %s" % name)
    print("SUMMARY: %d/%d passed" % (passed, len(TESTS)))
    return 0 if passed == len(TESTS) else 1


if __name__ == "__main__":
    sys.exit(main())
