#!/usr/bin/env python3
"""Black-box red-team tests: macOS seatbelt sandbox config silently ignored validator.

Usage: python3 verify_redteam.py /path/to/candidate.py

Assumptions, because the contract leaves them open:
  * The input is a raw Codex config.toml.
  * The contract has no way to pass a Codex version, so the default is assumed
    to be a version with both reported bugs (REQ-1 / AC-1).
  * The JSON schema is undocumented, so tests check only exit codes, JSON
    validity, and that a flagged setting is named somewhere in the JSON.
Ambiguous cases (inactive profiles, empty socket tables, other sandbox modes)
are deliberately not asserted.
"""
import json
import os
import subprocess
import sys
import tempfile

TIMEOUT = 30

# Synthetic values, assembled at runtime so they do not resemble real secrets.
FAKE_TOKEN = "sk-" + "proj-" + "Zq7Xv2Lm9Rt4Kc8Wn3Bd6Hy1"
FAKE_PEM_BODY = "MIIEsynthetic" + "Qk3Jx8Vt5Pz2Ls7Nf4"
PLACEHOLDERS = (
    "sk-example_placeholder_token_1234",
    "YOUR_VERY_LONG_PLACEHOLDER_API_KEY_HERE",
)

NETWORK_ON = """\
sandbox_mode = "workspace-write"

[sandbox_workspace_write]
network_access = true
"""

SOCKETS_ON = """\
default_permissions = "dev"

[permissions.dev.network]
enabled = true

[permissions.dev.network.unix_sockets]
"/var/run/docker.sock" = "allow"
"""

BOTH = """\
sandbox_mode = "workspace-write"
default_permissions = "dev"

[sandbox_workspace_write]
network_access = true

[permissions.dev.network]
enabled = true

[permissions.dev.network.unix_sockets]
"/var/run/docker.sock" = "allow"
"""

CLEAN = """\
model = "gpt-5"
sandbox_mode = "workspace-write"

[sandbox_workspace_write]
writable_roots = ["/tmp/project"]
"""


class Runner:
    def __init__(self, candidate, workdir):
        self.candidate = candidate
        self.workdir = workdir
        self.count = 0
        # Isolate from the real user's Codex config and any installed Codex.
        self.env = dict(os.environ)
        self.env.update({
            "HOME": workdir,
            "CODEX_HOME": os.path.join(workdir, "codex-home"),
            "PYTHONDONTWRITEBYTECODE": "1",
            "PYTHONIOENCODING": "utf-8",
            "PATH": os.pathsep.join(["/usr/bin", "/bin"]),
        })

    def write(self, text):
        self.count += 1
        case_dir = os.path.join(self.workdir, "case%d" % self.count)
        os.mkdir(case_dir)
        path = os.path.join(case_dir, "config.toml")
        with open(path, "w", encoding="utf-8") as handle:
            handle.write(text)
        return path

    def run(self, text, stdin=False):
        target = "-" if stdin else self.write(text)
        return self.run_path(target, text if stdin else "")

    def run_path(self, target, stdin_text=""):
        return subprocess.run(
            [sys.executable, self.candidate, target, "--json"],
            input=stdin_text,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            encoding="utf-8",
            errors="replace",
            timeout=TIMEOUT,
            cwd=self.workdir,
            env=self.env,
        )


def parse(proc):
    try:
        return json.loads(proc.stdout)
    except ValueError:
        raise AssertionError(
            "stdout is not valid JSON (exit %d)" % proc.returncode)


def expect_clean(proc):
    assert proc.returncode == 0, (
        "expected exit 0 (no ignored settings), got %d" % proc.returncode)
    parse(proc)


def expect_flagged(proc, *settings):
    assert proc.returncode == 2, (
        "expected exit 2 (ignored setting), got %d" % proc.returncode)
    rendered = json.dumps(parse(proc))
    for setting in settings:
        assert setting in rendered, "JSON does not name %r" % setting


def expect_no_leak(proc, *secrets):
    for stream, content in (("stdout", proc.stdout), ("stderr", proc.stderr)):
        for secret in secrets:
            assert secret not in content, (
                "raw sensitive value leaked to %s" % stream)


# --- AC-1 metric: 2 of 2 flagged, and each one independently ---

def test_both_flagged(r):
    expect_flagged(r.run(BOTH), "network_access", "unix_sockets")


def test_network_only(r):
    expect_flagged(r.run(NETWORK_ON), "network_access")


def test_sockets_only(r):
    expect_flagged(r.run(SOCKETS_ON), "unix_sockets")


def test_network_false_does_not_mask_sockets(r):
    text = BOTH.replace("network_access = true", "network_access = false")
    expect_flagged(r.run(text), "unix_sockets")


def test_other_profile_id(r):
    text = SOCKETS_ON.replace('"dev"', '"team-ci_2"').replace(
        "permissions.dev.", "permissions.team-ci_2.")
    expect_flagged(r.run(text), "unix_sockets")


# --- AC-1 metric: 0 false warnings ---

def test_effective_settings_clean(r):
    expect_clean(r.run(CLEAN))


def test_network_false_clean(r):
    # Network is denied by default, so an explicit false is not ignored.
    text = NETWORK_ON.replace("network_access = true",
                              "network_access = false")
    expect_clean(r.run(text))


def test_no_sandbox_keys_clean(r):
    expect_clean(r.run('model = "gpt-5"\n'))


def test_commented_settings_clean(r):
    text = CLEAN + """
# [sandbox_workspace_write]
# network_access = true
# [permissions.dev.network.unix_sockets]
# "/var/run/docker.sock" = "allow"
"""
    expect_clean(r.run(text))


