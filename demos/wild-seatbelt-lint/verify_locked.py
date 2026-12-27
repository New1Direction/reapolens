#!/usr/bin/env python3
"""Black-box acceptance tests for the macOS Seatbelt ignored-config validator.

Usage: python3 acceptance_test.py /path/to/candidate.py

Interpretation notes (points the brief leaves open):
  * The input is taken to be a Codex config.toml (EV-001, EV-002, AC-1).
  * Exit codes follow the CLI contract: 0 = clean, 2 = violation. TEST-1's
    "exit code 0" is applied to the clean config only.
  * The contract has no way to pass a Codex version, so none is supplied.
  * The JSON schema is unspecified, so checks look for setting names anywhere
    in the parsed document, plus non-empty lists under common finding keys.
  * PROB-1's 30 denial scenarios have no defined input format and are not
    covered here.
"""
import json
import os
import subprocess
import sys
import tempfile

TIMEOUT = 30

NETWORK_ONLY = """\
model = "gpt-5"
sandbox_mode = "workspace-write"

[sandbox_workspace_write]
network_access = true
"""

SOCKETS_ONLY = """\
model = "gpt-5"
default_permissions = "dev"

[permissions.dev.network]
enabled = true

[permissions.dev.network.unix_sockets]
"/var/run/docker.sock" = "allow"
"""

BOTH = """\
model = "gpt-5"
sandbox_mode = "workspace-write"
default_permissions = "dev"

[sandbox_workspace_write]
network_access = true

[permissions.dev.network]
enabled = true

[permissions.dev.network.unix_sockets]
"/var/run/docker.sock" = "allow"
"""

BOTH_DOTTED = """\
model = "gpt-5"
sandbox_mode = "workspace-write"
default_permissions = "dev"
sandbox_workspace_write.network_access = true
permissions.dev.network.enabled = true
permissions.dev.network.unix_sockets = { "/var/run/docker.sock" = "allow" }
"""

CLEAN = """\
model = "gpt-5"
approval_policy = "on-request"
sandbox_mode = "workspace-write"

[sandbox_workspace_write]
writable_roots = ["/tmp/project"]
"""

CLEAN_SINGLE = 'model = "gpt-5"\n'

CLEAN_NETWORK_FALSE = """\
model = "gpt-5"
sandbox_mode = "workspace-write"

[sandbox_workspace_write]
network_access = false
"""

CLEAN_COMMENTED = """\
model = "gpt-5"
sandbox_mode = "read-only"
# [sandbox_workspace_write]
# network_access = true
# [permissions.dev.network.unix_sockets]
# "/var/run/docker.sock" = "allow"
"""

FINDING_KEYS = {
    "findings", "violations", "warnings", "issues", "ignored",
    "ignored_settings", "problems",
}


class Failure(Exception):
    pass


def check(condition, message):
    if not condition:
        raise Failure(message)


def short(data, limit=300):
    text = data.decode("utf-8", "replace") if isinstance(data, bytes) else str(data)
    text = " ".join(text.split())
    return text if len(text) <= limit else text[:limit] + "..."


class Harness:
    def __init__(self, candidate, root):
        self.candidate = candidate
        self.root = root
        self.counter = 0
        self.home = os.path.join(root, "home")
        os.mkdir(self.home)
        env = dict(os.environ)
        env["HOME"] = self.home
        env["CODEX_HOME"] = os.path.join(self.home, ".codex")
        env["PYTHONIOENCODING"] = "utf-8"
        # Any proxy-aware network access fails immediately.
        for name in ("http_proxy", "https_proxy", "all_proxy",
                     "HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY"):
            env[name] = "http://127.0.0.1:9"
        env.pop("no_proxy", None)
        env.pop("NO_PROXY", None)
        self.env = env

    def write(self, content):
        self.counter += 1
        folder = os.path.join(self.root, "case%03d" % self.counter)
        os.mkdir(folder)
        path = os.path.join(folder, "config.toml")
        data = content if isinstance(content, bytes) else content.encode("utf-8")
        with open(path, "wb") as handle:
            handle.write(data)
        return path

    def run(self, *args, stdin=b""):
        try:
            result = subprocess.run(
                [sys.executable, self.candidate] + list(args),
                input=stdin, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                timeout=TIMEOUT, cwd=self.root, env=self.env,
            )
        except subprocess.TimeoutExpired:
            raise Failure("timed out after %d s" % TIMEOUT)
        combined = result.stdout + result.stderr
        check(b"Traceback (most recent call last)" not in combined,
              "unhandled traceback: " + short(combined[-600:], 600))
        check(result.returncode >= 0,
              "killed by signal %d" % -result.returncode)
        return result

    def run_json(self, content):
        return self.run(self.write(content), "--json")