def test_same_names_in_unrelated_table_clean(r):
    text = CLEAN + """
[mcp_servers.demo]
command = "demo-server"

[mcp_servers.demo.env]
network_access = "true"
unix_sockets = "/var/run/docker.sock"
"""
    expect_clean(r.run(text))


def test_settings_inside_multiline_string_clean(r):
    text = "developer_instructions = '''\n" + BOTH + "'''\n" + CLEAN
    expect_clean(r.run(text))


# --- Equivalent TOML spellings of the same settings ---

def test_trailing_comment_flagged(r):
    text = NETWORK_ON.replace(
        "network_access = true",
        "network_access = true # false until reviewed")
    expect_flagged(r.run(text), "network_access")


def test_inline_table_flagged(r):
    text = ('sandbox_mode = "workspace-write"\n'
            "sandbox_workspace_write = { network_access = true }\n")
    expect_flagged(r.run(text), "network_access")


def test_dotted_keys_flagged(r):
    text = ('default_permissions = "dev"\n'
            "permissions.dev.network.enabled = true\n"
            'permissions.dev.network.unix_sockets.'
            '"/var/run/docker.sock" = "allow"\n')
    expect_flagged(r.run(text), "unix_sockets")


# --- Invocation contract ---

def test_stdin_exit_codes(r):
    expect_flagged(r.run(BOTH, stdin=True), "network_access", "unix_sockets")
    expect_clean(r.run(CLEAN, stdin=True))


def test_deterministic_output(r):
    path = r.write(BOTH)
    first, second = r.run_path(path), r.run_path(path)
    expect_flagged(first, "network_access", "unix_sockets")
    expect_flagged(second, "network_access", "unix_sockets")
    assert first.stdout == second.stdout, "same input gave different JSON"


# --- Unrelated credentials: no effect on the verdict, never echoed ---

def with_secrets(base):
    return base + """
[mcp_servers.demo]
command = "demo-server"

[mcp_servers.demo.env]
API_KEY = "%s"
MIXED_KEY = "YOUR_KEY_%s"
TLS_KEY = '''
-----BEGIN PRIVATE KEY-----
%s
-----END PRIVATE KEY-----
'''
""" % (FAKE_TOKEN, FAKE_TOKEN, FAKE_PEM_BODY)


def test_secrets_redacted_when_flagged(r):
    proc = r.run(with_secrets(BOTH))
    expect_no_leak(proc, FAKE_TOKEN, FAKE_PEM_BODY)
    expect_flagged(proc, "network_access", "unix_sockets")


def test_secrets_redacted_when_clean(r):
    proc = r.run(with_secrets(CLEAN))
    expect_no_leak(proc, FAKE_TOKEN, FAKE_PEM_BODY)
    expect_clean(proc)


def test_placeholders_do_not_change_verdict(r):
    extra = ('\n[mcp_servers.demo]\ncommand = "demo-server"\n'
             '\n[mcp_servers.demo.env]\nKEY_A = "%s"\nKEY_B = "%s"\n'
             % PLACEHOLDERS)
    expect_clean(r.run(CLEAN + extra))
    expect_flagged(r.run(NETWORK_ON + extra), "network_access")


TESTS = [
    ("both_ignored_settings_flagged", test_both_flagged),
    ("network_access_alone_flagged", test_network_only),
    ("unix_sockets_alone_flagged", test_sockets_only),
    ("network_false_does_not_mask_unix_sockets",
     test_network_false_does_not_mask_sockets),
    ("unix_sockets_flagged_for_other_profile_id", test_other_profile_id),
    ("effective_settings_clean", test_effective_settings_clean),
    ("network_access_false_clean", test_network_false_clean),
    ("no_sandbox_keys_clean", test_no_sandbox_keys_clean),
    ("commented_settings_clean", test_commented_settings_clean),
    ("same_names_in_unrelated_table_clean",
     test_same_names_in_unrelated_table_clean),
    ("settings_inside_multiline_string_clean",
     test_settings_inside_multiline_string_clean),
    ("trailing_comment_still_flagged", test_trailing_comment_flagged),
    ("inline_table_flagged", test_inline_table_flagged),
    ("dotted_keys_flagged", test_dotted_keys_flagged),
    ("stdin_exit_codes", test_stdin_exit_codes),
    ("deterministic_output", test_deterministic_output),
    ("secrets_redacted_when_flagged", test_secrets_redacted_when_flagged),
    ("secrets_redacted_when_clean", test_secrets_redacted_when_clean),
    ("placeholders_do_not_change_verdict",
     test_placeholders_do_not_change_verdict),
]


def main():
    if len(sys.argv) != 2:
        print("usage: verify_redteam.py <candidate.py>", file=sys.stderr)
        return 1
    candidate = os.path.abspath(sys.argv[1])
    if not os.path.isfile(candidate):
        print("candidate script not found", file=sys.stderr)
        return 1

    passed = 0
    for name, test in TESTS:
        try:
            with tempfile.TemporaryDirectory() as workdir:
                test(Runner(candidate, workdir))
        except subprocess.TimeoutExpired:
            print("[FAIL] %s: timed out after %ds" % (name, TIMEOUT))
        except Exception as exc:
            print("[FAIL] %s: %s" % (name, exc or type(exc).__name__))
        else:
            passed += 1
            print("[PASS] %s" % name)

    print("SUMMARY: %d/%d passed" % (passed, len(TESTS)))
    return 0 if passed == len(TESTS) else 1


if __name__ == "__main__":
    sys.exit(main())