def parse(result):
    try:
        return json.loads(result.stdout.decode("utf-8"))
    except ValueError as exc:
        raise Failure("stdout is not valid JSON (%s): %r; stderr: %r" % (
            exc, short(result.stdout), short(result.stderr)))


def expect_exit(result, code):
    check(result.returncode == code, "expected exit %d, got %d; stdout: %r; stderr: %r" % (
        code, result.returncode, short(result.stdout), short(result.stderr)))


def nonempty_findings(node):
    """Return non-empty lists/dicts stored under common finding keys."""
    found = []
    if isinstance(node, dict):
        for key, value in node.items():
            if (str(key).lower() in FINDING_KEYS
                    and isinstance(value, (list, dict)) and value):
                found.append((key, value))
            found.extend(nonempty_findings(value))
    elif isinstance(node, list):
        for value in node:
            found.extend(nonempty_findings(value))
    return found


def expect_violation(result, *names):
    expect_exit(result, 2)
    text = json.dumps(parse(result), ensure_ascii=False)
    for name in names:
        check(name in text, "output does not name %r: %s" % (name, short(text)))


def expect_clean(result):
    expect_exit(result, 0)
    found = nonempty_findings(parse(result))
    check(not found, "false warnings on clean config: " + short(found))


# --- AC-1: detection -------------------------------------------------------

def test_both_flagged(h):
    expect_violation(h.run_json(BOTH), "network_access", "unix_sockets")


def test_network_only(h):
    expect_violation(h.run_json(NETWORK_ONLY), "network_access")


def test_sockets_only(h):
    expect_violation(h.run_json(SOCKETS_ONLY), "unix_sockets")


def test_other_profile_id(h):
    content = SOCKETS_ONLY.replace("permissions.dev.", "permissions.ci-runner_2.")
    content = content.replace('"dev"', '"ci-runner_2"')
    expect_violation(h.run_json(content), "unix_sockets")


def test_dotted_and_inline(h):
    expect_violation(h.run_json(BOTH_DOTTED), "network_access", "unix_sockets")


def test_crlf(h):
    expect_violation(h.run_json(BOTH.replace("\n", "\r\n")),
                     "network_access", "unix_sockets")


def test_large_config(h):
    extra = "".join(
        '\n[mcp_servers.server%d]\ncommand = "tool%d"\n' % (i, i)
        for i in range(1000))
    expect_violation(h.run_json(BOTH + extra), "network_access", "unix_sockets")


# --- AC-1: no false warnings -----------------------------------------------

def test_clean(h):
    expect_clean(h.run_json(CLEAN))


def test_clean_single(h):
    expect_clean(h.run_json(CLEAN_SINGLE))


def test_clean_network_false(h):
    expect_clean(h.run_json(CLEAN_NETWORK_FALSE))


def test_clean_commented(h):
    expect_clean(h.run_json(CLEAN_COMMENTED))


# --- CLI contract ----------------------------------------------------------

def test_stdin_violation(h):
    expect_violation(h.run("-", "--json", stdin=BOTH.encode("utf-8")),
                     "network_access", "unix_sockets")


def test_stdin_clean(h):
    expect_clean(h.run("-", "--json", stdin=CLEAN.encode("utf-8")))


def test_flag_before_path(h):
    expect_violation(h.run("--json", h.write(BOTH)),
                     "network_access", "unix_sockets")


def test_exit_codes_without_json_flag(h):
    expect_exit(h.run(h.write(BOTH)), 2)
    expect_exit(h.run(h.write(CLEAN)), 0)


def test_input_not_modified(h):
    path = h.write(BOTH)
    expect_exit(h.run(path, "--json"), 2)
    with open(path, "rb") as handle:
        check(handle.read() == BOTH.encode("utf-8"), "input file was modified")


# --- Edge and malformed input ----------------------------------------------

def test_empty_file(h):
    result = h.run_json("")
    check(result.returncode in (0, 2),
          "expected exit 0 or 2, got %d" % result.returncode)
    parse(result)


def test_empty_stdin(h):
    result = h.run("-", "--json", stdin=b"")
    check(result.returncode in (0, 2),
          "expected exit 0 or 2, got %d" % result.returncode)
    parse(result)


def graceful(h, content):
    # Exit code is unspecified here; run() rejects tracebacks and signals.
    result = h.run_json(content)
    if result.stdout.strip():
        parse(result)


def test_malformed_toml(h):
    graceful(h, '[sandbox_workspace_write\nnetwork_access = = true\n"unclosed')


def test_binary_input(h):
    graceful(h, b"\x00\xff\xfe\x80\x81" + bytes(range(256)))


def test_wrong_types(h):
    graceful(h, 'sandbox_workspace_write = "oops"\npermissions = [1, 2, 3]\n')


def test_wrong_nested_types(h):
    graceful(h, '[sandbox_workspace_write]\nnetwork_access = "maybe"\n'
                '[permissions]\ndev = 7\n'
                '[permissions.ci]\nnetwork = "on"\n')


def test_missing_file(h):
    result = h.run(os.path.join(h.root, "does-not-exist.toml"), "--json")
    check(result.returncode != 0, "missing input file was reported as clean")


def test_directory_input(h):
    folder = os.path.join(h.root, "a-directory")
    os.mkdir(folder)
    result = h.run(folder, "--json")
    check(result.returncode != 0, "directory input was reported as clean")


# --- Reproducibility -------------------------------------------------------

def reproducible(h, content):
    path = h.write(content)
    first = h.run(path, "--json")
    second = h.run(path, "--json")
    parse(first)
    check(first.returncode == second.returncode, "exit codes differ between runs")
    check(first.stdout == second.stdout, "stdout differs between runs")


def test_reproducible_violation(h):
    reproducible(h, BOTH)


def test_reproducible_clean(h):
    reproducible(h, CLEAN)


TESTS = [
    ("AC-1 flags both ignored settings (2 of 2)", test_both_flagged),
    ("AC-1 flags network_access alone", test_network_only),
    ("AC-1 flags unix_sockets alone", test_sockets_only),
    ("AC-1 flags unix_sockets under another profile id", test_other_profile_id),
    ("AC-1 flags dotted-key and inline-table forms", test_dotted_and_inline),
    ("AC-1 handles CRLF line endings", test_crlf),
    ("AC-1 flags both settings in a large config", test_large_config),
    ("AC-1 no false warnings on effective config", test_clean),
    ("AC-1 no false warnings on single-setting config", test_clean_single),
    ("AC-1 no false warning for network_access = false", test_clean_network_false),
    ("AC-1 no false warnings for commented-out settings", test_clean_commented),
    ("CLI stdin violation", test_stdin_violation),
    ("CLI stdin clean", test_stdin_clean),
    ("CLI --json before path", test_flag_before_path),
    ("CLI exit codes without --json", test_exit_codes_without_json_flag),
    ("CLI leaves input file unmodified", test_input_not_modified),
    ("Edge empty file", test_empty_file),
    ("Edge empty stdin", test_empty_stdin),
    ("Malformed TOML handled", test_malformed_toml),
    ("Malformed binary input handled", test_binary_input),
    ("Malformed top-level types handled", test_wrong_types),
    ("Malformed nested types handled", test_wrong_nested_types),
    ("Missing input file rejected", test_missing_file),
    ("Directory input rejected", test_directory_input),
    ("Reproducible output on violation", test_reproducible_violation),
    ("Reproducible output on clean config", test_reproducible_clean),
]


def main():
    if len(sys.argv) != 2:
        print("usage: %s /path/to/candidate.py" % sys.argv[0], file=sys.stderr)
        return 1
    candidate = os.path.abspath(sys.argv[1])
    if not os.path.isfile(candidate):
        print("candidate not found: %s" % candidate, file=sys.stderr)
        return 1

    passed = 0
    with tempfile.TemporaryDirectory() as root:
        harness = Harness(candidate, root)
        for name, test in TESTS:
            try:
                test(harness)
            except Failure as exc:
                print("[FAIL] %s: %s" % (name, exc))
            except Exception as exc:
                print("[FAIL] %s: test error %s: %s" % (
                    name, type(exc).__name__, exc))
            else:
                passed += 1
                print("[PASS] %s" % name)

    print("SUMMARY: %d/%d passed" % (passed, len(TESTS)))
    return 0 if passed == len(TESTS) else 1


if __name__ == "__main__":
    sys.exit(main())
